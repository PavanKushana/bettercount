# BetterCount

*Earlier called Gramometer. The first version, a calorie dial, is kept under the tag [v1-dial](../../tree/v1-dial), and the seed-head design on the branch [seed-theme](../../tree/seed-theme).*

Know your body. Eat for it. An app that explains your body numbers (BMI and more) with the official source of every
calculation, turns them into a plan, and shows what to eat for it.

## Why
Most calorie apps start with logging food. People who do not know what their numbers mean stop quickly. This app starts
with understanding: what is it, how is it calculated, what does my result mean, what can I do.

## How it works
1. **Know:** answer four questions, pick what to calculate. Every result comes with a short explanation, a scale, what it
   means, what you can do, the calculation and a link to its source. "Just look" is always possible.
2. **Plan:** lose, keep or gain. The app works out calories, protein, fibre, fat and carbs, inside safe limits.
3. **Eat:** see foods that fit what is still missing, or let the app plan a whole day for your targets, and log with one tap
   in bowls, glasses, spoons and pieces. Food can be planned up to four weeks ahead and counts when you tick "Ate it".
4. **Check:** after some weeks the app compares your log with your weight and finds your real calorie number.

Every day is a **figure made of 100 slices**: one slice for every 1% of the day's calorie target, coloured by the nutrient it comes
from and filled from the feet up. The arms rise with the two goals, protein and fibre. The sun is the time: pull it back and the
day goes back. Every food is a small stack of slices, so you see what it is made of before you read a number. The figure has your
shape (female or male) and never gets thinner or fatter, whatever you eat or weigh; its face shows how the day is going.

## Features
- Body report: BMI with the healthy weight range, waist check, calories at rest, calories per day, body fat estimate
- Advice for every result, with its source (WHO, CDC, NICE, NHS and others); a doctor first where that belongs
- Guided plan with safe limits; your own targets inside these limits
- Weekly check-in: your real burn from your own log and weights, used only when you tap it
- "What can I eat?": ideas for what is missing, in normal portions, with diet filter and foods you do not eat
- "Plan my day": a whole day of real meals that lands near all five targets (calories, protein, fibre, fat, carbs). Every meal
  follows a meal type with one food per part (porridge, overnight oats, a yogurt bowl, eggs or a bread breakfast; a warm plate,
  dal with rice or roti, a bread dinner or a salad), so never two yogurts in one meal. Wishes: 2 to 5 meals, coffee or tea with or
  without milk, the warm meal at lunch, dinner or both, which breakfasts, and the foods you like as whole groups or single foods.
  Honest when your foods can not fill a meal or reach a target; added as planned food
- Plan ahead: food on days up to four weeks ahead (copy a day or a meal to tomorrow, the next 7 days or the same weekday).
  Planned food shows as outlines on the figure and counts only after "Ate it"
- A month calendar: a ring for how full every day was, any day one tap away, the month in numbers
- 214 foods, search in several languages, 16 categories, vegetarian and vegan filters with a "no eggs" switch
- Nuts and seeds: 33 kinds by the teaspoon, tablespoon, piece, handful or 100 g, drawn one by one; a ranking by protein, fibre,
  omega-3, iron, calcium, magnesium, zinc or vitamin E; allergens and official advice with their sources
- Amounts in bowls, plates, glasses, spoons, pieces (eggs S to XL); exact grams or ml when you want
- One-tap portions, saved meals, recent and favourite foods, "same as yesterday", quick entry for calories only (a guess)
- Your own foods from a pack label and your own dishes from ingredients; a search that finds nothing offers to add it as yours
- Any built-in food can be changed; the original is kept and Reset brings it back. Days already logged stay the same
- Change or delete an entry, clear a meal, a day or every day, always with Undo
- Week: a carousel of seven figures with day names (Mon, Tue ...), seven towers against your target line, protein and fibre days,
  weight trend with the 7-day average
