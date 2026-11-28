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

# The curated list: (fdc_id, name shown in the app, category, search aliases, extra portions [(label, grams)])
# Extra portions in grams are typical home sizes (my estimates, shown with the grams so you can correct them).
G, D, V, F, M, E, N, O, S = (
    "Grains & breads", "Dals & legumes", "Vegetables", "Fruits", "Dairy & eggs",
    "Meat & fish", "Nuts & seeds", "Oils & fats", "Sweets, snacks & drinks",
)
BOWL = ("1 bowl (150 g)", 150)
FOODS = [
    # --- Grains & breads
    (168878, "Rice, white, cooked", G, ["rice", "annam", "chawal", "bhaat", "white rice"], [BOWL, ("1 plate (250 g)", 250)]),
    (169708, "Rice, parboiled, cooked", G, ["boiled rice", "parboiled rice", "ponni"], [BOWL]),
    (169704, "Rice, brown, cooked", G, ["brown rice"], [BOWL]),
    (168877, "Rice, white, raw (for recipes)", G, ["raw rice", "basmati raw", "sona masoori raw"], []),
    (168893, "Whole wheat flour (atta)", G, ["atta", "wheat flour", "chapati flour", "godhuma pindi"], []),
    (169715, "Semolina (rava / sooji)", G, ["rava", "sooji", "suji", "semolina"], []),
    (169714, "Rice flour", G, ["rice flour", "biyyam pindi"], []),
    (173904, "Oats, rolled, dry", G, ["oats", "haferflocken", "oatmeal dry"], [("1 serving (40 g)", 40)]),
    (172688, "Bread, whole wheat", G, ["brown bread", "vollkornbrot", "whole wheat bread"], []),
    (172684, "Bread, rye", G, ["rye bread", "roggenbrot"], []),
    (174924, "Bread, white (toast)", G, ["white bread", "toast", "toastbrot"], []),
    (169737, "Pasta, cooked", G, ["pasta", "spaghetti", "nudeln"], [("1 plate (200 g)", 200)]),
    (168919, "Egg noodles, cooked", G, ["noodles", "egg noodles"], []),
    (174987, "Croissant, butter", G, ["croissant"], []),
    # --- Dals & legumes (dry ones for recipes, cooked ones for quick logging)
    (172436, "Toor dal (pigeon peas), dry", D, ["toor dal", "kandi pappu", "arhar", "tuvar"], []),
    (172437, "Toor dal (pigeon peas), cooked", D, ["cooked toor dal", "plain dal"], [BOWL]),
    (174284, "Masoor dal (red lentils), dry", D, ["masoor", "red lentils", "rote linsen"], []),
    (172420, "Lentils (brown / green), dry", D, ["lentils", "linsen"], []),
    (172421, "Lentils, cooked", D, ["cooked lentils"], [BOWL]),
    (174256, "Moong (mung beans), dry", D, ["moong", "pesalu", "green gram", "mung"], []),
    (174257, "Moong (mung beans), cooked", D, ["cooked moong"], [BOWL]),
    (174259, "Urad (black gram), dry", D, ["urad", "minumulu", "black gram"], []),
    (172427, "Urad (black gram), cooked", D, ["cooked urad"], [BOWL]),
    (173756, "Chickpeas (chana), dry", D, ["chana", "chickpeas", "kabuli chana", "kichererbsen"], []),
    (173757, "Chickpeas (chana), cooked", D, ["cooked chana", "cooked chickpeas"], [BOWL]),
    (173744, "Rajma (red kidney beans), dry", D, ["rajma", "kidney beans", "kidneybohnen"], []),
    (175194, "Rajma (red kidney beans), cooked", D, ["cooked rajma"], [BOWL]),
    (172448, "Tofu, firm", D, ["tofu"], [("1/2 pack (100 g)", 100)]),
    # --- Vegetables
    (170000, "Onion", V, ["onion", "ullipaya", "pyaz", "zwiebel"], [("1 medium (110 g)", 110)]),
    (170457, "Tomato", V, ["tomato", "tamata", "tamatar", "tomate"], [("1 medium (125 g)", 125)]),
    (170440, "Potato, boiled", V, ["potato", "aloo", "bangaladumpa", "kartoffel"], [("1 medium (170 g)", 170)]),
    (168483, "Sweet potato, baked", V, ["sweet potato", "susse kartoffel"], []),
    (168462, "Spinach, raw", V, ["spinach", "palak", "palakura", "spinat"], []),
    (168463, "Spinach, cooked", V, ["cooked spinach"], []),
    (169260, "Okra (bhindi), raw", V, ["okra", "bhindi", "bendakaya", "ladies finger"], []),
    (169986, "Cauliflower (gobi), raw", V, ["cauliflower", "gobi", "blumenkohl"], []),
    (170017, "Green peas, cooked", V, ["peas", "matar", "batani", "erbsen"], []),
    (170393, "Carrot, raw", V, ["carrot", "gajar", "karotte", "mohre"], [("1 medium (60 g)", 60)]),
    (168409, "Cucumber", V, ["cucumber", "kheera", "dosakaya", "gurke"], []),
    (169228, "Brinjal (eggplant), raw", V, ["brinjal", "eggplant", "vankaya", "baingan", "aubergine"], []),
    (168393, "Bitter gourd (karela), raw", V, ["bitter gourd", "karela", "kakarakaya"], []),
    (169232, "Bottle gourd (lauki), raw", V, ["bottle gourd", "lauki", "sorakaya", "dudhi"], []),
    (170497, "Green chilli", V, ["green chilli", "mirchi", "pachi mirchi"], [("1 chilli (5 g)", 5)]),
    (170427, "Capsicum, green", V, ["capsicum", "green pepper", "paprika grun"], []),
    (170108, "Capsicum, red", V, ["red capsicum", "red pepper", "paprika rot"], []),
    (169231, "Ginger", V, ["ginger", "adrak", "allam", "ingwer"], []),
    (169230, "Garlic", V, ["garlic", "lahsun", "vellulli", "knoblauch"], [("1 clove (3 g)", 3)]),
    (169997, "Coriander leaves", V, ["coriander", "cilantro", "dhaniya", "kothimeera", "koriander"], []),
    (169975, "Cabbage", V, ["cabbage", "patta gobi", "kosu", "kohl"], []),
    (169961, "Green beans", V, ["beans", "green beans", "bohnen"], []),
    (170379, "Broccoli", V, ["broccoli", "brokkoli"], []),
    (169251, "Mushrooms", V, ["mushroom", "champignons", "pilze"], []),
    (168448, "Pumpkin", V, ["pumpkin", "kaddu", "gummadikaya", "kurbis"], []),
    (169145, "Beetroot", V, ["beetroot", "beet", "rote bete"], []),
    (169214, "Sweet corn, canned", V, ["corn", "sweet corn", "mais"], []),
    (167763, "Tamarind", V, ["tamarind", "imli", "chintapandu"], []),
    (167747, "Lemon juice", V, ["lemon", "nimbu", "nimmakaya", "zitrone"], [("1 tbsp (15 g)", 15)]),
    (170169, "Coconut, fresh", V, ["coconut", "kobbari", "nariyal", "kokosnuss"], []),
    (170170, "Coconut, desiccated", V, ["dry coconut", "desiccated coconut", "kokosraspeln"], []),
    (171705, "Avocado", V, ["avocado"], []),
    # --- Fruits
    (173944, "Banana", F, ["banana", "arati pandu", "kela", "banane"], []),
    (171688, "Apple", F, ["apple", "seb", "apfel"], []),
    (169097, "Orange", F, ["orange", "santra", "orange fruit"], []),
    (169910, "Mango", F, ["mango", "mamidi", "aam"], []),
    (174683, "Grapes", F, ["grapes", "draksha", "trauben"], []),
    (169926, "Papaya", F, ["papaya", "boppayi"], []),
    (168191, "Dates (medjool)", F, ["dates", "khajur", "datteln"], []),
    (169134, "Pomegranate", F, ["pomegranate", "anar", "danimma", "granatapfel"], []),
    (167765, "Watermelon", F, ["watermelon", "puchakaya", "wassermelone"], []),
    (169098, "Orange juice", F, ["orange juice", "orangensaft"], [("1 glass (250 g)", 250)]),
    # --- Dairy & eggs
    (171265, "Milk, whole (3.5%)", M, ["milk", "doodh", "palu", "vollmilch"], [("1 glass (250 g)", 250)]),
    (170872, "Milk, low fat (1.5%)", M, ["low fat milk", "fettarme milch"], [("1 glass (250 g)", 250)]),
    (171269, "Milk, skimmed", M, ["skim milk", "magermilch"], []),
    (171284, "Curd / yogurt, whole milk", M, ["curd", "dahi", "perugu", "yogurt", "joghurt"], [BOWL]),
    (170886, "Curd / yogurt, low fat", M, ["low fat curd", "low fat yogurt"], [BOWL]),
    (170894, "Greek yogurt, fat free", M, ["greek yogurt", "griechischer joghurt"], []),
    (172182, "Cottage cheese (2%)", M, ["cottage cheese", "huttenkase", "koernigfrischkaese"], []),
    (171248, "Ricotta, part skim", M, ["ricotta"], []),
    (170845, "Mozzarella", M, ["mozzarella"], []),
    (171241, "Gouda", M, ["gouda", "cheese", "kase"], [("1 slice (20 g)", 20)]),
    (173418, "Cream cheese", M, ["cream cheese", "frischkase"], []),
    (173430, "Butter", M, ["butter"], [("1 tsp (5 g)", 5)]),
    (171314, "Ghee", O, ["ghee", "neyyi", "clarified butter"], [("1 tsp (5 g)", 5)]),
    (171287, "Egg, raw", M, ["egg", "anda", "guddu", "ei"], []),
    (173424, "Egg, boiled", M, ["boiled egg", "hard boiled egg", "gekochtes ei"], []),
    (173180, "Whey protein powder", M, ["whey", "protein powder", "protein shake"], [("1 scoop (30 g)", 30)]),
    (172446, "Soy milk, unsweetened", M, ["soy milk", "sojamilch"], [("1 glass (250 g)", 250)]),
    # --- Meat & fish
    (171077, "Chicken breast, raw", E, ["chicken breast", "chicken", "hahnchenbrust"], []),
    (171477, "Chicken breast, roasted", E, ["roasted chicken", "grilled chicken"], []),
    (173627, "Chicken thigh, raw", E, ["chicken thigh", "chicken curry cut", "hahnchenschenkel"], []),
    (174370, "Lamb mince (keema), raw", E, ["keema", "mutton mince", "lamb mince", "lammhack"], []),
    (175167, "Salmon, raw", E, ["salmon", "lachs", "fish"], []),
    (173709, "Tuna, canned in water", E, ["tuna", "thunfisch"], [("1 small can, drained (120 g)", 120)]),
    (175179, "Shrimp / prawns, raw", E, ["prawns", "shrimp", "royyalu", "garnelen"], []),
    # --- Nuts & seeds
    (172430, "Peanuts, raw", N, ["peanuts", "palli", "verusenaga", "moongphali", "erdnusse"], [("1 handful (30 g)", 30)]),
    (173806, "Peanuts, roasted", N, ["roasted peanuts"], [("1 handful (30 g)", 30)]),
    (170567, "Almonds", N, ["almonds", "badam", "mandeln"], [("10 almonds (12 g)", 12)]),
    (170162, "Cashews", N, ["cashew", "kaju", "jeedipappu"], []),
    (170187, "Walnuts", N, ["walnuts", "akhrot", "walnusse"], []),
    (172470, "Peanut butter", N, ["peanut butter", "erdnussbutter"], []),
    (170554, "Chia seeds", N, ["chia"], []),
    (169414, "Flax seeds", N, ["flax", "alsi", "leinsamen"], []),
    (170556, "Pumpkin seeds", N, ["pumpkin seeds", "kurbiskerne"], []),
    (170562, "Sunflower seeds", N, ["sunflower seeds", "sonnenblumenkerne"], []),
    # --- Oils & fats
    (171025, "Sunflower oil", O, ["oil", "sunflower oil", "sonnenblumenol", "nune"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (172337, "Mustard oil", O, ["mustard oil", "sarson"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (171412, "Coconut oil", O, ["coconut oil", "kobbari nune"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (171413, "Olive oil", O, ["olive oil", "olivenol"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    (172336, "Rapeseed / canola oil", O, ["rapeseed oil", "canola", "rapsol"], [("1 tsp (5 g)", 5), ("1 tbsp (14 g)", 14)]),
    # --- Sweets, snacks & drinks
    (169655, "Sugar", S, ["sugar", "chakkera", "cheeni", "zucker"], [("1 tsp (4 g)", 4)]),
    (169640, "Honey", S, ["honey", "tene", "shahad", "honig"], [("1 tsp (7 g)", 7)]),
    (173227, "Black tea, no milk", S, ["tea", "black tea", "chai plain", "tee"], [("1 cup (240 g)", 240)]),
    (171890, "Coffee, black", S, ["coffee", "kaffee", "filter coffee black"], [("1 cup (240 g)", 240)]),
    (170273, "Dark chocolate (70-85%)", S, ["dark chocolate", "zartbitter"], [("1 row (20 g)", 20)]),
    (174950, "Butter biscuits", S, ["biscuits", "cookies", "kekse"], []),
    (169677, "Potato chips", S, ["chips", "crisps"], [("1 small bag (40 g)", 40)]),
    (170317, "Pizza, cheese", S, ["pizza"], []),
    (168746, "Beer", S, ["beer", "bier"], [("1 bottle (500 ml, 500 g)", 500)]),
]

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
        "barcode": "4056489423898", "name": "Magerquark (Pilos, Lidl)", "brand": "Pilos", "category": M,
        "aliases": ["quark", "magerquark", "low fat quark"],
        "per100g": {"kcal": 66, "protein": 12, "carbs": 4.1, "fat": 0.2, "fiber": 0, "salt": 0.1},
        "portions": [["1 pack (250 g)", 250]],
    },
    {
        "barcode": "20692230", "name": "Skyr Natural (Milbona, Lidl)", "brand": "Milbona", "category": M,
        "aliases": ["skyr"],
        "per100g": {"kcal": 60, "protein": 11, "carbs": 4, "fat": 0.2, "fiber": 0, "salt": 0.13},
        "portions": [["1 cup (150 g)", 150]],
    },
]


def clean_portion_label(amount: str, modifier: str, grams: float) -> str:
    """Turn a USDA portion like ('1', 'medium (7" to 7-7/8" long)', 118) into '1 medium (118 g)'."""
    mod = re.sub(r"\s*\([^)]*\)", "", modifier).strip()  # drop the inch sizes in brackets
    amt = amount.rstrip("0").rstrip(".") if "." in amount else amount
    return f"{amt} {mod} ({round(grams)} g)".strip()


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
        food = {
            "id": f"usda-{fdc_id}",
            "name": name,
            "category": category,
            "aliases": aliases,
            "source": {"type": "usda", "fdcId": fdc_id, "description": descriptions[str(fdc_id)]},
            "per100g": {
                "kcal": round(v.get("kcal", 0.0)),
                "protein": r1(v.get("protein", 0.0)),
                # European style: carbs without fibre (see the note at the top of this file)
                "carbs": r1(max(0.0, v.get("carbsUS", 0.0) - fiber)),
                "fat": r1(v.get("fat", 0.0)),
                "fiber": r1(fiber),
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
        out.append(food)

    for p in OFF_FOODS:
        out.append({
            "id": f"off-{p['barcode']}",
            "name": p["name"],
            "brand": p["brand"],
            "category": p["category"],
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
