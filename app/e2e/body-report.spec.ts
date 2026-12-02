/**
 * body-report.spec.ts - the first start and the body report, in a real browser:
 * the questions, picking what to calculate, results with scale, advice and sources, "just look", the plan,
 * the safety rules, and the Body tab afterwards.
 */
import { expect, test } from "@playwright/test";
import { answerQuestions, putRows, setUp } from "./helpers";

test("the questions check themselves, and back keeps what was typed", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("radio", { name: "Female", exact: true }).click();

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Type your age")).toBeVisible();
  await page.getByRole("textbox", { name: "Age", exact: true }).fill("16");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText(/made for adults/)).toBeVisible(); // nobody under 18 gets past this question
  await page.getByRole("textbox", { name: "Age", exact: true }).fill("30");

  // the birth year is the same answer, typed another way
  await page.getByRole("radio", { name: "Birth year" }).click();
  await expect(page.getByRole("textbox", { name: "Birth year" })).toHaveValue(String(new Date().getFullYear() - 30));
  await page.getByRole("button", { name: "Next" }).click();

  // feet and pounds
  await page.getByRole("radio", { name: "feet + inches" }).click();
  await page.getByRole("textbox", { name: "Height" }).fill("5");
  await page.getByRole("textbox", { name: "and" }).fill("5");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Type your weight")).toBeVisible();
  await page.getByRole("textbox", { name: "Weight" }).fill("900");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText(/Weight should be between/)).toBeVisible();
  await page.getByRole("radio", { name: "pounds" }).click();
  await page.getByRole("textbox", { name: "Weight" }).fill("132");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("textbox", { name: "Height" })).toHaveValue("5");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.getByText(/For your height \(5 ft 5 in\)/)).toBeVisible();
  await expect(page.locator(".result-headline")).toHaveText("Healthy range");
  await expect(page.getByText(/no reason to lose or gain/)).toBeVisible();
});

