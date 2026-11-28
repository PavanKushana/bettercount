/**
 * daily-tools.spec.ts - the everyday helpers, in a real browser:
 * drinks, favourites, clear one meal / the day / every day with Undo, weight trend and waist check.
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

/** Logs the first search result to a meal. */
async function add(page: Page, meal: string, query: string, name: RegExp) {
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: `Add to ${meal}` }).click();
  await page.getByPlaceholder(/Search: dal/).fill(query);
  await sheet.getByRole("button", { name }).first().click();
  await sheet.getByRole("button", { name: `Add to ${meal}` }).click();
  await expect(sheet).toHaveCount(0);
}

test("clear a meal, the day and every day, each with Undo", async ({ page }) => {
  await setUp(page);
  const sheet = page.getByRole("dialog");
  const undo = page.getByRole("button", { name: "Undo" });
  const breakfast = page.getByRole("region", { name: "Breakfast" });
  const lunch = page.getByRole("region", { name: "Lunch" });
  const drinks = page.getByRole("region", { name: "Drinks" });

  // Nothing logged: there is nothing to clear
  await expect(page.getByRole("button", { name: "Clear", exact: true })).toHaveCount(0);

  await add(page, "breakfast", "pappu", /Pappu \/ toor dal/);
  await add(page, "lunch", "rotis", /^Roti \/ chapati/);
  await drinks.getByRole("button", { name: "Add 250 ml" }).click();
  await drinks.getByRole("button", { name: "Add 250 ml" }).click();
  await expect(drinks.getByText("500 ml")).toBeVisible();

  // One meal
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("radio", { name: /Only breakfast/ }).click();
  await sheet.getByRole("button", { name: "Clear breakfast" }).click();
  await expect(breakfast.getByText("Pappu / toor dal")).toHaveCount(0);
  await expect(lunch.getByText("Roti / chapati")).toBeVisible();
  await undo.click();
  await expect(breakfast.getByText("Pappu / toor dal")).toBeVisible();

  // Cancel changes nothing
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(lunch.getByText("Roti / chapati")).toBeVisible();

  // The whole day, drinks included, then Undo
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await sheet.getByRole("button", { name: "Clear today" }).click();
  await expect(page.locator(".entry-row")).toHaveCount(0);
  await expect(drinks.getByText("0 ml", { exact: true })).toBeVisible();
  await undo.click();
  await expect(page.locator(".entry-row")).toHaveCount(2);
  await expect(drinks.getByText("500 ml")).toBeVisible();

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

  // Star a dish in the library; it comes first when adding food, and the star can be taken off again
  await page.getByRole("button", { name: "Dishes", exact: true }).click();
  await page.getByRole("button", { name: /^Sambar/ }).click();
  const star = sheet.getByRole("button", { name: /^Favourite: Sambar/ });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Add food" }).click();
  await expect(sheet.getByRole("heading", { name: "Favourites" })).toBeVisible();
  await sheet.getByRole("button", { name: /^Sambar/ }).first().click();
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await sheet.getByRole("button", { name: "Close" }).click();

  // Weight trend: four weeks of weigh-ins put straight into the database
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("gramometer");
        open.onsuccess = () => {
          const tx = open.result.transaction("weights", "readwrite");
          for (let i = 1; i <= 26; i += 2) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            tx.objectStore("weights").put({ date, kg: 78 + (i / 7) * 0.5 + (i % 4 === 1 ? 0.4 : -0.4), updatedAt: 1 });
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByText(/Going down about 0\.\d kg a week/)).toBeVisible();
  const chart = page.getByRole("img", { name: /^Weight from/ });
  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".tooltip")).toContainText("7-day average");
  await page.getByText("Show weights as a table").click();
  await expect(page.getByRole("columnheader", { name: "7-day average" })).toBeVisible();

  // Waist check: 84 cm at 175 cm is 0.48 (healthy), 87.5 cm is exactly half (increased)
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Add my waist" }).click();
  await sheet.getByLabel("Waist", { exact: true }).fill("84");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("img", { name: "Waist-to-height ratio 0.48. Healthy range." })).toBeVisible();
  await page.getByRole("button", { name: "New measurement" }).click();
  await sheet.getByLabel("Waist", { exact: true }).fill("87.5");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("img", { name: "Waist-to-height ratio 0.50. Increased." })).toBeVisible();
});
