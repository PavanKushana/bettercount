/**
 * drinks.spec.ts - the water card: a cup, a glass or a bottle per tap, and drinks logged as food count too.
 */
import { expect, test } from "@playwright/test";
import { add, setUp } from "./helpers";

test("drinks: choose the size of a tap, and juice logged as food fills the glasses too (beer does not)", async ({ page }) => {
  await setUp(page);
  const card = page.getByRole("region", { name: "Drinks" });
  const reading = card.getByRole("status");

  // a bottle at a time, and the phone remembers the size
  await card.getByRole("radio", { name: "Bottle 500 ml" }).click();
  await card.getByRole("button", { name: "Add 500 ml" }).click();
  await expect(reading).toContainText("500 ml");
  await page.reload();
  await expect(card.getByRole("radio", { name: "Bottle 500 ml" })).toHaveAttribute("aria-checked", "true");

  // a glass of orange juice counts, a beer does not
  await add(page, "lunch", "orange juice", /^Orange juice/);
  await expect(reading).toContainText("750 ml");
  await expect(card.getByText("Of that, 250 ml from drinks you logged with your food.")).toBeVisible();
  await add(page, "dinner", "beer", /^Beer/);
  await expect(reading).toContainText("750 ml");

  // the minus only takes back taps; the juice stays until it is removed from the meal
  await card.getByRole("button", { name: "Take away 500 ml" }).click();
  await expect(reading).toContainText("250 ml");
  await expect(card.getByRole("button", { name: "Take away 500 ml" })).toBeDisabled();
});
