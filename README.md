# Gramometer

A meter for your grams. Gramometer is a calorie and nutrition tracker: it works out your daily targets,
you log what you eat, and it shows how much of your calories, protein, fibre, fat and carbs you have used up.

## Why
Most calorie apps only count. Logging is slow, home-cooked dishes are hard to log, and they don't tell you
which foods give you the most protein for your money. Gramometer puts all of that in one place.

## How it works
It works like a money budget, but for food:
1. **The budget:** from your height, weight, age, sex and activity, it works out what you can "spend" each day
   (for example 2,000 kcal, 100 g protein, 30 g fibre).
2. **The spending:** you log what you eat. Every food and dish carries its own numbers.
3. **What's left:** the app shows how much of each budget is used up, today and over the week.

Every day is shown as a measuring instrument: a **dial** for calories (the needle points at what you have eaten,
the red line starts at your target; it tilts in 3D with your finger, the mouse or the phone) and **four meters** for protein, fibre, fat and carbs.

## Features
- Daily targets: healthy weight range (WHO BMI), calories (Mifflin-St Jeor), protein, fibre, fat and carbs,
  with the full working shown
- Your own targets, inside safe limits
- Food logging: built-in foods, home-cooked dishes, your own foods from a pack label, your own version of a dish
- Amounts in grams, by piece (eggs in sizes S to XL, slices, cups) and, for liquids, in ml
- 16 food categories; vegetarian and vegan filters, with a "no eggs" switch
- Any built-in food can be changed; the original is kept and Reset brings it back. Days already logged stay the same
- Change or delete an entry (with Undo), "same as yesterday" for a meal
- Clear a meal, a day or every day in one go, with Undo
- Favourites: starred foods and dishes come first
- Drinks: a glass that fills up, with the DGE amount as a guide
- Today (dial and meters) and Week (seven small dials, calories per day, how often protein and fibre were reached)
- Vitamins and minerals (iron, calcium, vitamin B12, vitamin D) and optional supplements
- Weight log: the newest weight updates your targets; trend chart with the 7-day average and kg per week
- Waist check: waist-to-height ratio with the NICE groups
- Metric and imperial units (cm or ft + in, kg, lb or stone)
- A real 3D dial on the welcome screen; all movement is off with "reduce motion"
- Light and dark mode, works offline, installs on the phone's home screen
- Export, import and delete all your data

## Run it
Needs Node.js 20.19+ or 22.12+.
```
cd app
npm install
npm run dev
```
Open the "Local" address in the browser. To try it on a phone, open the "Network" address
(phone and laptop on the same WiFi).

The offline mode and "install on the home screen" only work on `https://` addresses (or `localhost`).
On the phone over WiFi, start it with `HTTPS=1 npm run dev` (Git Bash) and accept the certificate warning once.

## Checks
| Command | What it does |
|---|---|
| `npm test` (in `app/`) | 120 unit tests: target maths and safety rules, own targets, units, food maths, ml and pieces, diet tags, changed foods, the food form, search, vitamins, drinks, waist, weight trend, database, clear with Undo and backups |
| `npm run e2e` (in `app/`) | opens Microsoft Edge and clicks through the app like a person (7 tests): welcome, logging, editing, undo, week, dishes, settings, supplements, clearing, drinks, favourites, weight trend, waist, food filters, ml and pieces, new food, change and Reset |
| `npm run typecheck` (in `app/`) | TypeScript checks every file for type mistakes |
| `npm run lint` (in `app/`) | oxlint looks for common bugs |
| `npm run build` (in `app/`) | builds the finished app into `app/dist/` |
| `python -I tools/check_food_data.py` | checks the food list and the dishes |

## How the code is organised
```
tools/                  build_food_db.py (food list from USDA data), check_food_data.py
app/
  src/
    main.tsx            start: fonts, styles, offline helper, <App />
    App.tsx             first start -> Welcome, otherwise the 4 tabs
    db.ts               the on-phone database (Dexie / IndexedDB): every read and write, backups
    lib/                plain logic, no screens, easy to test
      targets.ts        body numbers -> daily targets (all health rules in RULES, with sources)
      micros.ts         vitamins and minerals: reference values, upper limits, supplements
      water.ts          drinks (DGE guide amount)
      waist.ts          waist-to-height ratio (NICE groups)
      trend.ts          weight: 7-day average, kg per week
      nutrition.ts      per-100 g maths, adding up, dish per serving
      amount.ts         "how much did you eat" (grams, ml, pieces, portions, servings)
      categories.ts     the food categories
      diet.ts           vegetarian and vegan filters, the diet of a dish
      foodEdits.ts      changes to built-in foods (only the difference is saved)
      foodForm.ts       checks for a typed-in pack label
      text.ts           the words of the food screens, ready for a second language
      units.ts          cm / ft + in, kg / lb / stone
      search.ts         search in several languages
      dates.ts          local day keys, Monday weeks
      catalog.ts        built-in + your own foods and dishes
      types.ts          the shape of every piece of data
      tilt.ts           lets the dial lean in 3D
    state/AppData.tsx   shared data for all screens (profile, targets, catalog, supplements)
    components/         Dial (the calories dial), Dial3D (the three.js one), Meters (the four nutrient meters),
                        shared inputs, icons
    screens/            Welcome, Today, Week, Library, Me and their pop-ups
    styles/             tokens.css (colours, fonts), app.css (layout)
    data/               foods.json, recipes.json
  e2e/                  browser test (Playwright)
  scripts/              make-icons.mjs (draws the app icon)
```

