/**
 * main-flow.spec.ts - the most important path through the app, in a real browser:
 * welcome steps -> targets -> log a dish -> change it -> delete + undo -> week -> my version of a dish.
 *
 * Every test starts with an empty browser profile, so the database is empty (like a new phone).
 */
import { expect, test } from "@playwright/test";

test("first start, logging food, editing, week and library", async ({ page }) => {
  await page.goto("/");

  // 1. Welcome: Start only works after accepting the note
  await expect(page.getByRole("heading", { name: "Gramometer" })).toBeVisible();
  const start = page.getByRole("button", { name: "Start", exact: true });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox").check();
  await start.click();

  // 2. About you (empty fields show errors first)
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Type your age")).toBeVisible();
  await page.getByLabel("Age", { exact: true }).fill("26");
  await page.getByLabel("Height", { exact: true }).fill("175");
  await page.getByLabel("Weight", { exact: true }).fill("78");
  await page.getByRole("button", { name: "Next" }).click();

  // 3. Goal
  await page.getByRole("radio", { name: "Lose" }).click();
  await page.getByRole("radio", { name: "0.5 kg a week" }).click();
  await page.getByRole("button", { name: "See my targets" }).click();

  // 4. Your daily targets: BMI on the WHO scale, maintenance and the 1,850 kcal target (same as the unit test)
  await expect(page.getByRole("img", { name: /WHO BMI scale. Your BMI is 25.5, overweight/ })).toBeVisible();
  await expect(page.getByText("1.74 kg above it")).toBeVisible();
  await expect(page.locator(".kcal-row.strong")).toContainText("1,850 kcal");
  await page.getByRole("button", { name: "Start logging" }).click();

  // Pop-up sheets are dialogs; buttons inside them are looked up inside the dialog
  const sheet = page.getByRole("dialog");

  // 5. Today: add 1 bowl of pappu to breakfast
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.getByRole("button", { name: "Add to breakfast" }).click();
  await page.getByPlaceholder(/Search: dal/).fill("pappu");
  await sheet.getByRole("button", { name: /Pappu \/ toor dal/ }).first().click();
  await sheet.getByRole("button", { name: "Add to breakfast" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added Pappu" })).toBeVisible();
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  await expect(breakfast.getByText("Pappu / toor dal")).toBeVisible();

  // 6. Add 2 rotis to lunch with the big + button
  await page.getByRole("button", { name: "Add food" }).click();
  await page.getByPlaceholder(/Search: dal/).fill("rotis");
  await sheet.getByRole("button", { name: /^Roti \/ chapati/ }).first().click();
  await sheet.getByRole("button", { name: /More/ }).click();
  await sheet.getByRole("radio", { name: "Lunch" }).click();
  await sheet.getByRole("button", { name: "Add to lunch" }).click();
  const lunch = page.getByRole("region", { name: "Lunch" });
  await expect(lunch.getByText("2 rotis")).toBeVisible();

  // The dial's description now includes the eaten calories
  await expect(page.getByRole("img", { name: /kcal eaten/ })).toBeVisible();

  // 7. Edit: 2 rotis -> 3 rotis
  await lunch.getByRole("button", { name: /Roti \/ chapati/ }).click();
  await sheet.getByRole("button", { name: /More/ }).click();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(lunch.getByText("3 rotis")).toBeVisible();

  // 8. Delete, then Undo brings it back
  await lunch.getByRole("button", { name: /Roti \/ chapati/ }).click();
  await sheet.getByRole("button", { name: /Delete Roti/ }).click();
  await expect(lunch.getByText("3 rotis")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lunch.getByText("3 rotis")).toBeVisible();

  // 9. Week
  await page.getByRole("button", { name: "Week" }).click();
  await expect(page.getByRole("heading", { name: "This week" })).toBeVisible();
  await page.getByText("Show as a table").click();
  await expect(page.getByRole("table")).toBeVisible();

  // 10. Library: make my version of sambar
  await page.getByRole("button", { name: "Dishes", exact: true }).click();
  await page.getByRole("button", { name: /^Sambar/ }).click();
  await sheet.getByRole("button", { name: "Make my version" }).click();
  await sheet.getByRole("button", { name: "Save dish" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved Sambar (my version)" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Sambar \(my version\)/ })).toBeVisible();

  // 11. Me: own targets (more fibre: carbs go down by 2 kcal per g), theme switch
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Change my targets" }).click();
  await sheet.getByLabel("Fibre", { exact: true }).fill("40");
  await expect(sheet.getByText("182 g")).toBeVisible();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("your own · suggested 30 g")).toBeVisible();
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // 12. Supplements: hidden on Today until you add one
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
