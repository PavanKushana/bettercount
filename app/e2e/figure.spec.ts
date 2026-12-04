/**
 * figure.spec.ts - the parts people touch, in a real browser: the figure of the day, the sun, foods to carry, the week,
 * the rulers and the tape of the first start, the Body tab, and the nuts and seeds screen.
 */
import { expect, test, type Page } from "@playwright/test";
import { add, answerQuestions, putRows, setUp } from "./helpers";

/** Opens the nuts and seeds screen. */
async function openNuts(page: Page) {
  await page.getByRole("button", { name: "Foods", exact: true }).click();
  await page.getByRole("button", { name: /^Nuts and seeds/ }).click();
  await expect(page.getByRole("heading", { name: "Chia seeds" })).toBeVisible();
}

/** A quick entry with only calories. */
async function quickAdd(page: Page, meal: string, name: string, kcal: number) {
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: `Add to ${meal}` }).click();
  await sheet.getByRole("button", { name: "Quick add" }).click();
  await sheet.getByLabel("What was it? (optional)").fill(name);
  await sheet.getByLabel("Calories, about").fill(String(kcal));
  await sheet.getByRole("button", { name: `Add ${kcal.toLocaleString("en-GB")} kcal` }).click();
  await expect(sheet).toHaveCount(0);
}

test("the figure tells its numbers, and a touched slice tells its food", async ({ page }) => {
  await setUp(page);
  const figure = page.getByRole("img", { name: /kcal eaten/ });
  // how the figure feels depends on the time of day, so that last sentence may be there or not
  await expect(figure).toHaveAttribute("aria-label", /^0 kcal eaten of 2,400\. 2,400 kcal left\. Protein 0%, fibre 0%\.( The figure feels: .+)?$/);
  await expect(page.getByText("The body fills with slices as you eat")).toBeVisible();
  await expect(page.getByRole("radio", { name: "By nutrient" })).toHaveCount(0); // nothing to arrange yet

  await add(page, "breakfast", "lentils", /^Lentils, cooked/);
  await expect(figure).toHaveAttribute("aria-label", /^174 kcal eaten/);
  await page.evaluate(() => window.scrollTo(0, 0)); // adding scrolled down to the meals
  await page.waitForTimeout(1800); // the slices fly to their places

  // with the keyboard: up from the feet, Enter picks, Enter again lets go
  await figure.focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".stage-tip")).toContainText("Lentils, cooked");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Lentils, cooked, breakfast: 7 slices (174 kcal)")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Touch a slice to see its food.")).toBeVisible();

  await page.getByRole("radio", { name: "By nutrient" }).click();
  await expect(page.getByRole("radio", { name: "By nutrient" })).toHaveAttribute("aria-checked", "true");
  // a tower lifts its nutrient out, and says its numbers in words
  const protein = page.getByRole("button", { name: /^Protein: 14 of 92 grams, 79 g to go\.$/ });
  await protein.click();
  await expect(protein).toHaveAttribute("aria-pressed", "true");
  await protein.click();
  await expect(protein).toHaveAttribute("aria-pressed", "false");
});

test("a finger on the body: tap a slice, pull a hand, spin, and the page does not scroll away", async ({ page }) => {
  await setUp(page);
  await quickAdd(page, "dinner", "Pizzeria", 1300); // 54 slices: both legs and more
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(2200);
  const box = (await page.locator(".stage-canvas").boundingBox())!;
  const at = (x: number, y: number) => [box.x + box.width / 2 + x, box.y + y] as const;

  await page.mouse.click(...at(-18, box.height * 0.74)); // a leg
  await expect(page.getByText("Pizzeria, dinner: 54 slices (1,300 kcal)")).toBeVisible();

  // a real finger: pulling the hand down stretches the arm, it springs back, and the page stays where it is
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, x?: number, y?: number) => cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: x === undefined ? [] : [{ x, y: y! }] });
  const [hx, hy] = at(52, box.height * 0.6); // the hanging right hand
  await touch("touchStart", hx, hy);
  for (let i = 1; i <= 8; i++) await touch("touchMove", hx + i * 5, hy + i * 9);
  await touch("touchEnd");
  expect(await page.evaluate(() => scrollY)).toBe(0);

  // next to the body a finger scrolls as usual
  await touch("touchStart", box.x + 14, box.y + box.height * 0.5);
  for (let i = 1; i <= 10; i++) await touch("touchMove", box.x + 14, box.y + box.height * 0.5 - i * 14);
  await touch("touchEnd");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(40);
});

