/**
 * seeds.spec.ts - the parts people touch, in a real browser: the flower of the day, the field of the week,
 * the rulers of the first start, and the nuts and seeds screen.
 */
import { expect, test, type Page } from "@playwright/test";
import { add, answerQuestions, setUp } from "./helpers";

/** Opens the nuts and seeds screen. */
async function openNuts(page: Page) {
  await page.getByRole("button", { name: "Foods", exact: true }).click();
  await page.getByRole("button", { name: /^Nuts and seeds/ }).click();
  await expect(page.getByRole("heading", { name: "Chia seeds" })).toBeVisible();
}

test("the flower tells its numbers, and a touched seed tells its food", async ({ page }) => {
  await setUp(page);
  const flower = page.getByRole("img", { name: /kcal eaten/ });
  await expect(flower).toHaveAttribute("aria-label", /^0 kcal eaten of 2,400\. 2,400 kcal left\. Protein 0%, fibre 0%\.$/);
  await expect(page.getByText("One seed grows for every 10 kcal you eat.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "By meal" })).toHaveCount(0); // nothing to arrange yet

  await add(page, "breakfast", "lentils", /^Lentils, cooked/);
  await expect(flower).toHaveAttribute("aria-label", /^174 kcal eaten/);
  await page.evaluate(() => window.scrollTo(0, 0)); // adding scrolled down to the meals
  await page.waitForTimeout(1500); // the seeds travel to their places
  const box = (await flower.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText(/Lentils, cooked, breakfast: 17 seeds \(174 kcal\)/)).toBeVisible();
  // next to the seeds: the food is let go again
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.16);
  await expect(page.getByText("Touch a seed to see its food.")).toBeVisible();

  await page.getByRole("radio", { name: "By meal" }).click();
  await expect(page.getByRole("radio", { name: "By meal" })).toHaveAttribute("aria-checked", "true");
});

test("the day over its target says so", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add to dinner" }).click();
  await sheet.getByRole("button", { name: "Quick add" }).click();
  await sheet.getByLabel("Calories, about").fill("2650");
  await sheet.getByRole("button", { name: "Add 2,650 kcal" }).click();
  await expect(page.getByRole("img", { name: /250 kcal over/ })).toBeVisible();
  await expect(page.getByText("kcal over", { exact: true })).toBeVisible();
});

test("the week is a field: choose a day, open it", async ({ page }) => {
  await setUp(page);
  await add(page, "lunch", "rye bread", /^Bread, rye/);
  await page.getByRole("button", { name: "Week", exact: true }).click();
  const field = page.getByRole("group", { name: /^Calories per day this week/ });
  await expect(field.getByRole("button")).toHaveCount(7);
  const today = field.locator('[aria-pressed="true"]');
  await expect(today).toHaveAttribute("aria-label", /83 kcal$/); // one slice, 32 g
  await expect(page.locator(".field-pick")).toContainText("83 kcal");
  // the keyboard works too: the first Enter chooses, the second one opens the day
  await today.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("rulers and the flower to pull: by keyboard and by dragging, always the same as the box", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("radio", { name: "Female", exact: true }).click();

  const ageRuler = page.getByRole("slider", { name: "Age ruler" });
  await expect(ageRuler).toHaveAttribute("aria-valuetext", "not chosen yet");
  await ageRuler.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("textbox", { name: "Age", exact: true })).toHaveValue("28");
  await page.getByRole("textbox", { name: "Age", exact: true }).fill("41");
  await expect(ageRuler).toHaveAttribute("aria-valuetext", "41 years");
  await expect(page.getByText("41 years, 41 seeds")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  // pull the flower: the pointer decides the height
  const stage = page.getByRole("slider", { name: "Height, pull the flower" });
  await page.waitForTimeout(900); // the question has grown in
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.25, { steps: 6 });
  await page.mouse.up();
  const height = Number(await page.getByRole("textbox", { name: "Height", exact: true }).inputValue());
  expect(height).toBeGreaterThan(165);
  expect(height).toBeLessThan(200);
  await stage.focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("textbox", { name: "Height", exact: true })).toHaveValue(String(height + 1));
  await page.getByRole("button", { name: "Next" }).click();

  // in stones the two boxes follow the ruler
  await page.getByRole("radio", { name: "stone" }).click();
  await page.getByRole("slider", { name: "Weight ruler" }).focus();
  await page.keyboard.press("ArrowRight"); // 154 lb + 1
  await expect(page.getByRole("textbox", { name: "Weight" })).toHaveValue("11");
  await expect(page.getByRole("textbox", { name: "and" })).toHaveValue("1");
});

