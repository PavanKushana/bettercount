/**
 * planning.spec.ts - food planned ahead of time: copied to other days, shown as planned, ticked "Ate it" on the day.
 */
import { expect, test } from "@playwright/test";
import { add, putRows, setUp } from "./helpers";

const n = { kcal: 300, protein: 20, carbs: 30, fat: 10, fiber: 5, sugar: 2, satFat: 3, salt: 1 };

test("plan ahead: copy today to tomorrow, plan more there, and nothing counts until it is ticked", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await add(page, "lunch", "rye bread", /^Bread, rye/);

  // copy today's food to tomorrow as planned food
  await page.getByRole("button", { name: "Plan ahead" }).click();
  await sheet.getByRole("button", { name: "Tomorrow", exact: true }).click();
  await sheet.getByRole("button", { name: "Plan on 1 day" }).click();
  await expect(page.getByText("Planned 1 item on 1 day")).toBeVisible();

  // tomorrow: everything is planned, nothing can be ticked yet
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByRole("heading", { name: "Tomorrow" })).toBeVisible();
  const lunch = page.getByRole("region", { name: "Lunch" });
  await expect(lunch.getByRole("button", { name: /Bread, rye, .*, planned/ })).toBeVisible();
  await expect(lunch.getByRole("button", { name: /^Ate it/ })).toHaveCount(0);
  await expect(page.getByText(/Planned for this day: 1 item, 83 kcal/)).toBeVisible();
  await expect(page.locator(".day-word")).toHaveText("kcal planned");

  // food added on a day still to come is planned too
  await page.getByRole("button", { name: "Add to dinner" }).click();
  await page.getByPlaceholder(/Search: apple/).fill("banana");
  await sheet.getByRole("button", { name: /^Banana/ }).first().click();
  await sheet.getByRole("button", { name: "Plan for dinner" }).click();
  await expect(page.getByRole("region", { name: "Dinner" }).getByRole("button", { name: /Banana, .*, planned/ })).toBeVisible();

  // today is unchanged
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.locator(".day-hero")).toContainText("83");
  await expect(page.locator(".planned-note")).toHaveCount(0);
});

