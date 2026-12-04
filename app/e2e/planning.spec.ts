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