test("nuts and seeds: measures, pieces, numbers, and one tap to log", async ({ page }) => {
  await setUp(page);
  await openNuts(page);

  // chia: a tablespoon to start with, then 100 g
  await expect(page.getByRole("img", { name: "10.5 g of chia seeds" })).toBeVisible();
  const numbers = page.locator(".nut-numbers");
  await expect(numbers).toContainText(/Fibre\s*3\.6 g/);
  const amounts = page.getByRole("radiogroup", { name: "Amount" });
  await amounts.getByRole("radio", { name: /^100 g/ }).click();
  await expect(page.getByRole("img", { name: "100 g of chia seeds" })).toBeVisible();
  await expect(numbers).toContainText(/Fibre\s*34\.4 g/);
  await expect(numbers).toContainText(/Calcium\s*631 mg/);

  // almonds are counted, and there are roasted ones
  await page.getByRole("radiogroup", { name: "Pick one" }).getByRole("radio", { name: "Almonds" }).click();
  await expect(page.getByText(/30 g is about 25 almonds/)).toBeVisible();
  await amounts.getByRole("radio", { name: /^10 almonds/ }).click();
  await expect(page.getByRole("img", { name: "12 g of almonds, about 10 almonds" })).toBeVisible();
  await page.getByRole("radio", { name: "Roasted" }).click();
  await expect(page.getByRole("img", { name: /^12\.9 g of almonds/ })).toBeVisible();
  await page.getByRole("radio", { name: "Raw" }).click();

  // the ruler, then log it
  await page.getByRole("slider", { name: "Amount ruler" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("img", { name: /^12\.5 g of almonds/ })).toBeVisible();
  await amounts.getByRole("radio", { name: /^1 handful/ }).click();
  await page.getByRole("button", { name: /^Add 30 g to/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added Almonds, 30 g" })).toBeVisible();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.locator(".entry-row")).toContainText("1 handful (30 g)");
  await expect(page.locator(".entry-row")).toContainText("174 kcal");
});

test("nuts and seeds: press and hold pours more", async ({ page }) => {
  await setUp(page);
  await openNuts(page);
  const picture = page.locator(".nut-rosette");
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const grams = Number(/^([\d.]+) g/.exec((await picture.getAttribute("aria-label"))!)![1]);
  expect(grams).toBeGreaterThan(14);
  await page.waitForTimeout(600);
  await expect(picture).toHaveAttribute("aria-label", new RegExp(`^${grams} g`)); // it stops when the finger lets go
});

test("nuts and seeds: the ranking, the shelves, and what is good to know", async ({ page }) => {
  await setUp(page);
  await openNuts(page);
  const ranking = page.getByRole("region", { name: "Which one has the most?" });
  const first = ranking.locator(".rank-name").first();
  await expect(first).toHaveText(/1\. Hemp seeds/); // protein per tablespoon
  await ranking.getByRole("radio", { name: "100 g" }).click();
  await ranking.getByRole("radio", { name: "Fibre" }).click();
  await expect(first).toHaveText(/1\. Chia seeds/);
  await expect(ranking.getByText(/2 left out: the source has no number/)).toBeVisible();
  await ranking.getByRole("radio", { name: "Omega-3" }).click();
  await expect(first).toHaveText(/1\. Flax seeds \*/);
  await expect(ranking.getByText(/USDA lists all 18:3 fats together/)).toBeVisible();

  // a row chooses that nut, with its warning and its source
  await ranking.getByRole("button", { name: /Flax seeds/ }).click();
  await expect(page.getByRole("heading", { name: "Flax seeds" })).toBeVisible();
  const know = page.getByRole("region", { name: "Good to know" });
  await expect(know.getByText(/up to 15 to 20 g a day/)).toBeVisible();
  await expect(know.getByRole("link", { name: "BfR 2026" })).toHaveAttribute("href", /^https:\/\/www\.bfr\.bund\.de\//);

  // the shelf with the butters: spoons, no handful
  await page.getByRole("radio", { name: "Butters" }).click();
  await expect(page.getByRole("heading", { name: "Peanut butter" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /handful/i })).toHaveCount(0);
  await expect(know.getByText("Allergen: peanuts.")).toBeVisible();

  // all numbers of the food, and back
  await page.getByRole("button", { name: /^All numbers of Peanut butter/ }).click();
  await expect(page.getByRole("dialog").getByText("Where its calories come from")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Back to foods" }).click();
  await expect(page.getByRole("heading", { name: "Foods", exact: true })).toBeVisible();
});

test("a food shows what it is made of, and search finds nuts by other names", async ({ page }) => {
  await answerQuestions(page);
  await page.getByRole("button", { name: "Calculate" }).click();
  await page.getByRole("button", { name: "Just look, no plan" }).click();
  await page.getByRole("button", { name: "Foods", exact: true }).click();
  await page.getByPlaceholder("Search").fill("pista");
  await expect(page.getByRole("button", { name: /^Pistachios/ })).toHaveCount(2);
  await page.getByPlaceholder("Search").fill("olive oil");
  await page.getByRole("button", { name: /^Olive oil/ }).click();
  await expect(page.locator(".food-mix-list")).toHaveText(/Fat 100%/);
});

test("with reduced motion everything is there, just still", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 400, height: 860 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setUp(page);
  await add(page, "breakfast", "oats", /^Oats, rolled/);
  await expect(page.getByRole("img", { name: /152 kcal eaten/ })).toBeVisible();
  await openNuts(page);
  await page.getByRole("radio", { name: /^1 handful/ }).click();
  await expect(page.getByRole("img", { name: "30 g of chia seeds" })).toBeVisible();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.locator(".field-pick")).toContainText("152 kcal");
  expect(errors).toEqual([]);
  await context.close();
});
