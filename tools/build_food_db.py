"""
build_food_db.py - builds the app's built-in food list (app/src/data/foods.json).

Where the numbers come from:
  - USDA FoodData Central, "SR Legacy" dataset (April 2018). Public domain (CC0), free to reuse.
    Download: https://fdc.nal.usda.gov/download-datasets  (file FoodData_Central_sr_legacy_food_csv_2018-04.zip)
  - Two German supermarket products from Open Food Facts (ODbL licence, attribution in the app's About page).

How to run (from the repository root):
  python -I tools/build_food_db.py <folder with the unzipped USDA csv files>

Why a script instead of typing numbers by hand: every value can be traced back to its source row,
and the list can be rebuilt any time we add foods.

Important unit choice: USDA "carbohydrate, by difference" INCLUDES fibre (US style).
European labels (and Open Food Facts) list carbohydrates WITHOUT fibre. The app uses the European
style everywhere, so this script subtracts fibre from USDA carbs. Otherwise a lentil would look like
it has ~25% more carbs than the label on a German pack of lentils says.
"""
import csv
import json
import re
import sys
from pathlib import Path

# USDA nutrient ids we need (from nutrient.csv)
NUTRIENTS = {
    "1008": "kcal",       # Energy (kcal)
    "1003": "protein",    # Protein (g)
    "1004": "fat",        # Total lipid (fat) (g)
    "1005": "carbsUS",    # Carbohydrate, by difference (g) - includes fibre
    "1079": "fiber",      # Fiber, total dietary (g)
    "2000": "sugar",      # Sugars, total (g)
    "1258": "satFat",     # Fatty acids, total saturated (g)
    "1093": "sodiumMg",   # Sodium (mg) - turned into salt below
    # Vitamins and minerals. Units stay as USDA gives them.
    "1089": "iron",       # Iron, Fe (mg)
    "1087": "calcium",    # Calcium, Ca (mg)
    "1178": "b12",        # Vitamin B-12 (micrograms)
    "1114": "vitD",       # Vitamin D (D2 + D3) (micrograms). 1 microgram = 40 IU
}

# Categories: fixed ids. The words people see ("Fruits", later "Obst") are in the app (lib/categories.ts).
FRUIT, VEG, GRAIN, BEAN, DAIRY, EGG, MEAT, FISH, PLANT, NUT, FROZEN, READY, SNACK, DRINK, HOT, OIL = (
    "fruits", "vegetables", "grains", "beans", "dairy", "eggs", "meat", "fish", "plant", "nuts",
    "frozen", "ready", "snacks", "drinks", "hotdrinks", "oils",
)

# The curated list: (fdc_id, name shown in the app, category, search aliases, extra portions [(label, grams)])
# Extra portions in grams are typical home sizes (my estimates, shown with the grams so you can correct them),
# or sizes from the USDA portion table that should come first.
BOWL = ("1 bowl (150 g)", 150)

