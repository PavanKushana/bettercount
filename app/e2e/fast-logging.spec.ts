/**
 * fast-logging.spec.ts - food ideas, one-tap portions, quick add and saved meals, in a real browser.
 */
import { expect, test } from "@playwright/test";
import { add, setUp } from "./helpers";

test("food ideas fit what is missing, and follow what people do not eat", async ({ page }) => {
  await setUp(page);
  const card = page.getByRole("region", { name: "What can I eat?" });
  const sheet = page.getByRole("dialog");
  await expect(card.getByText("92 g protein and 34 g fibre to go, 2,400 kcal left.")).toBeVisible();

  // another idea, then one tap adds both foods, and one Undo takes both away
  const pair = card.locator(".idea-pair");
  const first = await pair.getAttribute("aria-label");
  await card.getByRole("button", { name: "Another idea" }).click();
  await expect(pair).not.toHaveAttribute("aria-label", first!);
  await pair.click();
  await expect(page.locator(".entry-row")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".entry-row")).toHaveCount(0);

  // the whole list: not for me, groups, and the vegan filter
  await card.getByRole("button", { name: "More ideas" }).click();
  const names = sheet.locator(".idea-list .title");
  await expect(names.first()).toBeVisible();
  const top = (await names.first().textContent())!;
  await sheet.getByRole("button", { name: `Not for me: ${top}`, exact: true }).click();
  await expect(names.filter({ hasText: new RegExp(`^${top.replace(/[()]/g, ".")}$`) })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Beans and lentils" }).click();
  await expect(names.filter({ hasText: "Lentils, cooked" })).toHaveCount(0);
  await sheet.getByRole("radio", { name: "Vegan" }).click();
  await expect(names.filter({ hasText: /Chicken|Egg|Magerquark|Tuna/ })).toHaveCount(0);
  await sheet.getByRole("button", { name: /Show the 1 hidden food again/ }).click();
  await sheet.getByRole("button", { name: "Close" }).click();

  // the wishes are kept
  await page.reload();
  await card.getByRole("button", { name: "More ideas" }).click();
  await expect(sheet.getByRole("button", { name: "Beans and lentils" })).toHaveAttribute("aria-pressed", "true");
});

test("one tap adds a normal portion; measures first, exact amount when wanted; raw food says so", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add to lunch" }).click();
  await expect(sheet.getByText("Home dishes")).toHaveCount(0);
  await page.getByPlaceholder(/Search: apple/).fill("rice white cooked");
  await sheet.getByRole("button", { name: "Add one portion of Rice, white, cooked" }).click();
  const lunch = page.getByRole("region", { name: "Lunch" });
  await expect(lunch.getByText("1 bowl (150 g)")).toBeVisible();
  await expect(lunch.locator(".entry-row")).toContainText("195 kcal");

  // change it to 1.5 bowls, and then to 200 g
  await lunch.locator(".entry-row").click();
  await expect(sheet.getByText(/about number/)).toBeVisible();
  await sheet.getByRole("button", { name: "More (0.5)" }).click();
  await expect(sheet.getByText("= 225 g")).toBeVisible();
  await sheet.getByRole("button", { name: "Exact amount (grams or ml)" }).click();
  await expect(sheet.getByLabel("Amount", { exact: true })).toHaveValue("225");
  await sheet.getByLabel("Amount", { exact: true }).fill("200");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(lunch.getByText("200 g")).toBeVisible();
  await expect(lunch.locator(".entry-row")).toContainText("260 kcal");

  // raw meat says what the number is for
  await page.getByRole("button", { name: "Add to dinner" }).click();
  await page.getByPlaceholder(/Search: apple/).fill("chicken breast raw");
  await sheet.getByRole("button", { name: /^Chicken breast, raw/ }).click();
  await expect(sheet.getByText(/take the amount before cooking/)).toBeVisible();
});

test("quick add is a guess and says so", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add to dinner" }).click();
  await sheet.getByRole("button", { name: "Quick add" }).click();
  await expect(sheet.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await sheet.getByLabel("What was it? (optional)").fill("Pizzeria");
  await sheet.getByLabel("Calories, about").fill("700");
  await sheet.getByRole("button", { name: "Add 700 kcal" }).click();
  const dinner = page.getByRole("region", { name: "Dinner" });
  await expect(dinner.getByText("a guess")).toBeVisible();
  await expect(page.getByText(/1 quick entry has only calories/)).toBeVisible();
  await expect(dinner.getByRole("button", { name: "Save as my meal" })).toHaveCount(0); // a guess is not a recipe

  await dinner.locator(".entry-row").click();
  await sheet.getByLabel("Calories, about").fill("850");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(dinner.locator(".entry-row")).toContainText("850 kcal");
  await dinner.locator(".entry-row").click();
  await sheet.getByRole("button", { name: /Delete Pizzeria/ }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(dinner.locator(".entry-row")).toContainText("850 kcal");
});

test("a search that finds nothing offers to add it as my food, and then it is under Mine", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add to lunch" }).click();
  await page.getByPlaceholder(/Search: apple/).fill("Grandma's plum cake");
  await sheet.getByRole("button", { name: `Add "Grandma's plum cake" as my food` }).click();
  await expect(sheet.getByLabel("Name", { exact: true })).toHaveValue("Grandma's plum cake");
  const label = { Energy: "300", Fat: "12", "of which saturates": "5", Carbohydrate: "42", "of which sugars": "25", Protein: "5", Salt: "0,2" };
  for (const [name, value] of Object.entries(label)) await sheet.getByLabel(name, { exact: true }).fill(value);
  await sheet.getByRole("button", { name: "Save food" }).click();
  await sheet.getByRole("button", { name: "Add to lunch" }).click();
  await expect(page.getByRole("region", { name: "Lunch" }).locator(".entry-row")).toContainText("Grandma's plum cake");

  // on the Foods tab it is under Mine, and a search that finds nothing offers the same way out
  await page.getByRole("button", { name: "Foods", exact: true }).click();
  await page.getByRole("radio", { name: "Mine" }).click();
  await expect(page.locator(".screen.foods .title", { hasText: "Grandma's plum cake" })).toBeVisible();
  await page.getByRole("radio", { name: "All foods" }).click();
  await page.getByPlaceholder("Search", { exact: true }).fill("lemon drizzle tart");
  await page.getByRole("button", { name: 'Add "lemon drizzle tart" as my food' }).click();
  await expect(sheet.getByLabel("Name", { exact: true })).toHaveValue("lemon drizzle tart");
});

test("my meals: save a combination, log it with one tap, delete it", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await add(page, "breakfast", "oats", /^Oats, rolled/);
  await add(page, "breakfast", "milk", /^Milk, whole/);
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  await breakfast.getByRole("button", { name: "Save as my meal" }).click();
  await sheet.getByLabel("Name").fill("Porridge");
  await sheet.getByRole("button", { name: "Save" }).click();

  // the next day, one tap logs both foods
  await page.getByRole("button", { name: "Previous day" }).click();
  await page.getByRole("button", { name: "Add to snacks" }).click();
  await sheet.getByRole("button", { name: "Add my meal Porridge" }).click();
  const snacks = page.getByRole("region", { name: "Snacks" });
  await expect(snacks.locator(".entry-row")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(snacks.locator(".entry-row")).toHaveCount(0);

  await page.getByRole("button", { name: "Add to snacks" }).click();
  await sheet.getByRole("button", { name: "Delete my meal Porridge" }).click();
  await expect(sheet.getByText("Porridge")).toHaveCount(0);
});