test("the sun is the time: pulled back the day goes back, let go it comes home", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-02T15:00:00+01:00"));
  await setUp(page);
  await add(page, "breakfast", "lentils", /^Lentils, cooked/); // 174 kcal at 8:00
  await add(page, "lunch", "rye bread", /^Bread, rye/); // 83 kcal at 12:45
  await page.evaluate(() => window.scrollTo(0, 0));
  const hero = page.locator(".day-hero");
  const sun = page.getByRole("slider", { name: "Time of the day" });
  await expect(sun).toHaveAttribute("aria-valuetext", "15:00, the day so far");
  await expect(hero).toContainText("257");

  // with the keyboard
  await sun.focus();
  await page.keyboard.press("Home");
  await expect(hero).toContainText("kcal until 6:00");
  await expect(hero.locator(".day-number .sr-only")).toHaveText("0");
  await page.keyboard.press("PageUp"); // 8:00
  await expect(hero.locator(".day-number .sr-only")).toHaveText("174");
  await page.keyboard.press("End"); // not further than now
  await expect(hero.locator(".day-number .sr-only")).toHaveText("257");
  await page.keyboard.press("PageDown");
  await page.keyboard.press("PageDown");
  await page.keyboard.press("Escape");
  await expect(hero).toContainText("kcal eaten");

  // with a finger: dragged to the left, then let go
  const box = (await sun.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(70, box.y + box.height, { steps: 8 });
  await expect(hero).toContainText("kcal until");
  await page.mouse.up();
  await expect(hero).toContainText("kcal eaten", { timeout: 5000 });
  await expect(hero.locator(".day-number .sr-only")).toHaveText("257");
  await expect(page.locator(".entry-row")).toHaveCount(2); // looking back changes nothing
});

test("add something: with one tap, or carried up to the body", async ({ page }) => {
  await setUp(page);
  const foods = page.locator(".quick-food");
  await expect(foods.nth(2)).toBeVisible();
  const name = (await foods.first().getAttribute("aria-label"))!;
  await foods.first().click();
  await expect(page.locator(".entry-row")).toHaveCount(1);
  await expect(page.locator(".entry-row")).toContainText(name.replace(/^Add /, "").split(",")[0]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".entry-row")).toHaveCount(0);

  // carried: up from its place and dropped on the body
  const carry = async (toY: number) => {
    const from = (await foods.nth(1).boundingBox())!;
    const stage = (await page.locator(".stage-canvas").boundingBox())!;
    await page.mouse.move(from.x + 40, from.y + 40);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 10, { steps: 3 });
    await expect(page.locator(".carry")).toBeVisible();
    await page.mouse.move(stage.x + stage.width / 2, stage.y + toY, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator(".carry")).toHaveCount(0);
  };
  await carry(250);
  await expect(page.locator(".entry-row")).toHaveCount(1);
  // let go under the stage: nothing happens
  await carry((await page.locator(".stage-canvas").boundingBox())!.height + 60);
  await page.waitForTimeout(400);
  await expect(page.locator(".entry-row")).toHaveCount(1);
});

test("the day over its target says so", async ({ page }) => {
  await setUp(page);
  await quickAdd(page, "dinner", "Party", 2650);
  await expect(page.getByRole("img", { name: /250 kcal over/ })).toBeVisible();
  await expect(page.getByText("kcal over", { exact: true })).toBeVisible();
});