test("pick several, follow the guide, and make a plan", async ({ page }) => {
  await answerQuestions(page);
  await page.getByRole("checkbox", { name: "Waist check" }).click();
  await page.getByRole("checkbox", { name: "Body fat" }).click();
  await page.getByRole("button", { name: "Calculate (3)" }).click();

  // BMI: number, words, scale, advice, the sum, and a link to the source
  await expect(page.locator(".result-number")).toContainText("25.5");
  await expect(page.locator(".result-headline")).toHaveText("Overweight");
  await expect(page.getByRole("img", { name: /^BMI scale. You: 25.5/ })).toBeVisible();
  await expect(page.getByText("You are 1.7 kg above it.")).toBeVisible();
  await page.getByText("How it is calculated, and the sources").click();
  await expect(page.getByText("78.0 / (1.75 x 1.75) = 25.47")).toBeVisible();
  await expect(page.getByRole("link", { name: "WHO, Obesity and overweight" })).toHaveAttribute("href", /^https:\/\/www\.who\.int\//);

  // waist: asks only for the waist
  await page.getByRole("button", { name: "Next: Waist check" }).click();
  await expect(page.getByRole("button", { name: "Calculate" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Waist" }).fill("300");
  await expect(page.getByText("Between 40 and 200 cm")).toBeVisible();
  await page.getByRole("textbox", { name: "Waist" }).fill("90");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.getByRole("img", { name: /^Waist check scale. You: 0.51/ })).toBeVisible();
  await expect(page.getByText(/Aim for a waist under 87.5 cm/)).toBeVisible();

  // body fat: men need no hip, and the app does not judge the number
  await page.getByRole("button", { name: "Next: Body fat" }).click();
  await expect(page.getByRole("textbox", { name: /Hips/ })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Waist, at the navel" }).fill("86");
  await page.getByRole("textbox", { name: /Neck/ }).fill("38");
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator(".result-headline")).toHaveText("Most likely 14 to 21%");
  await expect(page.getByText(/no official WHO scale/)).toBeVisible();

  // the guide offers the next one, or the plan
  await page.getByRole("button", { name: "First: Calories at rest" }).click();
  await expect(page.locator(".result-number")).toContainText("1,749");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator(".result-headline")).toHaveText("Most likely 14 to 21%");
  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(page.getByRole("radio", { name: /Lose weight/ })).toContainText("fits your result");
  await page.getByRole("radio", { name: /Lose weight/ }).click();
  await expect(page.getByRole("button", { name: "Show my plan" })).toBeDisabled(); // activity is asked, not assumed
  await page.getByRole("radio", { name: /^Light/ }).click();
  await page.getByRole("button", { name: "Show my plan" }).click();
  await expect(page.locator(".plan-hero")).toContainText("1,850");
  await expect(page.getByText("122 g protein a day")).toBeVisible();
  await page.getByRole("button", { name: "Start with my food" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  // everything is on the Body tab
  await page.getByRole("button", { name: "Body", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Waist check/ })).toContainText("0.51");
  await expect(page.getByRole("button", { name: /^Body fat/ })).toContainText("18");
});

test("just look: results without a plan, and the plan later", async ({ page }) => {
  await answerQuestions(page, { weight: "70" });
  await page.getByRole("button", { name: "Calculate" }).click();
  await page.getByRole("button", { name: "Just look, no plan" }).click();
  await expect(page.getByRole("heading", { name: "My body" })).toBeVisible();
  await expect(page.getByText("No plan yet")).toBeVisible();

  // calories per day ask for the activity first (it was never asked)
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: /^Calories per day/ }).click();
  await sheet.getByRole("radio", { name: /^Moderate/ }).click();
  await sheet.getByRole("button", { name: "Calculate" }).click();
  await expect(sheet.getByText(/The FAO\/WHO range for your activity/)).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(sheet.getByRole("radio", { name: /Keep my weight/ })).toContainText("fits your result");
  await sheet.getByRole("radio", { name: /Gain weight/ }).click();
  await expect(sheet.getByRole("radio", { name: /^Moderate/ })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText("My plan: gain")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("safety: underweight gets no weight loss, a very high BMI gets the doctor first", async ({ page }) => {
  await answerQuestions(page, { sex: "Female", weight: "50" }); // BMI 16.3
  await page.getByRole("button", { name: "Calculate" }).click();
  await expect(page.locator(".advice li").first()).toContainText("doctor");
  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(page.getByRole("radio", { name: /Lose weight/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Gain weight/ })).toContainText("fits your result");

  // back to the weight: BMI 39, the waist check says it is not used
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("textbox", { name: "Weight" }).fill("120");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("checkbox", { name: "Waist check" }).click();
  await page.getByRole("button", { name: "Calculate (2)" }).click();
  await expect(page.locator(".advice li").first()).toContainText("talk to a doctor first");
  await page.getByRole("button", { name: "Next: Waist check" }).click();
  await expect(page.locator(".result-headline")).toHaveText("Not used at your BMI");
});

test("the Body tab compares with earlier, and the check-in finds the real number", async ({ page }) => {
  await setUp(page, "Lose weight");
  // four weeks: 2,700 kcal a day and the weight did not move, so the real burn is 2,700 and not 2,405
  const days = Array.from({ length: 27 }, (_, i) => i + 1);
  await putRows(page, "weights", days.filter((d) => d % 2 === 0).map((daysAgo) => ({ daysAgo, kg: 78 })));
  await putRows(page, "entries", days.map((daysAgo) => ({
    daysAgo, id: `t${daysAgo}`, meal: "lunch", kind: "food", refId: "usda-168878", name: "Rice", amountLabel: "x", createdAt: daysAgo,
    nutrients: { kcal: 2700, protein: 90, carbs: 300, fat: 80, fiber: 30, sugar: 20, satFat: 10, salt: 3 },
  })));
  await page.reload();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByText(/your body uses about 2,700 kcal a day/)).toBeVisible();
  await page.getByRole("button", { name: "Use it: 2,150 kcal a day" }).click();
  await expect(page.getByText(/Your plan uses 2,700 kcal from the check-in/)).toBeVisible();
  await page.getByRole("button", { name: "Body", exact: true }).click();
  await expect(page.locator(".plan-card")).toContainText("2,150");
  await page.getByRole("button", { name: /^Calories per day/ }).click();
  await expect(page.getByRole("dialog").getByText("From your own log")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /^BMI/ }).click();
  await expect(page.getByRole("dialog").getByText(/^It was 25\.5 on/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // and back to the formula
  await page.getByRole("button", { name: "Week", exact: true }).click();
  await page.getByRole("button", { name: "Use the formula again" }).click();
  await page.getByRole("button", { name: "Body", exact: true }).click();
  await expect(page.locator(".plan-card")).toContainText("1,850");
});