- Things to touch: a figure that can be poked, spun and pulled by its hands, slices that tell which food they came from, food
  you carry up to the body, a sun that turns back the day, rulers to roll, a tape to pull up to your height, a bathroom scale
  for your weight, nuts to pour, a sip when you drink. Mitten hands, and a face with gentle moods (funny when you play, hungry
  when something is low, happy when the day is full, sleepy when it is too much), always said in words too.
  Everything works with the keyboard and with plain boxes too
- Drinks by the cup, glass or bottle; juice, milk, tea and coffee logged as food count too, alcohol does not
- Vitamins and minerals (iron, calcium, vitamin B12, vitamin D), optional supplements
- Metric and imperial units, light and dark mode, all movement off with "reduce motion"
- Works offline, installs on the phone's home screen; export, import and delete all your data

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
| `npm test` (in `app/`) | 277 unit tests: body report and its advice, target maths and safety rules, check-in, food ideas, the day plan and its meal types, own targets, units, food maths, ml and pieces, diet tags, changed foods, the food form, search, vitamins, drinks and which ones count as water, waist, weight trend, database, planned food, clear with Undo and backups, dates and the month calendar, the figure, its shapes, hands and moods, its slices, the light of the day, nuts and seeds |
| `npm run e2e` (in `app/`) | opens Microsoft Edge and clicks through the app like a person (39 tests): the first start, body report, safety rules, plan, check-in, food ideas, plan my day with its wishes, quick entry, saved meals, adding your own food from an empty search, logging, editing, undo, planning ahead and ticking, the calendar, week and its day names, dishes, settings, supplements, clearing, drinks by size and from food, favourites, weight trend, waist, food filters, ml and pieces, new food, change and Reset, the figure, its shape, scale and face, the sun, carrying food, the carousel, the rulers, nuts and seeds, reduced motion, a browser without 3D |
| `npm run typecheck` (in `app/`) | TypeScript checks every file for type mistakes |
| `npm run lint` (in `app/`) | oxlint looks for common bugs |
| `npm run build` (in `app/`) | builds the finished app into `app/dist/` |
| `python -I tools/check_food_data.py` | checks the food list, the dishes, and the nuts and seeds |

## How the code is organised
```
tools/                  build_food_db.py (food list from USDA data), check_food_data.py
app/
  src/
    main.tsx            start: styles and font, offline helper, <App />
    App.tsx             first start -> Start, otherwise the 5 tabs
    db.ts               the on-phone database (Dexie / IndexedDB): every read and write, backups
    lib/                plain logic, no screens, easy to test
      app.ts            the app's name, in one place
      body.ts           the body report: results, meaning, advice
      sources.ts        the source and link of every calculation and advice
      nuts.ts           nuts and seeds: spoons, pieces, ranking, notes
      ideas.ts          "what can I eat?"
      dayplan.ts        "plan my day": meal types and a small search for all five targets (no AI)
      checkin.ts        the weekly check-in (your real burn)
      quick.ts          entries with calories only
      targets.ts        body numbers -> daily targets (all health rules in RULES, with sources)
      micros.ts         vitamins and minerals: reference values, upper limits, supplements
      water.ts          drinks (DGE guide amount), which logged drinks count, the size of a tap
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
    state/AppData.tsx   shared data for all screens (profile, targets, catalog, supplements)
    figure/             the 3D stage: skeleton.ts and figure.ts (the body and how it moves), slices.ts and mix.ts (food -> slices),
                        light.ts (the colour of the hour), painter.ts (WebGL 2), world.ts (the scenes), touch.ts, Stage, SunArc,
                        mood.ts (how the figure feels about a day)
    pictures/           flat pictures: FoodStack and FoodMix (a food), NutPlate and nutDrawings (nuts and seeds), ResultFigure
    components/         CutText (words and numbers in slices), RollingText, PlateRuler, ScaleBar, Meters (towers), AddAsMine,
                        shared inputs, icons
    screens/            Start (first start), Today, Week, Library (foods), NutsScreen, Body, Me and their pop-ups;
                        Calendar, PlanAhead and DayPlan
    styles/             tokens.css (colours, type, shapes, movement), base.css, stage.css, controls.css, parts.css, one file per screen
    data/               foods.json, recipes.json, nuts.json
  e2e/                  browser test (Playwright)
  scripts/              make-icons.mjs (draws the app icon)
```

