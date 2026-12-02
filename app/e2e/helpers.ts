/**
 * helpers.ts - steps that every browser test needs: the four questions of the first start, adding a food,
 * and putting rows straight into the database (for weeks of data nobody wants to click together).
 */
import { expect, type Page } from "@playwright/test";

/** Welcome and the four questions, up to "What would you like to know?". */
export async function answerQuestions(page: Page, { sex = "Male", age = "26", height = "175", weight = "78" } = {}) {
  await page.goto("/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("radio", { name: sex, exact: true }).click();
  await page.getByRole("textbox", { name: "Age", exact: true }).fill(age);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("textbox", { name: "Height", exact: true }).fill(height);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("textbox", { name: "Weight", exact: true }).fill(weight);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "What would you like to know?" })).toBeVisible();
}

/** The whole first start with a plan, to Today. 78 kg, 175 cm, 26, male, light: lose = 1,850 kcal, keep = 2,400 kcal. */
export async function setUp(page: Page, goal: "Lose weight" | "Keep my weight" = "Keep my weight") {
  await answerQuestions(page);
  await page.getByRole("button", { name: "Calculate" }).click();
  await page.getByRole("button", { name: "Make my plan" }).click();
  await page.getByRole("radio", { name: new RegExp(goal) }).click();
  await page.getByRole("radio", { name: /^Light/ }).click();
  await page.getByRole("button", { name: "Show my plan" }).click();
  await page.getByRole("button", { name: "Start with my food" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
}

/** Opens "add food" for a meal and picks a search result (stops at the amount). */
export async function pick(page: Page, meal: string, query: string, name: RegExp) {
  await page.getByRole("button", { name: `Add to ${meal}` }).click();
  await page.getByPlaceholder(/Search: apple/).fill(query);
  await page.getByRole("dialog").getByRole("button", { name }).first().click();
}

/** Adds one normal portion of a food to a meal. */
export async function add(page: Page, meal: string, query: string, name: RegExp) {
  const sheet = page.getByRole("dialog");
  await pick(page, meal, query, name);
  await sheet.getByRole("button", { name: `Add to ${meal}` }).click();
  await expect(sheet).toHaveCount(0);
}

/** Puts rows into a table. `daysAgo` in a row becomes its date. */
export async function putRows(page: Page, table: string, rows: ({ daysAgo: number } & Record<string, unknown>)[]) {
  await page.evaluate(
    ({ table, rows }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("gramometer");
        open.onsuccess = () => {
          const tx = open.result.transaction(table, "readwrite");
          for (const { daysAgo, ...row } of rows) {
            const d = new Date();
            d.setDate(d.getDate() - daysAgo);
            const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            tx.objectStore(table).put({ ...row, date, updatedAt: 1 });
          }
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { table, rows },
  );
}
