/**
 * main-flow.spec.ts - the most important path through the app, in a real browser:
 * first start -> log foods -> change -> delete + undo -> week -> your own dish -> own targets -> supplements.
 *
 * Every test starts with an empty browser profile, so the database is empty (like a new phone).
 */
import { expect, test } from "@playwright/test";
import { setUp } from "./helpers";

test("first start, logging food, editing, week and library", async ({ page }) => {
  await page.goto("/");

  await setUp(page, "Lose weight"); // the first start itself is tested in body-report.spec.ts

  // Pop-up sheets are dialogs; buttons inside them are looked up inside the dialog
  const sheet = page.getByRole("dialog");

  // 1. Today: add 1 bowl of lentils to breakfast
  await page.getByRole("button", { name: "Add to breakfast" }).click();
  await page.getByPlaceholder(/Search: apple/).fill("lentils");
  await sheet.getByRole("button", { name: /^Lentils, cooked/ }).first().click();
  await sheet.getByRole("button", { name: "Add to breakfast" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added Lentils" })).toBeVisible();
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  await expect(breakfast.getByText("Lentils, cooked")).toBeVisible();

  // 2. Add 2 slices of bread to lunch with the big + button
  await page.getByRole("button", { name: "Add food" }).click();
  await page.getByPlaceholder(/Search: apple/).fill("rye bread");
  await sheet.getByRole("button", { name: /^Bread, rye/ }).first().click();
  await sheet.getByRole("button", { name: /^More/ }).click();
  await sheet.getByRole("radio", { name: "Lunch" }).click();
  await sheet.getByRole("button", { name: "Add to lunch" }).click();
  const lunch = page.getByRole("region", { name: "Lunch" });
  await expect(lunch.getByText("2 x slice, regular (32 g)")).toBeVisible();

  // The figure's description now includes the eaten calories
  await expect(page.getByRole("img", { name: /kcal eaten/ })).toBeVisible();

  // 3. Edit: 2 slices -> 3 slices
  await lunch.getByRole("button", { name: /^Bread, rye/ }).click();
  await sheet.getByRole("button", { name: /More/ }).click();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(lunch.getByText("3 x slice, regular (32 g)")).toBeVisible();

  // 4. Delete, then Undo brings it back
  await lunch.getByRole("button", { name: /^Bread, rye/ }).click();
  await sheet.getByRole("button", { name: /Delete Bread/ }).click();
  await expect(lunch.getByText("3 x slice, regular (32 g)")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lunch.getByText("3 x slice, regular (32 g)")).toBeVisible();

  // 5. Week
  await page.getByRole("button", { name: "Week" }).click();
  await expect(page.getByRole("heading", { name: "This week" })).toBeVisible();
  await page.getByText("Show as a table").click();
  await expect(page.getByRole("table")).toBeVisible();

  // 6. Foods: your own dish (no home dishes are built in)
  await page.getByRole("button", { name: "Foods", exact: true }).click();
  await expect(page.getByText("Home dishes")).toHaveCount(0);
  await page.getByRole("radio", { name: "Mine" }).click();
  await page.getByRole("button", { name: "New dish" }).click();
  await sheet.getByLabel("Name").fill("My lentil pot");
  await sheet.getByPlaceholder(/Search/).fill("lentils, cooked");
  await sheet.getByRole("button", { name: /^Lentils, cooked/ }).click();
  await sheet.getByRole("button", { name: "Save dish" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved My lentil pot" })).toBeVisible();
  await expect(page.getByRole("button", { name: /My lentil pot/ })).toBeVisible();

  // 7. Me: own targets (more fibre: carbs go down by 2 kcal per g), theme switch
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Change my targets" }).click();
  await sheet.getByLabel("Fibre", { exact: true }).fill("40");
  await expect(sheet.getByText("182 g")).toBeVisible();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("your own · suggested 30 g")).toBeVisible();
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // 8. Supplements: hidden on Today until you add one
  await page.getByRole("button", { name: "Today", exact: true }).click();
  const micros = page.getByRole("region", { name: "Vitamins and minerals" });
  await expect(micros).toBeVisible();
  await expect(micros.getByRole("group", { name: "Supplements taken" })).toHaveCount(0);

  // Add a vitamin D tablet typed in IU (1000 IU = 25 µg)
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await sheet.getByLabel("Name").fill("Vitamin D3 1000 IU");
  await sheet.getByRole("radio", { name: "IU" }).click();
  await sheet.getByLabel("Vitamin D", { exact: true }).fill("1000");
  await expect(sheet.getByText("1000 IU = 25 µg")).toBeVisible();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/25 µg vitamin D per dose/)).toBeVisible();

  // Tap it on Today: vitamin D now counts 25 µg from supplements
  await page.getByRole("button", { name: "Today", exact: true }).click();
  const chip = micros.getByRole("button", { name: /Vitamin D3 1000 IU/ });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(micros.getByText("25 µg of it from supplements")).toBeVisible();
  await micros.screenshot({ path: "test-results/micros-dark.png" });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await micros.screenshot({ path: "test-results/micros-light.png" });

  // Tapping again takes it back off the day
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(micros.getByText("25 µg of it from supplements")).toHaveCount(0);
});
