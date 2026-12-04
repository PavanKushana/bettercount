/**
 * daily-tools.spec.ts - the everyday helpers, in a real browser:
 * drinks, favourites, clear one meal / the day / every day with Undo, weight trend and waist check.
 */
import { expect, test } from "@playwright/test";
import { add, putRows, setUp } from "./helpers";

test("clear a meal, the day and every day, each with Undo", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  const undo = page.getByRole("button", { name: "Undo" });
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  const lunch = page.getByRole("region", { name: "Lunch" });
  const drinks = page.getByRole("region", { name: "Drinks" });

  // Nothing logged: there is nothing to clear
  await expect(page.getByRole("button", { name: "Clear", exact: true })).toHaveCount(0);

  await add(page, "breakfast", "lentils", /^Lentils, cooked/);
  await add(page, "lunch", "rye bread", /^Bread, rye/);
  await drinks.getByRole("button", { name: "Add 250 ml" }).click();
  await drinks.getByRole("button", { name: "Add 250 ml" }).click();
  await expect(drinks.getByRole("status")).toContainText("500 ml");

  // One meal
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("radio", { name: /Only breakfast/ }).click();
  await sheet.getByRole("button", { name: "Clear breakfast" }).click();
  await expect(breakfast.getByText("Lentils, cooked")).toHaveCount(0);
  await expect(lunch.getByText("Bread, rye")).toBeVisible();
  await undo.click();
  await expect(breakfast.getByText("Lentils, cooked")).toBeVisible();

  // Cancel changes nothing
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(lunch.getByText("Bread, rye")).toBeVisible();

  // The whole day, drinks included, then Undo
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("button", { name: "Clear today" }).click();
  await expect(page.locator(".entry-row")).toHaveCount(0);
  await expect(drinks.getByText("0 ml", { exact: true })).toBeVisible();
  await undo.click();
  await expect(page.locator(".entry-row")).toHaveCount(2);
  await expect(drinks.getByRole("status")).toContainText("500 ml");

  // From an empty yesterday, "Every day" clears today too and keeps the profile
  await page.getByRole("button", { name: "Previous day" }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("button", { name: "Clear every day" }).click();
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.locator(".entry-row")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("favourites, weight trend and waist check", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");

  // Star a food in the list; it comes first when adding food, and the star can be taken off again
  await page.getByRole("button", { name: "Foods", exact: true }).click();
  await page.getByRole("button", { name: /^Hummus/ }).click();
  const star = sheet.getByRole("button", { name: /^Favourite: Hummus/ });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Add food" }).click();
  await expect(sheet.getByRole("heading", { name: "Favourites" })).toBeVisible();
  await sheet.getByRole("button", { name: /^Hummus/ }).first().click();
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await sheet.getByRole("button", { name: "Close" }).click();

  // Weight trend: four weeks of weigh-ins put straight into the database
  const days = Array.from({ length: 13 }, (_, i) => i * 2 + 1);
  await putRows(page, "weights", days.map((daysAgo) => ({ daysAgo, kg: 78 + (daysAgo / 7) * 0.5 + (daysAgo % 4 === 1 ? 0.4 : -0.4) })));
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByText(/Going down about 0\.\d kg a week/)).toBeVisible();
  const chart = page.getByRole("img", { name: /^Weight from/ });
  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".tooltip")).toContainText("7-day average");
  await page.getByText("Show weights as a table").click();
  await expect(page.getByRole("columnheader", { name: "7-day average" })).toBeVisible();

  // Waist check on the Body tab: 84 cm at 175 cm is 0.48 (healthy), 87.5 cm is exactly half (increased)
  await page.getByRole("button", { name: "Body", exact: true }).click();
  await page.getByRole("button", { name: /^Waist check/ }).click();
  await sheet.getByLabel("Waist", { exact: true }).fill("84");
  await sheet.getByRole("button", { name: "Calculate" }).click();
  await expect(sheet.getByRole("img", { name: /^Waist check scale. You: 0.48 .*Healthy range/ })).toBeVisible();
  await sheet.getByRole("button", { name: "Measure again" }).click();
  await sheet.getByLabel("Waist", { exact: true }).fill("87.5");
  await sheet.getByRole("button", { name: "Calculate" }).click();
  await expect(sheet.getByRole("img", { name: /^Waist check scale. You: 0.50 .*Increased/ })).toBeVisible();
});