# Egg sizes: EU weight classes are for the egg WITH shell (Regulation (EU) 2023/2465, article 5):
# S under 53 g, M 53 to 63 g, L 63 to 73 g, XL from 73 g. About 88% of an egg is edible: the USDA portion table
# gives 50 g edible for a "large" US egg, which weighs at least 56.7 g (24 ounces a dozen).
# M and L use the middle of their class. S and XL have no middle, so they use their border (53 g and 73 g).
EGG_EDIBLE = 50 / 56.7
EGG_SIZES = [
    (f"1 egg, size {size} ({round(shell * EGG_EDIBLE)} g)", round(shell * EGG_EDIBLE))
    for size, shell in (("M", 58), ("L", 68), ("S", 53), ("XL", 73))
]
FOODS = [
    # --- Grains & breads
    (168878, "Rice, white, cooked", GRAIN, ["rice", "annam", "chawal", "bhaat", "white rice"], [BOWL, ("1 plate (250 g)", 250)]),
    (169708, "Rice, parboiled, cooked", GRAIN, ["boiled rice", "parboiled rice", "ponni"], [BOWL]),
    (169704, "Rice, brown, cooked", GRAIN, ["brown rice"], [BOWL]),
    (168877, "Rice, white, raw (for recipes)", GRAIN, ["raw rice", "basmati raw", "sona masoori raw"], []),
    (168893, "Whole wheat flour (atta)", GRAIN, ["atta", "wheat flour", "chapati flour", "godhuma pindi"], []),
    (169715, "Semolina (rava / sooji)", GRAIN, ["rava", "sooji", "suji", "semolina"], []),
    (169714, "Rice flour", GRAIN, ["rice flour", "biyyam pindi"], []),
    (173904, "Oats, rolled, dry", GRAIN, ["oats", "haferflocken", "oatmeal dry"], [("1 serving (40 g)", 40)]),
    (172688, "Bread, whole wheat", GRAIN, ["brown bread", "vollkornbrot", "whole wheat bread"], []),
    (172684, "Bread, rye", GRAIN, ["rye bread", "roggenbrot"], [("1 slice, regular (32 g)", 32)]),
    (174924, "Bread, white (toast)", GRAIN, ["white bread", "toast", "toastbrot"], []),
    (169737, "Pasta, cooked", GRAIN, ["pasta", "spaghetti", "nudeln"], [("1 plate (200 g)", 200)]),
    (168919, "Egg noodles, cooked", GRAIN, ["noodles", "egg noodles"], []),
    (174987, "Croissant, butter", GRAIN, ["croissant"], [("1 croissant, medium (57 g)", 57)]),
    # --- Dals & legumes (dry ones for recipes, cooked ones for quick logging)
    (172436, "Toor dal (pigeon peas), dry", BEAN, ["toor dal", "kandi pappu", "arhar", "tuvar"], []),
    (172437, "Toor dal (pigeon peas), cooked", BEAN, ["cooked toor dal", "plain dal"], [BOWL]),
    (174284, "Masoor dal (red lentils), dry", BEAN, ["masoor", "red lentils", "rote linsen"], []),
    (172420, "Lentils (brown / green), dry", BEAN, ["lentils", "linsen"], []),
    (172421, "Lentils, cooked", BEAN, ["cooked lentils"], [BOWL]),
    (174256, "Moong (mung beans), dry", BEAN, ["moong", "pesalu", "green gram", "mung"], []),
    (174257, "Moong (mung beans), cooked", BEAN, ["cooked moong"], [BOWL]),
    (174259, "Urad (black gram), dry", BEAN, ["urad", "minumulu", "black gram"], []),
    (172427, "Urad (black gram), cooked", BEAN, ["cooked urad"], [BOWL]),
    (173756, "Chickpeas (chana), dry", BEAN, ["chana", "chickpeas", "kabuli chana", "kichererbsen"], []),
    (173757, "Chickpeas (chana), cooked", BEAN, ["cooked chana", "cooked chickpeas"], [BOWL]),
    (173744, "Rajma (red kidney beans), dry", BEAN, ["rajma", "kidney beans", "kidneybohnen"], []),
    (175194, "Rajma (red kidney beans), cooked", BEAN, ["cooked rajma"], [BOWL]),
    (172448, "Tofu, firm", PLANT, ["tofu"], [("1/2 pack (100 g)", 100)]),
    # --- Vegetables
    (170000, "Onion", VEG, ["onion", "ullipaya", "pyaz", "zwiebel"], [("1 medium (110 g)", 110)]),
    (170457, "Tomato", VEG, ["tomato", "tamata", "tamatar", "tomate"], [("1 medium (125 g)", 125)]),
    (170440, "Potato, boiled", VEG, ["potato", "aloo", "bangaladumpa", "kartoffel"], [("1 medium (170 g)", 170)]),
    (168483, "Sweet potato, baked", VEG, ["sweet potato", "susse kartoffel"], []),
    (168462, "Spinach, raw", VEG, ["spinach", "palak", "palakura", "spinat"], []),
    (168463, "Spinach, cooked", VEG, ["cooked spinach"], []),
    (169260, "Okra (bhindi), raw", VEG, ["okra", "bhindi", "bendakaya", "ladies finger"], []),
    (169986, "Cauliflower (gobi), raw", VEG, ["cauliflower", "gobi", "blumenkohl"], []),
    (170017, "Green peas, cooked", VEG, ["peas", "matar", "batani", "erbsen"], []),
    (170393, "Carrot, raw", VEG, ["carrot", "gajar", "karotte", "mohre"], [("1 medium (60 g)", 60)]),
    (168409, "Cucumber", VEG, ["cucumber", "kheera", "dosakaya", "gurke"], [("1 cucumber (301 g)", 301)]),
    (169228, "Brinjal (eggplant), raw", VEG, ["brinjal", "eggplant", "vankaya", "baingan", "aubergine"], []),
    (168393, "Bitter gourd (karela), raw", VEG, ["bitter gourd", "karela", "kakarakaya"], []),
    (169232, "Bottle gourd (lauki), raw", VEG, ["bottle gourd", "lauki", "sorakaya", "dudhi"], []),
    (170497, "Green chilli", VEG, ["green chilli", "mirchi", "pachi mirchi"], [("1 chilli (5 g)", 5)]),
    (170427, "Capsicum, green", VEG, ["capsicum", "green pepper", "paprika grun"], [("1 medium (119 g)", 119)]),
    (170108, "Capsicum, red", VEG, ["red capsicum", "red pepper", "paprika rot"], [("1 medium (119 g)", 119)]),
    (169231, "Ginger", VEG, ["ginger", "adrak", "allam", "ingwer"], []),
    (169230, "Garlic", VEG, ["garlic", "lahsun", "vellulli", "knoblauch"], [("1 clove (3 g)", 3)]),
    (169997, "Coriander leaves", VEG, ["coriander", "cilantro", "dhaniya", "kothimeera", "koriander"], []),
    (169975, "Cabbage", VEG, ["cabbage", "patta gobi", "kosu", "kohl"], []),
    (169961, "Green beans", VEG, ["beans", "green beans", "bohnen"], []),
    (170379, "Broccoli", VEG, ["broccoli", "brokkoli"], []),
    (169251, "Mushrooms", VEG, ["mushroom", "champignons", "pilze"], [("1 medium (18 g)", 18)]),
    (168448, "Pumpkin", VEG, ["pumpkin", "kaddu", "gummadikaya", "kurbis"], []),
    (169145, "Beetroot", VEG, ["beetroot", "beet", "rote bete"], []),
    (169214, "Sweet corn, canned", VEG, ["corn", "sweet corn", "mais"], []),
    (167763, "Tamarind", FRUIT, ["tamarind", "imli", "chintapandu"], []),
    (167747, "Lemon juice", FRUIT, ["lemon", "nimbu", "nimmakaya", "zitrone"], [("1 tbsp (15 g)", 15)]),
    (170169, "Coconut, fresh", NUT, ["coconut", "kobbari", "nariyal", "kokosnuss"], []),
    (170170, "Coconut, desiccated", NUT, ["dry coconut", "desiccated coconut", "kokosraspeln"], []),
    (171705, "Avocado", FRUIT, ["avocado"], []),
    # --- Fruits
    (173944, "Banana", FRUIT, ["banana", "arati pandu", "kela", "banane"], [("1 medium (118 g)", 118)]),
    (171688, "Apple", FRUIT, ["apple", "seb", "apfel"], [("1 medium (182 g)", 182)]),
    (169097, "Orange", FRUIT, ["orange", "santra", "orange fruit"], [("1 medium (131 g)", 131)]),
    (169910, "Mango", FRUIT, ["mango", "mamidi", "aam"], [("1 mango, peeled (336 g)", 336)]),
    (174683, "Grapes", FRUIT, ["grapes", "draksha", "trauben"], [("10 grapes (49 g)", 49)]),
    (169926, "Papaya", FRUIT, ["papaya", "boppayi"], []),
    (168191, "Dates (medjool)", FRUIT, ["dates", "khajur", "datteln"], []),
    (169134, "Pomegranate", FRUIT, ["pomegranate", "anar", "danimma", "granatapfel"], []),
    (167765, "Watermelon", FRUIT, ["watermelon", "puchakaya", "wassermelone"], []),
    (169098, "Orange juice", DRINK, ["orange juice", "orangensaft"], [("1 glass (250 g)", 250)]),
    # --- Dairy & eggs
    (171265, "Milk, whole (3.5%)", DAIRY, ["milk", "doodh", "palu", "vollmilch"], [("1 glass (250 g)", 250)]),
    (170872, "Milk, low fat (1.5%)", DAIRY, ["low fat milk", "fettarme milch"], [("1 glass (250 g)", 250)]),
    (171269, "Milk, skimmed", DAIRY, ["skim milk", "magermilch"], []),
    (171284, "Curd / yogurt, whole milk", DAIRY, ["curd", "dahi", "perugu", "yogurt", "joghurt"], [BOWL]),
    (170886, "Curd / yogurt, low fat", DAIRY, ["low fat curd", "low fat yogurt"], [BOWL]),
    (170894, "Greek yogurt, fat free", DAIRY, ["greek yogurt", "griechischer joghurt"], []),
    (172182, "Cottage cheese (2%)", DAIRY, ["cottage cheese", "huttenkase", "koernigfrischkaese"], []),
    (171248, "Ricotta, part skim", DAIRY, ["ricotta"], []),
    (170845, "Mozzarella", DAIRY, ["mozzarella"], []),
    (171241, "Gouda", DAIRY, ["gouda", "cheese", "kase"], [("1 slice (20 g)", 20)]),
    (173418, "Cream cheese", DAIRY, ["cream cheese", "frischkase"], []),
    (173430, "Butter", OIL, ["butter"], [("1 tsp (5 g)", 5)]),
    (171314, "Ghee", OIL, ["ghee", "neyyi", "clarified butter"], [("1 tsp (5 g)", 5)]),
    (171287, "Egg, raw", EGG, ["egg", "anda", "guddu", "ei"], EGG_SIZES),
    (173424, "Egg, boiled", EGG, ["boiled egg", "hard boiled egg", "gekochtes ei"], EGG_SIZES),
    (173180, "Whey protein powder", DAIRY, ["whey", "protein powder", "protein shake"], [("1 scoop (30 g)", 30)]),
    (172446, "Soy milk, unsweetened", PLANT, ["soy milk", "sojamilch"], [("1 glass (250 g)", 250)]),
    # --- Meat & fish
    (171077, "Chicken breast, raw", MEAT, ["chicken breast", "chicken", "hahnchenbrust"], []),
    (171477, "Chicken breast, roasted", MEAT, ["roasted chicken", "grilled chicken"], []),
    (173627, "Chicken thigh, raw", MEAT, ["chicken thigh", "chicken curry cut", "hahnchenschenkel"], []),
    (174370, "Lamb mince (keema), raw", MEAT, ["keema", "mutton mince", "lamb mince", "lammhack"], []),
    (175167, "Salmon, raw", FISH, ["salmon", "lachs", "fish"], []),
    (173709, "Tuna, canned in water", FISH, ["tuna", "thunfisch"], [("1 small can, drained (120 g)", 120)]),
    (175179, "Shrimp / prawns, raw", FISH, ["prawns", "shrimp", "royyalu", "garnelen"], []),
    # --- Nuts & seeds
    (172430, "Peanuts, raw", NUT, ["peanuts", "palli", "verusenaga", "moongphali", "erdnusse"], [("1 handful (30 g)", 30)]),
    (173806, "Peanuts, roasted", NUT, ["roasted peanuts"], [("1 handful (30 g)", 30)]),
    (170567, "Almonds", NUT, ["almonds", "badam", "mandeln"], [("10 almonds (12 g)", 12)]),
    (170162, "Cashews", NUT, ["cashew", "kaju", "jeedipappu"], []),
    (170187, "Walnuts", NUT, ["walnuts", "akhrot", "walnusse"], []),
    (172470, "Peanut butter", NUT, ["peanut butter", "erdnussbutter"], []),
    (170554, "Chia seeds", NUT, ["chia"], []),
    (169414, "Flax seeds", NUT, ["flax", "alsi", "leinsamen"], []),
    (170556, "Pumpkin seeds", NUT, ["pumpkin seeds", "kurbiskerne"], []),
    (170562, "Sunflower seeds", NUT, ["sunflower seeds", "sonnenblumenkerne"], []),
    # --- Oils & fats
    (171025, "Sunflower oil", OIL, ["oil", "sunflower oil", "sonnenblumenol", "nune"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (172337, "Mustard oil", OIL, ["mustard oil", "sarson"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (171412, "Coconut oil", OIL, ["coconut oil", "kobbari nune"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (171413, "Olive oil", OIL, ["olive oil", "olivenol"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (172336, "Rapeseed / canola oil", OIL, ["rapeseed oil", "canola", "rapsol"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    # --- Sweets, snacks & drinks
    (169655, "Sugar", SNACK, ["sugar", "chakkera", "cheeni", "zucker"], [("1 tsp (4 g)", 4)]),
    (169640, "Honey", SNACK, ["honey", "tene", "shahad", "honig"], [("1 tsp (7 g)", 7)]),
    (173227, "Black tea, no milk", HOT, ["tea", "black tea", "chai plain", "tee"], [("1 cup (240 g)", 240)]),
    (171890, "Coffee, black", HOT, ["coffee", "kaffee", "filter coffee black"], [("1 cup (240 g)", 240)]),
    (170273, "Dark chocolate (70-85%)", SNACK, ["dark chocolate", "zartbitter"], [("1 row (20 g)", 20)]),
    (174950, "Butter biscuits", SNACK, ["biscuits", "cookies", "kekse"], [("1 cookie (5 g)", 5)]),
    (169677, "Potato chips", SNACK, ["chips", "crisps"], [("1 small bag (40 g)", 40)]),
    (170317, "Pizza, cheese", FROZEN, ["pizza"], []),
    (168746, "Beer", DRINK, ["beer", "bier"], [("1 bottle (500 ml, 500 g)", 500)]),
]

# Diet: one tag per food. "egg" = vegetarian, with egg (or often with egg). "unknown" = it depends on the product,
# so a filter never shows it as vegetarian or vegan. Most categories have one clear answer; the rest is listed by id.
CATEGORY_DIET = {
    FRUIT: "vegan", VEG: "vegan", GRAIN: "vegan", BEAN: "vegan", PLANT: "vegan", NUT: "vegan", DRINK: "vegan",
    HOT: "vegan", OIL: "vegan", DAIRY: "vegetarian", EGG: "egg", MEAT: "meat", FISH: "fish",
    FROZEN: "unknown", READY: "unknown", SNACK: "unknown",
}
FOOD_DIET = {
    172688: "vegetarian", 172684: "vegetarian", 174924: "vegetarian",  # bread from a shop can have milk in it
    168919: "egg",         # egg noodles
    174987: "egg",         # croissant: butter, and often brushed with egg
    171314: "vegetarian",  # ghee
    173430: "vegetarian",  # butter
    168746: "unknown",     # beer: some are cleared with fish gelatine
    169655: "vegan",       # sugar
    169640: "vegetarian",  # honey: from bees, so not vegan
    170273: "vegetarian",  # dark chocolate: can have milk in it
    169677: "vegan",       # potato chips, plain and salted
    174950: "egg",         # butter cookies: often with egg
    170317: "vegetarian",  # pizza with cheese only
}
# Cheese is often made with animal rennet (from calves). Strict vegetarians want to know, so the app says so.
RENNET = {172182, 171248, 170845, 171241, 173418, 170317}

# Liquids: grams per ml, worked out from the USDA portion table (1 US cup = 236.588 ml, 1 fl oz = 29.5735 ml).
LIQUIDS = {
    171265, 170872, 171269, 172446, 169098, 167747, 173227, 171890, 168746,  # milk, soy milk, juices, tea, coffee, beer
    171025, 172337, 171412, 171413, 172336,  # oils
}
ML_PER_CUP, ML_PER_FL_OZ = 236.588, 29.5735
GLASS, SPOONS = [("1 glass", 250)], [("1 tsp", 5), ("1 tbsp", 15)]
ML_PORTIONS = {  # (label, ml)
    171265: GLASS, 170872: GLASS, 171269: GLASS, 172446: GLASS, 169098: GLASS, 167747: [("1 tbsp", 15)],
    173227: [("1 cup", 200), ("1 mug", 300)], 171890: [("1 cup", 200), ("1 mug", 300)],
    168746: [("1 bottle", 330), ("1 bottle", 500)],
    171025: SPOONS, 172337: SPOONS, 171412: SPOONS, 171413: SPOONS, 172336: SPOONS,
}

# Foods that left the list. They stay in the file with "retired", so dishes and old backups that use them still work.
RETIRED = set()

# Vitamins and minerals: US foods are often "enriched" (iron added to rice, pasta, flour) or "fortified"
# (vitamin D added to milk). German and Indian food usually is not. So for these foods the vitamin and
# mineral numbers come from the plain (unenriched / unfortified) USDA twin, while calories, protein,
# carbs, fat, fibre, sugar, saturates and salt still come from the main entry.
# Format: main fdc_id -> twin fdc_id (twin description in the comment).
MICRO_TWIN = {
    168878: 169757,  # Rice, white, long-grain, regular, unenriched, cooked without salt
    169708: 169759,  # Rice, white, long-grain, parboiled, unenriched, cooked
    168877: 169756,  # Rice, white, long-grain, regular, raw, unenriched
    169715: 168933,  # Semolina, unenriched
    169737: 168928,  # Pasta, cooked, unenriched, without added salt
    168919: 169762,  # Noodles, egg, cooked, unenriched, with added salt
    171265: 172217,  # Milk, whole, 3.25% milkfat, without added vitamin A and vitamin D
    170872: 172205,  # Milk, reduced fat, 2%, without added vitamin A and vitamin D (no plain 1% entry exists)
    171269: 173432,  # Milk, nonfat, without added vitamin A and vitamin D
    174950: 172819,  # Cookies, butter, commercially prepared, unenriched
}
# Foods with no plain twin in the dataset, where the US numbers would be clearly too high for German
# products (US bread is made with enriched flour and often has calcium added). Their vitamins and
# minerals are left as "not known" instead of showing a wrong number.
MICRO_UNKNOWN = {
    174924,  # Bread, white, commercially prepared: 3.6 mg iron and 144 mg calcium per 100 g in USDA
    172688,  # Bread, whole-wheat, commercially prepared: 161 mg calcium per 100 g in USDA
}
MICROS = ("iron", "calcium", "b12", "vitD")

# Open Food Facts products (values per 100 g copied from the pack label data on 24 Nov 2026)
OFF_FOODS = [
    {
        "barcode": "4056489423898", "name": "Magerquark (Pilos, Lidl)", "brand": "Pilos", "category": DAIRY,
        "aliases": ["quark", "magerquark", "low fat quark"], "diet": "unknown",  # can be made with rennet
        "per100g": {"kcal": 66, "protein": 12, "carbs": 4.1, "fat": 0.2, "fiber": 0, "salt": 0.1},
        "portions": [["1 pack (250 g)", 250]],
    },
    {
        "barcode": "20692230", "name": "Skyr Natural (Milbona, Lidl)", "brand": "Milbona", "category": DAIRY,
        "aliases": ["skyr"], "diet": "unknown",  # can be made with rennet
        "per100g": {"kcal": 60, "protein": 11, "carbs": 4, "fat": 0.2, "fiber": 0, "salt": 0.13},
        "portions": [["1 cup (150 g)", 150]],
    },
]


def clean_portion_label(amount: str, modifier: str, grams: float) -> str:
    """Turn a USDA portion like ('1', 'medium (7" to 7-7/8" long)', 118) into '1 medium (118 g)'."""
    mod = re.sub(r"\s*\([^)]*\)", "", modifier).strip()  # drop the inch sizes in brackets
    amt = amount.rstrip("0").rstrip(".") if "." in amount else amount
    return f"{amt} {mod} ({round(grams)} g)".strip()


def grams_per_ml(food_portions: list) -> float:
    """Weight of 1 ml, from the food's "1 cup" (or "1 fl oz") row: milk 244 g / 236.588 ml = 1.031."""
    for start, ml in (("1 cup", ML_PER_CUP), ("1 fl oz", ML_PER_FL_OZ)):
        for label, grams in food_portions:
            if label.startswith(start):
                return round(grams / ml, 3)
    sys.exit(f"No cup or fl oz in {food_portions}")


def r1(x: float) -> float:
    """Round to 1 decimal: label precision, avoids fake precision like 3.1415 g."""
    return round(x + 0.0, 1)


def r2(x: float) -> float:
    """Round to 2 decimals: for small numbers like vitamin B12 (0.45 micrograms per 100 g)."""
    return round(x + 0.0, 2)


def optional(v: dict, key: str, rounder) -> float | None:
    """A value USDA may not have measured: rounded when present, None (null in JSON) when missing.
    Missing is not the same as 0: the app counts it as 0 but tells you totals can be a little low."""
    return rounder(v[key]) if key in v else None


def main(data_dir: Path, out_file: Path) -> None:
    """Read the USDA csv files, pick our foods, convert to the app's format and write JSON."""
    wanted = {str(f[0]) for f in FOODS} | {str(t) for t in MICRO_TWIN.values()}

    descriptions = {}
    with open(data_dir / "food.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["fdc_id"] in wanted:
                descriptions[row["fdc_id"]] = row["description"]

    values = {fid: {} for fid in wanted}
    with open(data_dir / "food_nutrient.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["fdc_id"] in wanted and row["nutrient_id"] in NUTRIENTS:
                values[row["fdc_id"]][NUTRIENTS[row["nutrient_id"]]] = float(row["amount"])

    portions = {fid: [] for fid in wanted}
    with open(data_dir / "food_portion.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["fdc_id"] in wanted and row["gram_weight"]:
                label = clean_portion_label(row["amount"], row["modifier"], float(row["gram_weight"]))
                if "NLEA" not in label:  # US label serving sizes mean nothing here
                    portions[row["fdc_id"]].append([label, r1(float(row["gram_weight"]))])

    missing = wanted - descriptions.keys()
    if missing:
        sys.exit(f"These fdc ids are not in the dataset: {sorted(missing)}")

    # Swap in the twin's vitamins and minerals, or drop them (see MICRO_TWIN / MICRO_UNKNOWN above)
    for main_id, twin_id in MICRO_TWIN.items():
        main, twin = values[str(main_id)], values[str(twin_id)]
        for key in MICROS:
            main.pop(key, None)
            if key in twin:
                main[key] = twin[key]
    for food_id in MICRO_UNKNOWN:
        for key in MICROS:
            values[str(food_id)].pop(key, None)

    out = []
    for fdc_id, name, category, aliases, extra in FOODS:
        v = values[str(fdc_id)]
        fiber = v.get("fiber", 0.0)
        extra = list(extra)
        if fdc_id in LIQUIDS:
            per_ml = grams_per_ml(portions[str(fdc_id)])
            extra = [(f"{label} ({ml} ml)", r1(ml * per_ml)) for label, ml in ML_PORTIONS.get(fdc_id, [])] + extra
        food = {
            "id": f"usda-{fdc_id}",
            "name": name,
            "category": category,
            "diet": FOOD_DIET.get(fdc_id, CATEGORY_DIET[category]),
            "aliases": aliases,
            "source": {"type": "usda", "fdcId": fdc_id, "description": descriptions[str(fdc_id)]},
            "per100g": {
                "kcal": round(v.get("kcal", 0.0)),
                "protein": r1(v.get("protein", 0.0)),
                # European style: carbs without fibre (see the note at the top of this file)
                "carbs": r1(max(0.0, v.get("carbsUS", 0.0) - fiber)),
                "fat": r1(v.get("fat", 0.0)),
                "fiber": optional(v, "fiber", r1),  # not measured stays "not known", it is not a 0
                "sugar": r1(v.get("sugar", 0.0)) if "sugar" in v else None,
                "satFat": r1(v.get("satFat", 0.0)) if "satFat" in v else None,
                # salt (g) = sodium (g) x 2.5, the same rule EU labels use
                "salt": round(v.get("sodiumMg", 0.0) / 1000 * 2.5, 2) if "sodiumMg" in v else None,
                "iron": optional(v, "iron", r2),        # mg
                "calcium": optional(v, "calcium", round),  # mg, whole numbers are precise enough
                "b12": optional(v, "b12", r2),          # micrograms
                "vitD": optional(v, "vitD", r2),        # micrograms
            },
            # our home-size portions first, then up to 4 USDA ones (skipping labels we already have)
            "portions": [[label, grams] for label, grams in extra]
            + [p for p in portions[str(fdc_id)] if p[0] not in {e[0] for e in extra}][:4],
        }
        if fdc_id in LIQUIDS:
            food["gramsPerMl"] = per_ml
        if fdc_id in RENNET:
            food["rennet"] = True
        if fdc_id in RETIRED:
            food["retired"] = True
        out.append(food)

    for p in OFF_FOODS:
        out.append({
            "id": f"off-{p['barcode']}",
            "name": p["name"],
            "brand": p["brand"],
            "category": p["category"],
            "diet": p["diet"],
            "aliases": p["aliases"],
            "barcode": p["barcode"],
            "source": {"type": "off", "barcode": p["barcode"]},
            # Labels of these two products list no vitamins, so those stay null (not known)
            "per100g": {**{"sugar": None, "satFat": None, "iron": None, "calcium": None, "b12": None, "vitD": None}, **p["per100g"]},
            "portions": p["portions"],
        })

    out_file.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(out)} foods to {out_file}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = Path(__file__).resolve().parent.parent
    main(Path(sys.argv[1]), root / "app" / "src" / "data" / "foods.json")