test("planned food today: tick it, Undo, skip it, or tick all at once", async ({ page }) => {
  await setUp(page);
  const row = (id: string, name: string, meal: string) => ({ daysAgo: 0, id, meal, kind: "food", refId: "x", name, amountLabel: "1 plate", nutrients: n, planned: true, createdAt: 1 });
  await putRows(page, "entries", [row("p1", "Planned pasta", "lunch"), row("p2", "Planned soup", "dinner"), row("p3", "Planned salad", "dinner")]);
  await page.reload();
  await expect(page.getByText(/Planned and not ticked yet: 3 items, 900 kcal/)).toBeVisible();
  await expect(page.locator(".day-left")).toContainText("+ 900 kcal planned");

  // one tick: it counts; Undo plans it again
  await page.getByRole("button", { name: "Ate it: Planned pasta" }).click();
  await expect(page.getByRole("region", { name: "Lunch" }).locator(".meal-kcal").first()).toHaveText("300 kcal");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Ate it: Planned pasta" })).toBeVisible();

  // skip one, then all the others in one go
  await page.getByRole("button", { name: "Skip: Planned soup" }).click();
  await expect(page.getByRole("button", { name: "Ate it: Planned soup" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ate all (2)" }).click();
  await expect(page.locator(".planned-note")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Dinner" }).locator(".meal-kcal")).toHaveText("300 kcal");
});

/** "Thu 3 Dec" for a day `days` from today, like the app writes it. */
function dayName(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

test("the calendar: a ring for every day, a month back in two taps, and planning only four weeks ahead", async ({ page }) => {
  await setUp(page);
  const meal = (daysAgo: number, id: string, name: string, planned = false) => ({ daysAgo, id, meal: "lunch", kind: "food", refId: "x", name, amountLabel: "1 plate", nutrients: n, createdAt: 1, ...(planned && { planned }) });
  await putRows(page, "entries", [meal(35, "old", "Old lunch"), meal(-3, "ahead", "Planned lunch", true)]);
  await page.reload();
  const sheet = page.getByRole("dialog");

  // the planned day says so
  await page.getByRole("button", { name: /^Calendar, / }).click();
  const planned = sheet.getByRole("button", { name: new RegExp(`^${dayName(3)}, .*300 kcal planned`) });
  if (!(await planned.isVisible())) await sheet.getByRole("button", { name: "Next month" }).click();
  await expect(planned).toBeVisible();

  // a day five weeks ago: back one or two months, and one tap opens it
  const old = sheet.getByRole("button", { name: new RegExp(`^${dayName(-35)}, 300 kcal, 13% of the target`) });
  for (let i = 0; i < 3 && !(await old.isVisible()); i++) await sheet.getByRole("button", { name: "Previous month" }).click();
  await old.click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Lunch" }).getByText("Old lunch")).toBeVisible();

  // not further than four weeks ahead
  await page.getByRole("button", { name: /^Calendar, / }).click();
  await sheet.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.getByRole("button", { name: /^Calendar, / }).click();
  for (let i = 0; i < 3 && (await sheet.getByRole("button", { name: "Next month" }).isEnabled()); i++) await sheet.getByRole("button", { name: "Next month" }).click();
  await expect(sheet.getByRole("button", { name: "Next month" })).toBeDisabled();
  const tooFar = sheet.getByRole("button", { name: new RegExp(`^${dayName(29)}`) });
  if (await tooFar.count()) await expect(tooFar).toBeDisabled();
  await expect(sheet.getByRole("button", { name: new RegExp(`^${dayName(28)}`) })).toBeEnabled();
});

test("plan my day: the wishes first, then a whole day that fits, added as planned food", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  const ideas = page.getByRole("region", { name: "What can I eat?" });
  await ideas.getByRole("button", { name: "Plan my day" }).click();

  // the wishes come first: two meals, vegan
  await sheet.getByRole("radio", { name: "2", exact: true }).click();
  await sheet.getByRole("radio", { name: "Vegan" }).click();
  await sheet.getByRole("button", { name: "Make my plan" }).click();
  await expect(sheet.getByRole("heading", { name: "Your day" })).toBeVisible();
  await expect(sheet.getByRole("region", { name: "Lunch" })).toBeVisible();
  await expect(sheet.getByRole("region", { name: "Dinner" })).toBeVisible();
  await expect(sheet.getByRole("region", { name: "Breakfast" })).toHaveCount(0);
  await expect(sheet.getByRole("list", { name: "How close the plan is" }).getByRole("listitem")).toHaveCount(5);
  await expect(sheet.getByText(/Chicken|Egg|Tuna|Salmon|Milk/)).toHaveCount(0);

  // another plan, then into the day as planned food
  const first = await sheet.locator(".day-plan").textContent();
  await sheet.getByRole("button", { name: "New suggestion" }).click();
  await expect(sheet.locator(".day-plan")).not.toHaveText(first!);
  await sheet.getByRole("button", { name: "Add to my day" }).click();
  await expect(page.getByText(/^Planned \d+ items\. Tick them when you eat them\./)).toBeVisible();
  await expect(page.locator(".planned-note")).toContainText("Planned and not ticked yet");

  // the wishes are kept: next time it goes straight to the plan, and a full day has nothing left to plan
  await ideas.getByRole("button", { name: "Plan my day" }).click();
  await expect(sheet.getByRole("heading", { name: "The rest of the day" })).toBeVisible();
  await expect(sheet.getByText(/nearly full already/).or(sheet.getByRole("region", { name: "Snack" }))).toBeVisible();
});

test("plan my day: real meals, a morning drink, a warm lunch with a cold dinner, and whole groups as foods I like", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await page.getByRole("region", { name: "What can I eat?" }).getByRole("button", { name: "Plan my day" }).click();

  // the wishes: porridge only, coffee with milk (the default), the warm meal at lunch
  for (const name of ["Bread breakfast", "Overnight oats", "Yogurt bowl", "Eggs"]) await sheet.getByRole("group", { name: "Breakfast" }).getByRole("button", { name }).click();
  await expect(sheet.getByRole("group", { name: "Breakfast" }).getByRole("button", { name: "Porridge" })).toBeDisabled(); // one stays on
  await sheet.getByRole("radio", { name: "At lunch" }).click();
  // foods I like: whole groups and single foods
  const groups = sheet.getByRole("group", { name: "Groups I like" });
  await groups.getByRole("button", { name: "Fruits" }).click();
  await groups.getByRole("button", { name: "Vegetables" }).click();
  for (const [query, name] of [["oats", "Oats, rolled, dry"], ["milk low", "Milk, low fat (1%)"], ["chicken roasted", "Chicken breast, roasted"], ["rice white cooked", "Rice, white, cooked"], ["bread whole", "Bread, whole wheat"], ["gouda", "Gouda"]]) {
    await sheet.getByPlaceholder(/Find a food/).fill(query);
    await sheet.getByRole("button", { name, exact: true }).click();
  }
  await sheet.getByRole("button", { name: "Make my plan" }).click();

  const breakfast = sheet.getByRole("region", { name: "Breakfast" });
  await expect(breakfast.locator(".meal-type")).toHaveText("Porridge");
  await expect(breakfast.getByText("Coffee, black")).toBeVisible();
  await expect(breakfast.getByText(/morning drink/).first()).toBeVisible();
  await expect(sheet.getByRole("region", { name: "Lunch" }).locator(".meal-type")).toHaveText(/Warm plate|Dal with rice or roti/);
  await expect(sheet.getByRole("region", { name: "Dinner" }).locator(".meal-type")).toHaveText(/Bread dinner|Salad bowl/);
  // only the liked foods (and the coffee): no tuna, tofu or lentils
  await expect(sheet.locator(".day-plan").getByText(/Tuna|Tofu|Lentils|Salmon/)).toHaveCount(0);

  // the wishes are kept for next time
  await sheet.getByRole("button", { name: "Change my choices" }).click();
  await expect(sheet.getByRole("radio", { name: "At lunch" })).toHaveAttribute("aria-checked", "true");
  await expect(groups.getByRole("button", { name: "Fruits" })).toHaveAttribute("aria-pressed", "true");
});
