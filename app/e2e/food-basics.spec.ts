/**
 * food-basics.spec.ts - the food list, in a real browser:
 * categories, vegetarian / vegan filter, eggs by piece, milk in ml, a new drink without fibre,
 * and changing a built-in food with Reset while old days stay as they are.
 */
import { expect, test, type Page } from "@playwright/test";

/** Goes through the welcome steps quickly. */
async function setUp(page: Page) {
  await page.goto("/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByLabel("Age", { exact: true }).fill("26");
  await page.getByLabel("Height", { exact: true }).fill("175");
  await page.getByLabel("Weight", { exact: true }).fill("78");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "See my targets" }).click();
  await page.getByRole("button", { name: "Start logging" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
}

/** Opens the Foods tab of the library. */
async function openFoods(page: Page) {
  await page.getByRole("button", { name: "Dishes", exact: true }).click();
  await page.getByRole("radio", { name: "Foods", exact: true }).click();
}

/** Opens "add food" for a meal and picks a search result. */
async function pick(page: Page, meal: string, query: string, name: RegExp) {
  await page.getByRole("button", { name: `Add to ${meal}` }).click();
  await page.getByPlaceholder(/Search: dal/).fill(query);
  await page.getByRole("dialog").getByRole("button", { name }).first().click();
}

test("categories and the vegetarian, vegan and no eggs filters", async ({ page }) => {
  await setUp(page);
  await openFoods(page);
  for (const name of ["Fruits", "Vegetables", "Meat and poultry", "Fish and seafood", "Coffee and tea"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await page.screenshot({ path: "test-results/foods-light.png" });

  await page.getByRole("radio", { name: "Vegetarian" }).click();
  await expect(page.getByRole("heading", { name: "Meat and poultry" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Egg, boiled/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Skyr/ })).toHaveCount(0); // not sure = never promised
  await expect(page.getByText(/hidden by the filter/)).toBeVisible();

  await page.getByRole("button", { name: "No eggs" }).click();
  await expect(page.getByRole("button", { name: /^Egg, boiled/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Ghee/ })).toBeVisible();

  await page.getByRole("radio", { name: "Vegan" }).click();
  await expect(page.getByRole("button", { name: /^Ghee/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Tofu/ })).toBeVisible();

  // Dishes follow, and so does "add food", also after a restart
  await page.getByRole("radio", { name: "Home dishes" }).click();
  await expect(page.getByRole("button", { name: /^Chicken curry/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Rajma/ })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Add to lunch" }).click();
  await expect(page.getByRole("dialog").getByRole("radio", { name: "Vegan" })).toHaveAttribute("aria-checked", "true");
  await page.getByPlaceholder(/Search: dal/).fill("chicken");
  await expect(page.getByText("Nothing found.")).toBeVisible();
  await expect(page.getByText(/hidden by the filter/)).toBeVisible();
  await page.getByRole("dialog").getByRole("radio", { name: "All food" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Chicken curry/ })).toBeVisible();
});

test("eggs by piece and milk in ml", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");

  // 3 eggs of size L
  await pick(page, "breakfast", "boiled egg", /^Egg, boiled/);
  await sheet.getByRole("radio", { name: "1 egg, size L (60 g)" }).click();
  await sheet.getByRole("button", { name: "More (1)" }).click();
  await sheet.getByRole("button", { name: "More (1)" }).click();
  await expect(sheet.getByText("= 180 g")).toBeVisible();
  await sheet.getByRole("button", { name: "Add to breakfast" }).click();
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  await expect(breakfast.getByText("3 x egg, size L (60 g)")).toBeVisible();

  // 200 ml of milk: 200 x 1.031 g x 61 kcal per 100 g = 126 kcal
  await pick(page, "lunch", "milk", /^Milk, whole/);
  await expect(sheet.getByText("= 250 ml")).toBeVisible();
  await sheet.getByRole("radio", { name: "Millilitres" }).click();
  await sheet.getByLabel("Amount", { exact: true }).fill("200");
  await sheet.screenshot({ path: "test-results/milk-ml.png" });
  await sheet.getByRole("button", { name: "Add to lunch" }).click();
  const lunch = page.getByRole("region", { name: "Lunch" });
  await expect(lunch.getByText("200 ml")).toBeVisible();
  await expect(lunch.locator(".entry-row")).toContainText("126 kcal");

  // Opening it again shows 200 ml, and grams is the converted amount
  await lunch.locator(".entry-row").click();
  await expect(sheet.getByLabel("Amount", { exact: true })).toHaveValue("200");
  await sheet.getByRole("radio", { name: "Grams" }).click();
  await expect(sheet.getByLabel("Amount", { exact: true })).toHaveValue("206");
});

test("a new drink per 100 ml, without fibre", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add to breakfast" }).click();
  await sheet.getByRole("button", { name: "Create a food" }).click();
  await sheet.getByLabel("Name", { exact: true }).fill("Test cola");
  await sheet.getByLabel("Category").selectOption("Cool drinks and juices");
  await sheet.getByLabel("Diet").selectOption("Vegan");
  await sheet.getByRole("radio", { name: "Per 100 ml" }).click();

  // Nothing typed yet: the seven label values are asked for, fibre is not
  await sheet.getByRole("button", { name: "Save food" }).click();
  await expect(sheet.getByRole("alert")).toContainText("Salt is missing");
  await expect(sheet.getByRole("alert")).not.toContainText("Fibre");
  const label = { Energy: "42", Fat: "0", "of which saturates": "0", Carbohydrate: "10,6", "of which sugars": "10,6", Protein: "0", Salt: "0" };
  for (const [name, value] of Object.entries(label)) await sheet.getByLabel(name, { exact: true }).fill(value);
  await sheet.screenshot({ path: "test-results/food-form.png" });
  await sheet.getByRole("button", { name: "Save food" }).click();

  // Straight to the amount, in ml
  await sheet.getByLabel("Amount", { exact: true }).fill("330");
  await expect(sheet.getByText("not known")).toBeVisible();
  await sheet.getByRole("button", { name: "Add to breakfast" }).click();
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  await expect(breakfast.locator(".entry-row")).toContainText("139 kcal");
  await expect(breakfast.getByText("330 ml")).toBeVisible();
  await expect(page.getByText(/Fibre is "at least": 1 item has/)).toBeVisible();
});

test("change a built-in food, old days stay, Reset brings the original back", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  await pick(page, "breakfast", "milk", /^Milk, whole/);
  await sheet.getByRole("button", { name: "Add to breakfast" }).click();
  const row = page.getByRole("region", { name: "Breakfast" }).locator(".entry-row");
  await expect(row).toContainText("157 kcal"); // 257.8 g x 61

  // The carton says 99 kcal per 100 ml
  await openFoods(page);
  await page.getByRole("button", { name: /^Milk, whole/ }).click();
  await sheet.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(sheet.getByRole("radio", { name: "Per 100 ml" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByLabel("Energy", { exact: true }).fill("99");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  const milk = page.getByRole("button", { name: /^Milk, whole/ });
  await expect(milk).toContainText("Edited");
  await expect(milk).toContainText("99 kcal");

  // The day that was already logged keeps its numbers, also when it is moved to another meal
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(row).toContainText("157 kcal");
  await row.click();
  await sheet.getByRole("radio", { name: "Dinner" }).click();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("region", { name: "Dinner" }).locator(".entry-row")).toContainText("157 kcal");

  // Reset, Undo, Reset
  await openFoods(page);
  await milk.click();
  await expect(sheet.getByText("You changed this food.")).toBeVisible();
  await sheet.screenshot({ path: "test-results/food-edited.png" });
  await sheet.getByRole("button", { name: "Reset" }).click();
  await expect(sheet.getByRole("button", { name: "Reset" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(milk).toContainText("63 kcal");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(milk).toContainText("99 kcal");
});
