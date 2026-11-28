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

## Features
- Daily targets: healthy weight range (WHO BMI), calories (Mifflin-St Jeor), protein, fibre, fat and carbs
- Your own targets, inside safe limits
- Food logging: built-in foods, home-cooked dishes, your own foods from a pack label
- Today and Week views against your targets
- Vitamins and minerals (iron, calcium, vitamin B12, vitamin D) and optional supplements
- Metric and imperial units (cm or ft + in, kg, lb or stone)
- Works offline and installs on the phone's home screen

## Tech
- **App:** React + TypeScript, built as a PWA (a web app that installs on the phone). Data is stored on the
  phone (IndexedDB).
- **Cloud (planned):** Python (FastAPI) on AWS Lambda, API Gateway, DynamoDB and Cognito,
  infrastructure as code with Terraform, CI/CD with GitHub Actions, CloudWatch monitoring and budget alarms.
- **Cost goal:** about 0 EUR a month (AWS free tier).

## Roadmap
| Phase | What | Status |
|---|---|---|
| 1. Core | targets, food logging, Today and Week, stored on the phone | in progress |
| 2. Cloud | backend, login, sync, barcode scan (Open Food Facts), Terraform | planned |
| 3. Smart | "what to eat next" tips, budget view (cost per gram of protein and fibre) | planned |
| 4. Type to log | "2 rotis and a bowl of dal" understood as text; AI photo logging, off by default | planned |
| 5. DevOps | CI/CD, monitoring, budget alarms, privacy notes | planned |

## Health and safety
**Not medical advice.** Targets are estimates for healthy adults and stay inside safe limits: gentle
weight-loss speeds, calorie floors, and no weight-loss target when you are already at the bottom of the
healthy range. The health numbers come from official sources, for example WHO (BMI), NHS and NICE
(weight-loss speed), the German Nutrition Society DGE (daily vitamin and mineral values) and EFSA (upper limits).

## Privacy
Weight and food are health data. In this version everything stays on your phone: no account, no tracking,
no ads. Fonts are bundled with the app, so nothing is loaded from outside servers.

## Data sources
- Foods: USDA FoodData Central, SR Legacy (public domain)
- Packed products (Phase 2): Open Food Facts, Open Database License (ODbL)
- Home-cooked dishes: typical home recipes, every ingredient in grams, editable in the app

## Dev log
- 28 Nov 2026: started the repository with this README.