## Design
One idea, carried through: a **body made of slices**, and the light of the day around it.

| Part | What it means |
|---|---|
| One slice | 1% of the day's calorie target. Its colour is the nutrient it comes from (EU label factors: protein and carbs 4 kcal per gram, fat 9, fibre 2) |
| Arms | left is fibre, right is protein. A goal is reached when the hand is in its hoop |
| Slices above the head | what is over the target |
| Outlines | planned food: a plain slice with a ring in the colour it will have, filled when you tick "Ate it" |
| Shape | female or male, chosen once; never thinner or fatter (a body that changes with weight would say "thinner is better") |
| Face | gentle moods only: hungry instead of sad, sleepy instead of sick, with the same words under the calories |
| The sun | the time. Pulled back, the day plays again; let go, it comes home |
| Colours | the ground is the light of the hour, from dawn to late evening; dark mode is night |
| Plates | everything to press is a thin plate with a second one under it; the gap closes when pressed |
| Type | Anybody for numbers and titles, Hanken Grotesk for text |
| Movement | every slice has its own spring and pulls its neighbours along. No movement with "reduce motion" |

Checked, not guessed: the four nutrient colours were tested against each other for colour blindness (protanopia and
deuteranopia, every pair, light and dark), every text colour has a contrast of at least 4.5 to 1, and colour is never the only
signal. The screens stay at 60 frames a second (measured in Edge on a laptop, 3 Dec 2026); with the processor slowed down 4 times,
spinning the week dips to 50 to 57 and scrolling the food list on a phone to about 47. The stage draws at every frame while it can be seen, rests after two minutes without a touch,
lowers its sharpness on slow devices, and stops when nobody can see it. (Drawing only every second or fourth frame to save power
made Edge stop for half a second again and again, so it is all or nothing.) A browser without WebGL 2 shows a flat figure instead.

## Tech
- **App:** React + TypeScript, built as a PWA (a web app that installs on the phone) with Vite.
  Data is stored on the phone (IndexedDB through Dexie). The 3D stage is a small renderer of its own on WebGL 2, with its own
  spring physics; the rest is CSS and a little GSAP.
- **Cloud (planned):** Python (FastAPI) on AWS Lambda, API Gateway, DynamoDB and Cognito,
  infrastructure as code with Terraform, CI/CD with GitHub Actions, CloudWatch monitoring and budget alarms.
- **Cost goal:** about 0 EUR a month (AWS free tier).

## Roadmap
| Phase | What | Status |
|---|---|---|
| 1. Core | targets, food logging, Today and Week, stored on the phone | done |
| 2. Cloud | backend, login, sync, barcode scan (Open Food Facts), Terraform | planned |
| 3. Smart | "what can I eat" ideas and check-in done; budget view (cost per gram of protein and fibre) | planned |
| 4. Type to log | "2 rotis and a bowl of dal" understood as text; AI photo logging, off by default | planned |
| 5. DevOps | CI/CD, monitoring, budget alarms, privacy notes | planned |

## Health and safety
**Not medical advice.** Targets are estimates for healthy adults and stay inside safe limits: gentle
weight-loss speeds, calorie floors, and no weight-loss target when you are already at the bottom of the
healthy range. The health numbers come from official sources, for example WHO (BMI), NHS and NICE
(weight-loss speed), the German Nutrition Society DGE (daily vitamin and mineral values, drinks), EFSA (upper limits) and
NICE NG246 (waist-to-height ratio). The app lists them next to every result.

"Plan my day" is food maths, not a diet plan from a professional: normal portions from the food list, close to your targets.

Honest limits: BMI can not see muscle; the activity part of the calories is the weakest number (the app shows the FAO/WHO range
next to its own); body fat is an estimate and the app does not judge it, because there is no official WHO scale.

## Privacy
Weight and food are health data. In this version everything stays on your phone: no account, no tracking,
no ads. Fonts are bundled with the app, so nothing is loaded from outside servers.

