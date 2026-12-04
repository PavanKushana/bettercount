"""
build_food_db.py - builds the app's built-in food list (app/src/data/foods.json)
and the spoon sizes and extra nutrients of the nuts and seeds (app/src/data/nuts.json).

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
    # Only for nuts and seeds (nuts.json)
    "1090": "magnesium",  # Magnesium, Mg (mg)
    "1095": "zinc",       # Zinc, Zn (mg)
    "1109": "vitE",       # Vitamin E, alpha-tocopherol (mg)
    "1404": "ala",        # PUFA 18:3 n-3 (omega-3, alpha-linolenic acid) (g)
    "1270": "fat183",     # PUFA 18:3, all kinds together (g): USDA often lists only this one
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
HANDFUL = ("1 handful (30 g)", 30)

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
    (168919, "Egg noodles, cooked", GRAIN, ["noodles", "egg noodles"], [("1 plate (200 g)", 200)]),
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
    (168463, "Spinach, cooked", VEG, ["cooked spinach"], [BOWL]),
    (169260, "Okra (bhindi), raw", VEG, ["okra", "bhindi", "bendakaya", "ladies finger"], []),
    (169986, "Cauliflower (gobi), raw", VEG, ["cauliflower", "gobi", "blumenkohl"], []),
    (170017, "Green peas, cooked", VEG, ["peas", "matar", "batani", "erbsen"], [BOWL]),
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
    (170379, "Broccoli", VEG, ["broccoli", "brokkoli"], [BOWL]),
    (169251, "Mushrooms", VEG, ["mushroom", "champignons", "pilze"], [("1 medium (18 g)", 18)]),
    (168448, "Pumpkin", VEG, ["pumpkin", "kaddu", "gummadikaya", "kurbis"], []),
    (169145, "Beetroot", VEG, ["beetroot", "beet", "rote bete"], []),
    (169214, "Sweet corn, canned", VEG, ["corn", "sweet corn", "mais"], []),
    (167763, "Tamarind", FRUIT, ["tamarind", "imli", "chintapandu"], []),
    (167747, "Lemon juice", FRUIT, ["lemon", "nimbu", "nimmakaya", "zitrone"], []),
    (170169, "Coconut, fresh", NUT, ["coconut", "kobbari", "nariyal", "kokosnuss"], []),
    (170170, "Coconut, desiccated", NUT, ["dry coconut", "desiccated coconut", "kokosraspeln"], [("1 tbsp (5 g)", 5)]),
    (171705, "Avocado", FRUIT, ["avocado"], [("1 avocado (201 g)", 201)]),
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
    (169098, "Orange juice", DRINK, ["orange juice", "orangensaft"], []),
    # --- Dairy & eggs
    (171265, "Milk, whole", DAIRY, ["milk", "doodh", "palu", "vollmilch"], []),
    (170872, "Milk, low fat (1%)", DAIRY, ["low fat milk", "fettarme milch"], []),
    (171269, "Milk, skimmed", DAIRY, ["skim milk", "magermilch"], []),
    (171284, "Curd / yogurt, whole milk", DAIRY, ["curd", "dahi", "perugu", "yogurt", "joghurt"], [BOWL]),
    (170886, "Curd / yogurt, low fat", DAIRY, ["low fat curd", "low fat yogurt"], [BOWL]),
    (170894, "Greek yogurt, fat free", DAIRY, ["greek yogurt", "griechischer joghurt"], [BOWL]),
    (172182, "Cottage cheese (2%)", DAIRY, ["cottage cheese", "huttenkase", "koernigfrischkaese"], [("1 pack (200 g)", 200)]),
    (171248, "Ricotta, part skim", DAIRY, ["ricotta"], []),
    (170845, "Mozzarella", DAIRY, ["mozzarella"], [("1 ball (125 g)", 125)]),
    (171241, "Gouda", DAIRY, ["gouda", "cheese", "kase"], [("1 slice (20 g)", 20)]),
    (173418, "Cream cheese", DAIRY, ["cream cheese", "frischkase"], [("1 tbsp (15 g)", 15)]),
    (173430, "Butter", OIL, ["butter"], [("1 tsp (5 g)", 5)]),
    (171314, "Ghee", OIL, ["ghee", "neyyi", "clarified butter"], [("1 tsp (5 g)", 5)]),
    (171287, "Egg, raw", EGG, ["egg", "anda", "guddu", "ei"], EGG_SIZES),
    (173424, "Egg, boiled", EGG, ["boiled egg", "hard boiled egg", "gekochtes ei"], EGG_SIZES),
    (173180, "Whey protein powder", DAIRY, ["whey", "protein powder", "protein shake"], [("1 scoop (30 g)", 30)]),
    (172446, "Soy milk, original", PLANT, ["soy milk", "sojamilch"], []),
    # --- Meat & fish
    (171077, "Chicken breast, raw", MEAT, ["chicken breast", "chicken", "hahnchenbrust"], [("1 piece (150 g)", 150)]),
    (171477, "Chicken breast, roasted", MEAT, ["roasted chicken", "grilled chicken"], [("1 piece (100 g)", 100)]),
    (173627, "Chicken thigh, raw", MEAT, ["chicken thigh", "chicken curry cut", "hahnchenschenkel"], [("1 thigh without skin (149 g)", 149)]),
    (174370, "Lamb mince (keema), raw", MEAT, ["keema", "mutton mince", "lamb mince", "lammhack"], [("1 portion (125 g)", 125)]),
    (175167, "Salmon, raw", FISH, ["salmon", "lachs", "fish"], [("1 piece (125 g)", 125)]),
    (173709, "Tuna, canned in water", FISH, ["tuna", "thunfisch"], [("1 small can, drained (120 g)", 120)]),
    (175179, "Shrimp / prawns, raw", FISH, ["prawns", "shrimp", "royyalu", "garnelen"], [("1 portion (100 g)", 100)]),
    # --- Nuts & seeds. "tbsp" and "tsp" become level spoons with the weight from the USDA table (see spoons_of)
    (172430, "Peanuts, raw", NUT, ["peanuts", "palli", "verusenaga", "moongphali", "erdnusse"], [HANDFUL, "tbsp"]),
    (173806, "Peanuts, roasted", NUT, ["roasted peanuts", "gerostete erdnusse"], [HANDFUL, "tbsp"]),
    (170567, "Almonds", NUT, ["almonds", "badam", "mandeln"],
     [HANDFUL, ("10 almonds (12 g)", 12), ("1 almond (1.2 g)", 1.2), "tbsp"]),
    (170162, "Cashews", NUT, ["cashew", "kaju", "jeedipappu"], [HANDFUL, "tbsp"]),
    (170187, "Walnuts", NUT, ["walnuts", "akhrot", "walnusse"], [HANDFUL, ("1 half (2 g)", 2), "tbsp"]),
    (172470, "Peanut butter", NUT, ["peanut butter", "erdnussbutter"], ["tbsp", "tsp"]),
    (170554, "Chia seeds", NUT, ["chia", "chiasamen"], ["tbsp", "tsp"]),
    (169414, "Flax seeds", NUT, ["flax", "alsi", "avise ginjalu", "leinsamen", "linseed"],
     [("1 tbsp, whole (10.3 g)", 10.3), ("1 tbsp, ground (7 g)", 7), ("1 tsp, whole (3.4 g)", 3.4), ("1 tsp, ground (2.5 g)", 2.5)]),
    (170556, "Pumpkin seeds", NUT, ["pumpkin seeds", "kaddu ke beej", "gummadi ginjalu", "kurbiskerne"], ["tbsp", "tsp", HANDFUL]),
    (170562, "Sunflower seeds", NUT, ["sunflower seeds", "surajmukhi", "sonnenblumenkerne"], ["tbsp", "tsp", HANDFUL]),
    # --- Oils & fats
    (171025, "Sunflower oil", OIL, ["oil", "sunflower oil", "sonnenblumenol", "nune"], []),
    (172337, "Mustard oil", OIL, ["mustard oil", "sarson"], []),
    (171412, "Coconut oil", OIL, ["coconut oil", "kobbari nune"], []),
    (171413, "Olive oil", OIL, ["olive oil", "olivenol"], []),
    (172336, "Rapeseed / canola oil", OIL, ["rapeseed oil", "canola", "rapsol"], []),
    # --- Sweets, snacks & drinks
    (169655, "Sugar", SNACK, ["sugar", "chakkera", "cheeni", "zucker"], [("1 tsp (4 g)", 4)]),
    (169640, "Honey", SNACK, ["honey", "tene", "shahad", "honig"], [("1 tsp (7 g)", 7)]),
    (173227, "Black tea, no milk", HOT, ["tea", "black tea", "chai plain", "tee"], []),
    (171890, "Coffee, black", HOT, ["coffee", "kaffee", "filter coffee black"], []),
    (170273, "Dark chocolate (70-85%)", SNACK, ["dark chocolate", "zartbitter"], [("1 row (20 g)", 20)]),
    (174950, "Butter biscuits", SNACK, ["biscuits", "cookies", "kekse"], [("1 cookie (5 g)", 5)]),
    (169677, "Potato chips", SNACK, ["chips", "crisps"], [("1 small bag (40 g)", 40)]),
    (170317, "Pizza, cheese", FROZEN, ["pizza"], [("1 pizza (350 g)", 350), ("1/2 pizza (175 g)", 175)]),
    (168746, "Beer", DRINK, ["beer", "bier"], []),
    # --- Added 30 Nov 2026
    (174852, "Cola", DRINK, ["cola", "coke"], []),
    (175099, "Cola, sugar free (aspartame)", DRINK, ["cola zero", "diet cola", "cola light"], []),
    (173205, "Lemon-lime soda", DRINK, ["sprite", "lemonade", "limonade"], []),
    (173647, "Water, tap", DRINK, ["water", "wasser"], []),
    (173933, "Apple juice", DRINK, ["apple juice", "apfelsaft"], []),
    (171891, "Espresso", HOT, ["espresso", "coffee"], []),
    (171917, "Green tea", HOT, ["green tea", "gruner tee"], []),
    (170874, "Buttermilk", DAIRY, ["buttermilk", "chaas", "majjiga", "buttermilch"], []),
    (171304, "Greek yogurt, whole milk", DAIRY, ["greek yogurt", "griechischer joghurt"], [BOWL]),
    (171251, "Emmental (Swiss cheese)", DAIRY, ["emmental", "swiss cheese", "emmentaler", "kase"], [("1 slice (25 g)", 25)]),
    (170848, "Parmesan", DAIRY, ["parmesan"], [("1 tbsp, grated (5 g)", 5)]),
    (173420, "Feta", DAIRY, ["feta", "schafskase"], [("1/4 pack (50 g)", 50)]),
    (170859, "Whipping cream (36% fat)", DAIRY, ["cream", "sahne", "schlagsahne"], []),
    (172183, "Egg white, raw", EGG, ["egg white", "eiweiss"], [("1 egg white (33 g)", 33)]),
    (173423, "Egg, fried", EGG, ["fried egg", "spiegelei"], [("1 egg (46 g)", 46)]),
    (172187, "Egg, scrambled", EGG, ["scrambled egg", "ruhrei"], [("1 portion, 2 eggs (122 g)", 122)]),
    (174036, "Beef mince, 20% fat, raw", MEAT, ["beef mince", "rinderhack", "hackfleisch"], [("1 portion (125 g)", 125)]),
    (168249, "Pork tenderloin, raw", MEAT, ["pork", "schweinefilet"], [("1 piece (125 g)", 125)]),
    (174515, "Turkey breast, raw", MEAT, ["turkey", "putenbrust"], [("1 piece (125 g)", 125)]),
    (172376, "Chicken drumstick, roasted", MEAT, ["drumstick", "chicken leg", "hahnchenkeule"], []),
    (173864, "Ham, sliced", MEAT, ["ham", "schinken"], [("1 slice (28 g)", 28)]),
    (172938, "Salami", MEAT, ["salami"], [("1 slice (10 g)", 10)]),
    (172964, "Frankfurter sausage", MEAT, ["frankfurter", "wiener", "sausage", "wurst"], [("1 sausage (76 g)", 76)]),
    (171955, "Cod, raw", FISH, ["cod", "kabeljau"], [("1 piece (125 g)", 125)]),
    (173725, "Alaska pollock, raw", FISH, ["pollock", "seelachs"], [("1 piece (125 g)", 125)]),
    (175116, "Herring, raw", FISH, ["herring", "hering"], [("1 piece (100 g)", 100)]),
    (173687, "Smoked salmon", FISH, ["smoked salmon", "raucherlachs"], [("1 slice (25 g)", 25)]),
    (174272, "Tempeh", PLANT, ["tempeh"], [("1/2 pack (100 g)", 100)]),
    (174289, "Hummus", PLANT, ["hummus"], [("1 tbsp (15 g)", 15)]),
    (174832, "Almond milk, unsweetened", PLANT, ["almond milk", "mandelmilch", "mandeldrink"], []),
    (174195, "Fish sticks", FROZEN, ["fish fingers", "fischstabchen"], [("1 stick (28 g)", 28)]),
    (170118, "French fries, oven", FROZEN, ["fries", "pommes"], [("1 portion (150 g)", 150)]),
    (169288, "Spinach, frozen, cooked", FROZEN, ["frozen spinach", "tk spinat"], [BOWL]),
    (170472, "Mixed vegetables, frozen, cooked", FROZEN, ["mixed vegetables", "gemusemischung"], [BOWL]),
    (167575, "Ice cream, vanilla", FROZEN, ["ice cream", "eis", "vanilleeis"], [("1 scoop (66 g)", 66)]),
    (168917, "Quinoa, cooked", GRAIN, ["quinoa"], [BOWL]),
    (169700, "Couscous, cooked", GRAIN, ["couscous"], [BOWL]),
    (169761, "Wheat flour, white", GRAIN, ["maida", "flour", "weizenmehl"], [("1 tbsp (8 g)", 8)]),
    (175031, "Bread roll", GRAIN, ["roll", "brotchen", "semmel"], [("1 roll (57 g)", 57)]),
    (171845, "Naan", GRAIN, ["naan"], [("1 naan (90 g)", 90)]),
    # roti for "Plan my day" (dal with roti); sizes from the USDA portion table (one piece)
    (174075, "Roti / chapati, whole wheat", GRAIN, ["roti", "chapati", "chapathi", "phulka", "fulka", "rotli", "atta roti"], [("1 roti (43 g)", 43)]),
    (171844, "Roti / chapati, plain (white flour)", GRAIN, ["roti", "chapati", "maida roti", "plain roti"], [("1 roti (68 g)", 68)]),
    (173801, "Chickpeas, canned, drained", BEAN, ["canned chickpeas", "kichererbsen dose"], [BOWL]),
    (175243, "Kidney beans, canned, drained", BEAN, ["canned kidney beans", "kidneybohnen dose"], [BOWL]),
    (167762, "Strawberries", FRUIT, ["strawberry", "erdbeeren"], [BOWL]),
    (171711, "Blueberries", FRUIT, ["blueberry", "heidelbeeren", "blaubeeren"], [("1 handful (50 g)", 50)]),
    (169118, "Pear", FRUIT, ["pear", "birne"], [("1 medium (178 g)", 178)]),
    (168153, "Kiwi", FRUIT, ["kiwi"], [("1 kiwi (69 g)", 69)]),
    (169124, "Pineapple", FRUIT, ["pineapple", "ananas"], []),
    (169928, "Peach", FRUIT, ["peach", "pfirsich"], [("1 medium (150 g)", 150)]),
    (169105, "Mandarin", FRUIT, ["mandarin", "tangerine", "mandarine"], [("1 medium (88 g)", 88)]),
    (168165, "Raisins", FRUIT, ["raisins", "rosinen", "kishmish"], [("1 tbsp (10 g)", 10)]),
    (168429, "Lettuce (butterhead)", VEG, ["lettuce", "salad", "kopfsalat"], [("1 bowl of leaves (55 g)", 55)]),
    (169291, "Zucchini", VEG, ["zucchini", "courgette"], [("1 medium (196 g)", 196)]),
    (169246, "Leek", VEG, ["leek", "lauch", "porree"], [("1 leek (89 g)", 89)]),
    (170005, "Spring onion", VEG, ["spring onion", "fruhlingszwiebel"], [("1 medium (15 g)", 15)]),
    (170051, "Tomatoes, canned", VEG, ["canned tomatoes", "dosentomaten"], [("1/2 can (200 g)", 200)]),
    (170581, "Hazelnuts", NUT, ["hazelnut", "haselnusse"], [HANDFUL, ("10 nuts (14 g)", 14), "tbsp"]),
    (170150, "Sesame seeds", NUT, ["sesame", "til", "nuvvulu", "sesam"], ["tbsp", "tsp"]),
    (170173, "Coconut milk, canned", NUT, ["coconut milk", "kokosmilch"], []),
    (171009, "Mayonnaise", OIL, ["mayonnaise", "mayo"], [("1 tbsp (14 g)", 14)]),
    (168556, "Ketchup", OIL, ["ketchup"], [("1 tbsp (17 g)", 17)]),
    (172234, "Mustard", OIL, ["mustard", "senf"], [("1 tsp (5 g)", 5)]),
    (174277, "Soy sauce", OIL, ["soy sauce", "sojasauce"], [("1 tbsp (16 g)", 16)]),
    (167587, "Milk chocolate", SNACK, ["milk chocolate", "schokolade"], [("1 row (20 g)", 20)]),
    (168000, "Chocolate hazelnut spread", SNACK, ["chocolate spread", "nuss nougat creme"], [("1 tbsp (19 g)", 19)]),
    (169641, "Jam", SNACK, ["jam", "marmelade", "konfiture"], [("1 tbsp (20 g)", 20)]),
    # --- Added 1 Dec 2026: more nuts and seeds
    (170158, "Almonds, roasted", NUT, ["roasted almonds", "badam", "gerostete mandeln"], [HANDFUL, ("10 almonds (13 g)", 13), "tbsp"]),
    (170571, "Cashews, roasted", NUT, ["roasted cashew", "kaju", "gerostete cashewkerne"], [HANDFUL, "tbsp"]),
    (170557, "Pumpkin seeds, roasted", NUT, ["roasted pumpkin seeds", "gerostete kurbiskerne"], ["tbsp", "tsp", HANDFUL]),
    (170563, "Sunflower seeds, roasted", NUT, ["roasted sunflower seeds", "gerostete sonnenblumenkerne"], ["tbsp", "tsp", HANDFUL]),
    (169412, "Sesame seeds, hulled", NUT, ["white sesame", "til", "nuvvulu", "geschalter sesam"], ["tbsp", "tsp"]),
    (170148, "Hemp seeds, hulled", NUT, ["hemp hearts", "bhang ke beej", "hanfsamen"], ["tbsp", "tsp"]),
    (171330, "Poppy seeds", NUT, ["poppy", "khus khus", "gasagasalu", "mohn"], ["tbsp", "tsp"]),
    (169407, "Watermelon seeds, shelled", NUT, ["watermelon seeds", "magaz", "tarbooz ke beej", "wassermelonenkerne"], ["tbsp", "tsp"]),
    (170149, "Lotus seeds, dried", NUT, ["lotus seeds", "kamal gatta", "lotussamen"], [HANDFUL, "tbsp"]),
    (170184, "Pistachios", NUT, ["pistachio", "pista", "pistazien"], [HANDFUL, "tbsp"]),
    (170185, "Pistachios, roasted", NUT, ["roasted pistachio", "pista", "gerostete pistazien"], [HANDFUL, "tbsp"]),
    (170182, "Pecans", NUT, ["pecan", "pekannusse"], [HANDFUL, ("1 half (1.5 g)", 1.5), "tbsp"]),
    (170569, "Brazil nuts", NUT, ["brazil nut", "paranusse"], [("1 nut (5 g)", 5), ("2 nuts (10 g)", 10)]),
    (170178, "Macadamia nuts", NUT, ["macadamia"], [HANDFUL, ("1 nut (2.6 g)", 2.6), "tbsp"]),
    (170591, "Pine nuts", NUT, ["pine nuts", "chilgoza", "pinienkerne"], ["tbsp", "tsp", HANDFUL]),
    (170190, "Chestnuts, roasted", NUT, ["chestnut", "maronen", "esskastanien"], [("1 chestnut (8.4 g)", 8.4), ("5 chestnuts (42 g)", 42)]),
    (170585, "Mixed nuts, roasted (with peanuts)", NUT, ["mixed nuts", "nuss mix", "nussmischung"], [HANDFUL, "tbsp"]),
    (168588, "Almond butter", NUT, ["almond butter", "badam butter", "mandelmus"], ["tbsp", "tsp"]),
    (170163, "Cashew butter", NUT, ["cashew butter", "kaju butter", "cashewmus"], ["tbsp", "tsp"]),
    (170155, "Sunflower seed butter", NUT, ["sunflower butter", "sonnenblumenkernmus"], ["tbsp", "tsp"]),
    (170189, "Tahini (sesame paste)", NUT, ["tahini", "til paste", "sesammus", "tahin"], ["tbsp", "tsp"]),
    (170923, "Cumin seeds (jeera)", NUT, ["cumin", "jeera", "jeelakarra", "kreuzkummel"], ["tsp", "tbsp"]),
    (171323, "Fennel seeds (saunf)", NUT, ["fennel", "saunf", "sopu", "fenchelsamen"], ["tsp", "tbsp"]),
    (171324, "Fenugreek seeds (methi)", NUT, ["fenugreek", "methi", "menthulu", "bockshornklee"], ["tsp", "tbsp"]),
    (170922, "Coriander seeds (dhania)", NUT, ["coriander seeds", "dhania", "dhaniyalu", "koriandersamen"], ["tsp", "tbsp"]),
    (170929, "Mustard seeds, ground", NUT, ["mustard seeds", "rai", "avalu", "senfkorner", "senfmehl"], ["tsp", "tbsp"]),
    (170918, "Caraway seeds", NUT, ["caraway", "shahi jeera", "kummel"], ["tsp", "tbsp"]),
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
    174195: "fish",  # Fish sticks
    170118: "vegan",  # French fries, oven
    169288: "vegan",  # Spinach, frozen, cooked
    170472: "vegan",  # Mixed vegetables, frozen, cooked
    167575: "vegetarian",  # Ice cream, vanilla
    175031: "vegetarian",  # Bread roll
    171845: "vegetarian",  # Naan
    174075: "vegetarian", 171844: "vegetarian",  # roti from a shop can have milk or ghee in it (home-made roti is vegan)
    171009: "egg",  # Mayonnaise
    167587: "vegetarian",  # Milk chocolate
    168000: "vegetarian",  # Chocolate hazelnut spread
    169641: "vegan",  # Jam
}
# Cheese is often made with animal rennet (from calves). Strict vegetarians want to know, so the app says so.
RENNET = {172182, 171248, 170845, 171241, 173418, 170317, 171251, 170848, 173420}

# Liquids: grams per ml, worked out from the USDA portion table (1 US cup = 236.588 ml, 1 fl oz = 29.5735 ml).
LIQUIDS = {
    171265, 170872, 171269, 172446, 169098, 167747, 173227, 171890, 168746,  # milk, soy milk, juices, tea, coffee, beer
    171025, 172337, 171412, 171413, 172336,  # oils
    174852, 175099, 173205, 173647, 173933, 171891, 171917, 170874, 170859, 174832, 170173,  # added 30 Nov 2026
}
ML_PER_CUP, ML_PER_FL_OZ = 236.588, 29.5735
GLASS, SPOONS = [("1 glass", 250)], [("1 tsp", 5), ("1 tbsp", 15)]
ML_PORTIONS = {  # (label, ml)
    171265: GLASS, 170872: GLASS, 171269: GLASS, 172446: GLASS, 169098: GLASS, 167747: [("1 tbsp", 15)],
    173227: [("1 cup", 200), ("1 mug", 300)], 171890: [("1 cup", 200), ("1 mug", 300)],
    168746: [("1 bottle", 330), ("1 bottle", 500)],
    171025: SPOONS, 172337: SPOONS, 171412: SPOONS, 171413: SPOONS, 172336: SPOONS,
    174852: [("1 can", 330), ("1 glass", 250), ("1 bottle", 500)],
    175099: [("1 can", 330), ("1 glass", 250), ("1 bottle", 500)],
    173205: [("1 can", 330), ("1 glass", 250), ("1 bottle", 500)],
    173647: [("1 glass", 250), ("1 bottle", 500)],
    173933: [("1 glass", 250)],
    171891: [("1 espresso cup", 30), ("1 double", 60)],
    171917: [("1 cup", 200), ("1 mug", 300)],
    170874: [("1 glass", 250)],
    170859: [("1 tbsp", 15), ("1 small cup", 100)],
    174832: [("1 glass", 250)],
    170173: [("1 tbsp", 15), ("1/2 can", 200)],
}

# Sizes nobody here uses (US sizes, whole packages, doubles). Approved list: notes, 29 Nov 2026.
ODD_SIZE = re.compile(
    r"\boz\b|fl oz|\bquart\b|package|container|\bstick\b|1 pat\b|1 unit|servings? per|pureed|mashed|1 head|block|1 melon|1 gourd|1 bunch|"
    r"\blb\b|roast \(|1 breast \(1150|cubic inch|grams 1 serving|yields|individual|1 liter|drink box|1 drink \(368|can or bottle|cup cup|whipped|"
    r"1 fruit \(905|1 slice \(166|1 can \(190|1 cup, melted|miniature|serving 1/2|serving 2 TBSP|1 cup chips|"
    r"jumbo|crumbs|cubes \(35|1 piece \(272|can yields|in shell|with hulls|1 serving packet|1 packet|chopped \(136"
)
DOUBLE_SIZE = {  # the same size is already there under a better name
    171265: ["1 tbsp (15 g)"], 167747: ["1 tbsp (15 g)"], 171287: ["1 large (50 g)", "1 extra large (56 g)"],
    173424: ["1 large (50 g)", "1 tbsp (8 g)"], 170440: ["1 medium (167 g)"], 171413: ["1 tablespoon (14 g)", "1 tsp (4 g)"],
    171025: ["1 tsp (4 g)"], 172337: ["1 tsp (4 g)"], 171412: ["1 tsp (4 g)"], 172336: ["1 tsp (4 g)"],
    173227: ["1 cup (237 g)"], 171890: ["1 cup (237 g)"], 172470: ["2 tbsp (32 g)"],
}
RENAME_SIZE = {
    "1 large (61 g)": "1 egg (61 g)", "1 avocado, NS as to Florida or California (201 g)": "1 avocado (201 g)",
    "1 kernel (1 g)": "1 kernel (0.7 g)", "10 kernels (84 g)": "10 chestnuts (84 g)",
}
MAX_SIZES = 4  # a short list: the sizes people really use

# Foods whose numbers are for the raw or dry food. The app says so, and never offers them as "eat this now".
RAW = re.compile(r"\braw\b|\bdry\b|flour|Semolina|for recipes", re.I)
RAW_CATEGORIES = {GRAIN, BEAN, MEAT, FISH, EGG}
EATEN_DRY = {173904}  # oats: many people eat them without cooking
SPICES = {170923, 171323, 171324, 170922, 170929, 170918}  # spice seeds: used for cooking, marked like raw food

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
    175031, 171845, 174195,  # bread roll, naan, fish sticks: enriched US flour
    174832,  # almond milk: calcium and vitamin D are added in the US
}
MICROS = ("iron", "calcium", "b12", "vitD")

# ---------- nuts and seeds: spoons, pieces and extra nutrients (nuts.json) ----------

# Level spoons come from the food's own USDA portion rows: "1 tbsp", or "1 cup" / 16 (a US cup is 16 tablespoons).
# These have neither, so they take the number from somewhere else:
SPOON_FROM_FOOD = {170162: 170571}  # raw cashews: the spoon of roasted cashews (same size and shape)
SPOON_FROM_FNDDS = {170554: 168 / 16}  # chia: USDA FNDDS, food 2707590, 1 cup = 168 g
SPOON_OWN = {170170: 5.0}  # desiccated coconut: our own estimate

# What the nuts and seeds screen shows, in this order: (drawing, name, group, variants).
# A variant is (label, fdc_id, piece). piece = (one, many, grams of one) from the USDA rows ("1 almond" = 1.2 g,
# "1 oz (49 kernels)" = 28.35 g), or None when there is no number for it.
NUT_BAR = [
    ("chia", "Chia seeds", "seeds", [("Dried", 170554, None)]),
    ("almond", "Almonds", "nuts", [("Raw", 170567, ("almond", "almonds", 1.2)), ("Roasted", 170158, ("almond", "almonds", 28.35 / 22))]),
    ("cashew", "Cashews", "nuts", [("Raw", 170162, None), ("Roasted", 170571, None)]),
    ("pumpkin", "Pumpkin seeds", "seeds", [("Dried", 170556, None), ("Roasted", 170557, None)]),
    ("sunflower", "Sunflower seeds", "seeds", [("Dried", 170562, None), ("Roasted", 170563, None)]),
    ("flax", "Flax seeds", "seeds", [("Whole", 169414, None), ("Ground", 169414, None)]),
    ("walnut", "Walnuts", "nuts", [("Dried", 170187, ("half", "halves", 28.35 / 14))]),
    ("sesame", "Sesame seeds", "seeds", [("Whole", 170150, None), ("Hulled", 169412, None)]),
    ("pistachio", "Pistachios", "nuts",
     [("Raw", 170184, ("kernel", "kernels", 28.35 / 49)), ("Roasted", 170185, ("kernel", "kernels", 28.35 / 49))]),
    ("hemp", "Hemp seeds", "seeds", [("Hulled", 170148, None)]),
    ("hazelnut", "Hazelnuts", "nuts", [("Raw", 170581, ("nut", "nuts", 1.4))]),
    ("peanut", "Peanuts", "nuts", [("Raw", 172430, None), ("Roasted", 173806, ("peanut", "peanuts", 1.0))]),
    ("poppy", "Poppy seeds", "seeds", [("Dried", 171330, None)]),
    ("pecan", "Pecans", "nuts", [("Raw", 170182, ("half", "halves", 28.35 / 19))]),
    ("brazil", "Brazil nuts", "nuts", [("Dried", 170569, ("nut", "nuts", 5.0))]),
    ("macadamia", "Macadamia nuts", "nuts", [("Raw", 170178, ("nut", "nuts", 28.35 / 11))]),
    ("pine", "Pine nuts", "nuts", [("Dried", 170591, ("nut", "nuts", 0.17))]),
    ("watermelon", "Watermelon seeds", "seeds", [("Shelled", 169407, None)]),
    ("lotus", "Lotus seeds", "seeds", [("Dried", 170149, ("seed", "seeds", 28.35 / 42))]),
    ("chestnut", "Chestnuts", "nuts", [("Roasted", 170190, ("chestnut", "chestnuts", 8.4))]),
    ("coconut", "Coconut", "nuts", [("Fresh", 170169, None), ("Desiccated", 170170, None)]),
    ("mixed", "Mixed nuts", "nuts", [("Roasted, with peanuts", 170585, None)]),
    ("peanutbutter", "Peanut butter", "butters", [("Smooth", 172470, None)]),
    ("almondbutter", "Almond butter", "butters", [("Plain", 168588, None)]),
    ("cashewbutter", "Cashew butter", "butters", [("Plain", 170163, None)]),
    ("sunflowerbutter", "Sunflower seed butter", "butters", [("Plain", 170155, None)]),
    ("tahini", "Tahini", "butters", [("Roasted sesame", 170189, None)]),
    ("cumin", "Cumin (jeera)", "spices", [("Seeds", 170923, None)]),
    ("fennel", "Fennel (saunf)", "spices", [("Seeds", 171323, None)]),
    ("fenugreek", "Fenugreek (methi)", "spices", [("Seeds", 171324, None)]),
    ("coriander", "Coriander (dhania)", "spices", [("Seeds", 170922, None)]),
    ("mustard", "Mustard (rai)", "spices", [("Ground", 170929, None)]),
    ("caraway", "Caraway", "spices", [("Seeds", 170918, None)]),
]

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
            if label.startswith(start) and "whipped" not in label:  # a cup of whipped cream is half air
                return round(grams / ml, 3)
    sys.exit(f"No cup or fl oz in {food_portions}")


def sizes(fdc_id: int, extra: list, usda: list) -> list:
    """The sizes of a food: our home sizes first, then USDA ones, without odd sizes and doubles, at most MAX_SIZES."""
    out = [[label, grams] for label, grams in extra]
    for label, grams in [p for p in usda if p[0] not in {e[0] for e in extra}][:4]:
        if ODD_SIZE.search(label) or label in DOUBLE_SIZE.get(fdc_id, []):
            continue
        if any(abs(grams - g) < 0.6 for _, g in out):  # the same size under another name
            continue
        if fdc_id in LIQUIDS and extra and "ml" not in label:  # liquids are measured in ml
            continue
        out.append([RENAME_SIZE.get(label, label), grams])
    return out[:MAX_SIZES]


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


def spoons_of(fdc_id: int, portions: dict, kind: str = "") -> tuple:
    """(grams of a level teaspoon, grams of a level tablespoon, where it comes from) of a nut or seed.
    kind: "ground" for the ground row of a food that has both (flax)."""
    if fdc_id in SPOON_OWN:
        return r1(SPOON_OWN[fdc_id] / 3), SPOON_OWN[fdc_id], "own"
    if fdc_id in SPOON_FROM_FNDDS:
        return r1(SPOON_FROM_FNDDS[fdc_id] / 3), r1(SPOON_FROM_FNDDS[fdc_id]), "fndds"
    source = "twin" if fdc_id in SPOON_FROM_FOOD else "usda"
    tbsp = tsp = cup = None
    for label, grams in portions[str(SPOON_FROM_FOOD.get(fdc_id, fdc_id))]:
        name = re.sub(r" \(\d+ g\)$", "", label)  # "1 tbsp, whole (10 g)" -> "1 tbsp, whole"
        if ("ground" in name) != (kind == "ground") or ODD_SIZE.search(label):
            continue
        number = re.match(r"(\d+) tbsp\b", name)  # hemp has "3 tbsp", peanut butter "2 tbsp"
        if number and tbsp is None:
            tbsp = grams / int(number[1])
        if re.match(r"1 tsp\b", name) and tsp is None:
            tsp = grams
        if name.startswith("1 cup") and cup is None:
            cup = grams
    if tbsp is None:
        if cup is None:
            sys.exit(f"No spoon and no cup for {fdc_id}")
        tbsp = cup / 16
    return r1(tsp if tsp is not None else tbsp / 3), r1(tbsp), source


def nut_bar(values: dict, portions: dict) -> list:
    """The content of nuts.json: every variant with its spoons, its piece and the extra nutrients per 100 g."""
    out = []
    for art, name, group, variants in NUT_BAR:
        rows = []
        for label, fdc_id, piece in variants:
            v = values[str(fdc_id)]
            tsp, tbsp, source = spoons_of(fdc_id, portions, "ground" if fdc_id == 169414 and label == "Ground" else "")
            row = {"label": label, "foodId": f"usda-{fdc_id}", "tsp": tsp, "tbsp": tbsp, "spoonFrom": source}
            if piece:
                row["piece"] = {"one": piece[0], "many": piece[1], "grams": r2(piece[2])}
            row["extras"] = {
                "magnesium": optional(v, "magnesium", round),  # mg
                "zinc": optional(v, "zinc", r1),  # mg
                "vitE": optional(v, "vitE", r1),  # mg
                "omega3": r2(v["ala"]) if "ala" in v else optional(v, "fat183", r2),  # g
            }
            if "ala" not in v and "fat183" in v:
                row["omega3All"] = True  # USDA lists all 18:3 fats together for this one
            rows.append(row)
        out.append({"art": art, "name": name, "group": group, "variants": rows})
    return out


def main(data_dir: Path, out_file: Path, nuts_file: Path) -> None:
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
        if "tbsp" in extra or "tsp" in extra:
            tsp, tbsp, _source = spoons_of(fdc_id, portions)
            spoon = {"tsp": (f"1 tsp ({tsp:g} g)", tsp), "tbsp": (f"1 tbsp ({tbsp:g} g)", tbsp)}
            extra = [spoon[item] if isinstance(item, str) else item for item in extra]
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
            "portions": sizes(fdc_id, extra, portions[str(fdc_id)]),
        }
        if fdc_id in LIQUIDS:
            food["gramsPerMl"] = per_ml
        if (category in RAW_CATEGORIES and RAW.search(name) and fdc_id not in EATEN_DRY) or fdc_id in SPICES:
            food["raw"] = True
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
    bar = nut_bar(values, portions)
    nuts_file.write_text(json.dumps(bar, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(bar)} nuts and seeds to {nuts_file}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = Path(__file__).resolve().parent.parent
    data = root / "app" / "src" / "data"
    main(Path(sys.argv[1]), data / "foods.json", data / "nuts.json")
