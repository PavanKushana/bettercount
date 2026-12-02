"""
check_food_data.py - checks the built-in food list and the home-cooked dishes before they are used.

What it checks:
  foods.json    every food has an id, a name, one of the app's categories, a diet tag and nutrients per 100 g;
                a liquid has a believable weight per ml;
                no negative numbers; protein + carbs + fat + fibre is never more than 100 g in 100 g;
                calories stay below 900 per 100 g (pure fat has about 900); every portion has grams.
  recipes.json  every dish has servings and ingredients, and every ingredient is a real food from foods.json.
  nuts.json     every nut and seed points to a real food, a tablespoon is about three teaspoons, weights are believable.

How to run (from the repository root):
  python -I tools/check_food_data.py

It prints what it checked and a few example foods, and ends with "All checks passed" or a list of problems.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "app" / "src" / "data"

# The nutrients every food must have, and the ones that may be null (not measured by the source)
REQUIRED = ("kcal", "protein", "carbs", "fat")
OPTIONAL = ("fiber", "sugar", "satFat", "salt", "iron", "calcium", "b12", "vitD")


# Must match app/src/lib/categories.ts and the Diet type in app/src/lib/types.ts
CATEGORIES = {"fruits", "vegetables", "grains", "beans", "dairy", "eggs", "meat", "fish", "plant", "nuts",
              "frozen", "ready", "snacks", "drinks", "hotdrinks", "oils"}
DIETS = {"vegan", "vegetarian", "egg", "fish", "meat", "unknown"}


def check_foods(foods: list) -> list:
    """Return a list of problems found in the food list (empty list = all good)."""
    problems = []
    seen = set()
    for food in foods:
        fid = food.get("id", "<no id>")
        if fid in seen:
            problems.append(f"{fid}: the same id is used twice")
        seen.add(fid)
        for key in ("name", "category", "diet", "per100g", "portions"):
            if key not in food:
                problems.append(f"{fid}: missing '{key}'")
        if food.get("category") not in CATEGORIES:
            problems.append(f"{fid}: unknown category '{food.get('category')}'")
        if food.get("diet") not in DIETS:
            problems.append(f"{fid}: unknown diet '{food.get('diet')}'")
        if food.get("category") in ("meat", "fish") and food.get("diet") != food["category"]:
            problems.append(f"{fid}: is in '{food['category']}' but tagged '{food.get('diet')}'")
        # water weighs 1 g per ml; oil is lighter (0.91), syrups are heavier
        if "gramsPerMl" in food and not 0.85 <= food["gramsPerMl"] <= 1.4:
            problems.append(f"{fid}: {food['gramsPerMl']} g per ml is not believable")
        n = food.get("per100g", {})
        for key in REQUIRED:
            if not isinstance(n.get(key), (int, float)):
                problems.append(f"{fid}: '{key}' must be a number")
        for key in REQUIRED + OPTIONAL:
            value = n.get(key)
            if isinstance(value, (int, float)) and value < 0:
                problems.append(f"{fid}: '{key}' is negative ({value})")
        # 100 g of food can not hold more than 100 g of nutrients (water and ash make up the rest)
        weight = sum(n.get(k, 0) or 0 for k in ("protein", "carbs", "fat", "fiber"))
        if weight > 100.5:  # 0.5 g room for rounding to 1 decimal
            problems.append(f"{fid}: protein + carbs + fat + fibre = {weight:.1f} g in 100 g")
        if (n.get("kcal") or 0) > 900:
            problems.append(f"{fid}: {n['kcal']} kcal per 100 g is more than pure fat")
        for label, grams in food.get("portions", []):
            if not label or not grams or grams <= 0:
                problems.append(f"{fid}: portion '{label}' has no grams")
    return problems


def check_recipes(recipes: list, food_ids: set) -> list:
    """Return a list of problems found in the dishes (empty list = all good)."""
    problems = []
    seen = set()
    for recipe in recipes:
        rid = recipe.get("id", "<no id>")
        if rid in seen:
            problems.append(f"{rid}: the same id is used twice")
        seen.add(rid)
        if not recipe.get("servings") or recipe["servings"] <= 0:
            problems.append(f"{rid}: servings must be more than 0")
        if not recipe.get("ingredients"):
            problems.append(f"{rid}: has no ingredients")
        for item in recipe.get("ingredients", []):
            if item.get("foodId") not in food_ids:
                problems.append(f"{rid}: ingredient '{item.get('foodId')}' is not in foods.json")
            if not item.get("grams") or item["grams"] <= 0:
                problems.append(f"{rid}: ingredient '{item.get('foodId')}' has no grams")
    return problems


def check_nuts(nuts: list, food_ids: set) -> list:
    """Return a list of problems found in the nuts and seeds (empty list = all good)."""
    problems = []
    for nut in nuts:
        for v in nut["variants"]:
            name = f"{nut['name']} ({v['label']})"
            if v["foodId"] not in food_ids:
                problems.append(f"{name}: '{v['foodId']}' is not in foods.json")
            if not 1 <= v["tbsp"] <= 20:  # 15 ml of seeds or nut butter
                problems.append(f"{name}: a tablespoon of {v['tbsp']} g is not believable")
            if not 2.4 <= v["tbsp"] / v["tsp"] <= 3.6:
                problems.append(f"{name}: {v['tbsp']} g is not about three times {v['tsp']} g")
            if "piece" in v and not 0.1 <= v["piece"]["grams"] <= 15:
                problems.append(f"{name}: a piece of {v['piece']['grams']} g is not believable")
            for key, value in v["extras"].items():
                if value is not None and value < 0:
                    problems.append(f"{name}: '{key}' is negative ({value})")
    return problems


def main() -> None:
    """Load the files, run the checks, print a short report and exit with 1 if anything is wrong."""
    foods = json.loads((DATA / "foods.json").read_text(encoding="utf-8"))
    recipes = json.loads((DATA / "recipes.json").read_text(encoding="utf-8"))
    nuts = json.loads((DATA / "nuts.json").read_text(encoding="utf-8"))

    usda = sum(1 for f in foods if f.get("source", {}).get("type") == "usda")
    print(f"Foods: {len(foods)} ({usda} from USDA, {len(foods) - usda} from Open Food Facts)")
    print(f"Home-cooked dishes: {len(recipes)}")
    print(f"Nuts and seeds: {len(nuts)}")

    print("\nA few foods (per 100 g):")
    for fid in ("usda-171477", "usda-172421", "usda-168878", "usda-173904", "usda-168462"):
        food = next((f for f in foods if f["id"] == fid), None)
        if food:
            n = food["per100g"]
            print(f"  {food['name']:<26} {n['kcal']:>4} kcal  protein {n['protein']:>4} g  "
                  f"carbs {n['carbs']:>4} g  fat {n['fat']:>4} g  fibre {n['fiber']:>4} g")

    food_ids = {f["id"] for f in foods}
    problems = check_foods(foods) + check_recipes(recipes, food_ids) + check_nuts(nuts, food_ids)
    if problems:
        print(f"\n{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("\nAll checks passed")


if __name__ == "__main__":
    main()