## Food data
The built-in food list is built by a script, so every number can be traced back to its source:
- **212 basic foods** from USDA FoodData Central, SR Legacy (public domain), each with its USDA id (roti and chapati included)
- **2 German supermarket products** from Open Food Facts, Open Database License (ODbL).
  Barcode scanning for more packed products comes in Phase 2.
- 22 home-cooked dishes are in the data but hidden for now (days that used them keep working)
- Bowl, plate, piece and handful sizes are our own normal sizes: there is no official one, so the app says "about"

Every food has one diet tag (vegan, vegetarian, with egg, fish, meat, or "not sure" when it depends on the product; the
filters never show "not sure" food). Liquids have their real weight per ml, worked out from the USDA portion table
(milk: 244 g per US cup = 1.031 g per ml). Egg sizes follow the EU weight classes (Regulation (EU) 2023/2465), without
the shell. A value the source does not have stays "not known" instead of 0. Fibre from such foods shows as "at least".

**Nuts and seeds:** a level tablespoon comes from the food's own USDA portion rows ("1 tbsp", or a cup divided by 16). Three
have none there: chia (USDA survey data: 168 g a cup, so 10.5 g a tablespoon), raw cashews (the spoon of the roasted ones) and
desiccated coconut (our own estimate). Pieces are counted only where USDA gives their weight (an almond is 1.2 g). Omega-3 is the
measured ALA; where USDA lists all 18:3 fats together, the app says so. Advice comes from the DGE, BfR and BfS, allergens from
Regulation (EU) 1169/2011.

Carbs are stored the EU way (without fibre) and salt is sodium x 2.5, so the numbers match German pack labels.
For vitamins and minerals, US foods that are enriched or fortified (rice, pasta, milk) use the values of the
plain version instead, because food in Germany usually is not enriched.

| File | What it is |
|---|---|
| `tools/build_food_db.py` | builds the food list from the USDA files |
| `tools/check_food_data.py` | checks the files: no missing or negative values, no impossible numbers, every dish ingredient and every nut is a real food |
| `app/src/data/foods.json` | the food list (nutrients per 100 g, home-size portions) |
| `app/src/data/recipes.json` | the hidden home-cooked dishes |
| `app/src/data/nuts.json` | nuts and seeds: spoons, pieces, magnesium, zinc, vitamin E and omega-3 |

To rebuild the food list, download the SR Legacy CSV files from
[USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets), unzip them and run (Python 3):
```
python -I tools/build_food_db.py <folder with the unzipped csv files>
```

## Libraries
React, Dexie, GSAP, Vite, vite-plugin-pwa, Fontsource (Anybody and Hanken Grotesk, SIL Open Font License), Vitest, Playwright.
The figure, the drawings of the nuts and seeds, the icons and the animations were made for this app.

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
- 30 Nov 2026: new idea and new look: body report with sources, guided plan, food ideas, check-in, saved meals, quick entry,
  185 foods in household measures, the poster design. 170 unit tests and 16 browser tests.
- 1 Dec 2026: new design from the ground up: the seed head (flower of the day, field of the week, seed heads for foods, rulers,
  a welcome made of 340 seeds), and the nuts and seeds screen. 212 foods, 205 unit tests and 25 browser tests.
- 2 Dec 2026: the Body theme: a 3D figure made of 100 slices on every screen, the sun as the time of the day, the light of the hour,
  the week as a carousel, food carried to the body, plate rulers. 234 unit tests and 31 browser tests.
- 3 Dec 2026: renamed BetterCount. Plan ahead up to four weeks (ticked when eaten), a month calendar, "Plan my day" (a whole day for
  all five targets), drinks by the cup, glass or bottle (and from food), "add as my food" from an empty search, day names in the
  week, and a figure with your shape, mitten hands, a face with gentle moods and a bathroom scale. Plan my day builds real meals
  (meal types, morning drink, warm meal, groups as liked foods), and roti is in the food list. 277 unit tests and 39 browser tests.