## Tech
- **App:** React + TypeScript, built as a PWA (a web app that installs on the phone) with Vite.
  Data is stored on the phone (IndexedDB through Dexie). Animations with GSAP and CSS 3D;
  the welcome dial is drawn with three.js, loaded only there.
- **Cloud (planned):** Python (FastAPI) on AWS Lambda, API Gateway, DynamoDB and Cognito,
  infrastructure as code with Terraform, CI/CD with GitHub Actions, CloudWatch monitoring and budget alarms.
- **Cost goal:** about 0 EUR a month (AWS free tier).

## Roadmap
| Phase | What | Status |
|---|---|---|
| 1. Core | targets, food logging, Today and Week, stored on the phone | done |
| 2. Cloud | backend, login, sync, barcode scan (Open Food Facts), Terraform | planned |
| 3. Smart | "what to eat next" tips, budget view (cost per gram of protein and fibre) | planned |
| 4. Type to log | "2 rotis and a bowl of dal" understood as text; AI photo logging, off by default | planned |
| 5. DevOps | CI/CD, monitoring, budget alarms, privacy notes | planned |

## Health and safety
**Not medical advice.** Targets are estimates for healthy adults and stay inside safe limits: gentle
weight-loss speeds, calorie floors, and no weight-loss target when you are already at the bottom of the
healthy range. The health numbers come from official sources, for example WHO (BMI), NHS and NICE
(weight-loss speed), the German Nutrition Society DGE (daily vitamin and mineral values, drinks), EFSA (upper limits) and
NICE NG246 (waist-to-height ratio).

## Privacy
Weight and food are health data. In this version everything stays on your phone: no account, no tracking,
no ads. Fonts are bundled with the app, so nothing is loaded from outside servers.

## Food data
The built-in food list is built by a script, so every number can be traced back to its source:
- **118 basic foods** from USDA FoodData Central, SR Legacy (public domain), each with its USDA id
- **2 German supermarket products** from Open Food Facts, Open Database License (ODbL).
  Barcode scanning for more packed products comes in Phase 2.
- **22 home-cooked dishes**: typical home recipes, every ingredient in grams, editable in the app

Every food has one diet tag (vegan, vegetarian, with egg, fish, meat, or "not sure" when it depends on the product; the
filters never show "not sure" food). Liquids have their real weight per ml, worked out from the USDA portion table
(milk: 244 g per US cup = 1.031 g per ml). Egg sizes follow the EU weight classes (Regulation (EU) 2023/2465), without
the shell. A value the source does not have stays "not known" instead of 0. Fibre from such foods shows as "at least".

Carbs are stored the EU way (without fibre) and salt is sodium x 2.5, so the numbers match German pack labels.
For vitamins and minerals, US foods that are enriched or fortified (rice, pasta, milk) use the values of the
plain version instead, because food in Germany usually is not enriched.

| File | What it is |
|---|---|
| `tools/build_food_db.py` | builds the food list from the USDA files |
| `tools/check_food_data.py` | checks both files: no missing or negative values, no impossible numbers, every dish ingredient is a real food |
| `app/src/data/foods.json` | the food list (nutrients per 100 g, home-size portions) |
| `app/src/data/recipes.json` | the home-cooked dishes |

To rebuild the food list, download the SR Legacy CSV files from
[USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets), unzip them and run (Python 3):
```
python -I tools/build_food_db.py <folder with the unzipped csv files>
```

## Libraries
React, Dexie, GSAP, three.js, Vite, vite-plugin-pwa, Fontsource (Figtree, Bricolage Grotesque, JetBrains Mono),
Vitest, Playwright.

## Dev log
- 28 Nov 2026: started the repository with this README.
- 28 Nov 2026: first full version of the app: daily targets with safety rules, the food list and 22 home-cooked
  dishes, logging with edit and undo, Today with the calories dial and the four meters, Week, dishes and your own
  foods, vitamins and supplements, weight log, backups, light and dark mode, offline app. 71 unit tests and
  1 browser test.
- 28 Nov 2026: clear a meal, a day or every day with Undo; favourites; drinks; weight trend; waist check; round dial that
  tilts in 3D, a three.js dial on the welcome screen, and movement across the app. 90 unit tests and 3 browser tests.
- 29 Nov 2026: food basics: categories, vegetarian and vegan filters, ml and pieces, changing any food with Reset, a food
  form with the EU label fields (fibre optional). 120 unit tests and 7 browser tests.