test("the week is a carousel: choose a day, open it", async ({ page }) => {
  await setUp(page);
  await add(page, "lunch", "rye bread", /^Bread, rye/);
  await page.getByRole("button", { name: "Week", exact: true }).click();
  const towers = page.getByRole("group", { name: /^Calories per day this week/ });
  await expect(towers.getByRole("button")).toHaveCount(7);
  const today = towers.locator('[aria-pressed="true"]');
  await expect(today).toHaveAttribute("aria-label", /83 kcal$/); // one slice of bread, 32 g
  await expect(page.locator(".day-pick")).toContainText("83");
  await expect(page.locator(".day-pick")).toContainText("today so far");
  // short day names, not single letters: "S" could be Saturday or Sunday
  await expect(page.locator(".week-letters span")).toHaveText(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  await expect(towers.locator(".tower-letter")).toHaveText(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);

  // the stage turns with the arrow keys, and the towers follow
  await page.getByRole("img", { name: /^Seven figures on a carousel/ }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".day-pick")).not.toContainText("today so far");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".day-pick")).toContainText("today so far");

  // a chosen tower opens its day
  await today.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("rulers and the tape: by keyboard and by dragging, always the same as the box", async ({ page }) => {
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
  await expect(page.getByText("41 years, 41 slices")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  // the tape beside the figure: the pointer decides the height
  const tape = page.getByRole("slider", { name: "Height, pull the figure up" });
  await page.waitForTimeout(1500); // the camera has arrived
  const box = (await tape.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.25, { steps: 6 });
  await page.mouse.up();
  const height = Number(await page.getByRole("textbox", { name: "Height", exact: true }).inputValue());
  expect(height).toBeGreaterThan(165);
  expect(height).toBeLessThan(200);
  await tape.focus();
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

test("the welcome: trying the figure is ticked off", async ({ page }) => {
  await page.goto("/");
  const tries = page.getByRole("list", { name: "Try the figure" }).getByRole("listitem");
  await expect(tries).toHaveCount(4);
  await page.waitForTimeout(10_500); // the welcome has played
  const box = (await page.locator(".stage-canvas").boundingBox())!;
  const x = box.x + box.width / 2;
  await page.mouse.click(x, box.y + box.height * 0.5);
  await expect(tries.filter({ hasText: "Tap it" })).toContainText("done");
  await page.waitForTimeout(500);
  await page.mouse.move(x - 60, box.y + box.height * 0.95); // on the plinth
  await page.mouse.down();
  await page.mouse.move(x + 60, box.y + box.height * 0.95, { steps: 6 });
  await page.mouse.up();
  await expect(tries.filter({ hasText: "Spin it" })).toContainText("done");
  await page.waitForTimeout(2500);
  await page.mouse.dblclick(x, box.y + box.height * 0.5);
  await expect(tries.filter({ hasText: "Double tap" })).toContainText("done");
});

test("the Body tab: a moved ruler shows the result at once, and counts only after saving", async ({ page }) => {
  await setUp(page);
  await page.getByRole("button", { name: "Body", exact: true }).click();
  const bmi = page.getByRole("button", { name: /^BMI/ });
  await expect(bmi).toContainText("25.5");
  const ruler = page.getByRole("slider", { name: "Weight ruler" });
  await ruler.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft"); // 76 kg
  await expect(bmi).toContainText("24.8");
  await expect(bmi).toContainText("Healthy range");
  await expect(page.getByText("not saved yet")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(bmi).toContainText("25.5");

  await page.getByRole("slider", { name: "Waist ruler" }).focus();
  await page.keyboard.press("ArrowRight"); // 84 + 0.5
  await expect(page.getByRole("button", { name: /^Waist check/ })).toContainText("0.48");
  await ruler.focus();
  await page.keyboard.press("ArrowLeft");
  await page.getByRole("button", { name: "Save for today" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved for today: 77.5 kg, waist 84.5 cm." })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Body", exact: true }).click();
  await expect(bmi).toContainText("25.3");
  await expect(page.getByRole("button", { name: /^Waist check/ })).toContainText("0.48");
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
  const picture = page.locator(".nut-plate");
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
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(900);
  const clip = { x: 60, y: 110, width: 280, height: 330 };
  const one = await page.screenshot({ clip });
  await page.waitForTimeout(700);
  expect((await page.screenshot({ clip })).equals(one)).toBe(true); // nothing moves
  await openNuts(page);
  await page.getByRole("radio", { name: /^1 handful/ }).click();
  await expect(page.getByRole("img", { name: "30 g of chia seeds" })).toBeVisible();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.locator(".day-pick")).toContainText("152");
  expect(errors).toEqual([]);
  await context.close();
});

test("a browser without 3D shows the flat figure, and everything else works", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => RenderingContext | null;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === "webgl2" ? null : real.call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await setUp(page);
  await expect(page.locator(".stage-flat")).toBeVisible();
  await quickAdd(page, "lunch", "Canteen", 600);
  await expect(page.locator(".stage-flat .fill-other")).toHaveCount(25); // 600 of 2,400 kcal
  await expect(page.locator(".day-hero")).toContainText("600");
  await page.getByRole("button", { name: "Body", exact: true }).click();
  await expect(page.getByRole("button", { name: /^BMI/ })).toContainText("25.5");
  expect(errors).toEqual([]);
});

test("your shape, a bathroom scale for the weight, and a face that says how the day went", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  // the shape follows the answer, and the page says it never follows weight
  await expect(page.getByText(/The figure takes this shape, and it never gets thinner or fatter/)).toBeVisible();
  await page.getByRole("radio", { name: "Female", exact: true }).click();
  await page.getByRole("textbox", { name: "Age", exact: true }).fill("30");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("textbox", { name: "Height", exact: true }).fill("165");
  await page.getByRole("button", { name: "Next" }).click();
  // the weight stands on the scale: "Step on" first, then the number
  const reading = page.locator(".plinth-read");
  await expect(reading).toHaveText("Step on");
  await page.getByRole("textbox", { name: "Weight", exact: true }).fill("60");
  await expect(reading).toHaveText("60.0 kg");

  // a day that is over, low on protein: the face and the words say so, gently
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Calculate" }).click();
  await page.getByRole("button", { name: "Make my plan" }).click();
  await page.getByRole("radio", { name: /Keep my weight/ }).click();
  await page.getByRole("radio", { name: /^Light/ }).click();
  await page.getByRole("button", { name: "Show my plan" }).click();
  await page.getByRole("button", { name: "Start with my food" }).click();
  await putRows(page, "entries", [
    { daysAgo: 1, id: "y1", meal: "lunch", kind: "food", refId: "x", name: "Pasta", amountLabel: "1 plate", nutrients: { kcal: 900, protein: 8, carbs: 180, fat: 6, fiber: 9, sugar: 4, satFat: 1, salt: 1 }, createdAt: 1 },
  ]);
  await page.reload();
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.locator(".mood-line")).toHaveText("A little low on protein that day.");
  await expect(page.getByRole("img", { name: /The figure feels: A little low on protein that day\./ })).toBeVisible();
});
