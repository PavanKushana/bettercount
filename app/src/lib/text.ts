/**
 * text.ts - the words of the food list, the filters and the food form, in one place.
 *
 * Why not in the screens: for a second language only this file needs a twin with the same keys
 * (TypeScript then complains about every missing one). Sentences with a value in them are small functions,
 * because the word order differs between languages.
 */
import type { Diet, Nutrients } from "./types";

export const text = {
  notKnown: "not known",
  atLeast: (amount: string) => `at least ${amount}`,
  proteinWord: "protein",
  grams: "Grams",
  millilitres: "Millilitres",
  per100: (unit: string) => `Per 100 ${unit}`,

  categories: {
    fruits: "Fruits",
    vegetables: "Vegetables",
    grains: "Bread, rice and grains",
    beans: "Beans and lentils",
    dairy: "Milk, yogurt and cheese",
    eggs: "Eggs",
    meat: "Meat and poultry",
    fish: "Fish and seafood",
    plant: "Plant alternatives",
    nuts: "Nuts and seeds",
    frozen: "Frozen foods",
    ready: "Ready meals",
    snacks: "Snacks and sweets",
    drinks: "Cool drinks and juices",
    hotdrinks: "Coffee and tea",
    oils: "Oils, butter and sauces",
    other: "Other",
  },

  diets: {
    vegan: "Vegan",
    vegetarian: "Vegetarian",
    egg: "Vegetarian, with egg",
    fish: "With fish",
    meat: "With meat",
    unknown: "Not sure",
  } satisfies Record<Diet, string>,
  dietField: "Diet",
  rennetNote: "Cheese is often made with animal rennet. Strict vegetarians: check the pack.",

  filter: {
    label: "Diet",
    all: "Any diet",
    vegetarian: "Vegetarian",
    vegan: "Vegan",
    noEggs: "No eggs",
    hidden: (n: number) => `${n} hidden by the filter (also food marked "Not sure").`,
  },

  nutrients: {
    kcal: "Energy",
    fat: "Fat",
    satFat: "of which saturates",
    carbs: "Carbohydrate",
    sugar: "of which sugars",
    fiber: "Fibre",
    protein: "Protein",
    salt: "Salt",
    iron: "Iron",
    calcium: "Calcium",
    b12: "Vitamin B12",
    vitD: "Vitamin D",
  } satisfies Record<Exclude<keyof Nutrients, "fiberPartial">, string>,

  form: {
    name: "Name",
    namePlaceholder: "e.g. Haferflocken (Aldi)",
    brand: "Brand (optional)",
    category: "Category",
    basis: "The label is for",
    labelHint: (unit: string) => `Copy the "per 100 ${unit}" column from the pack label.`,
    optional: (label: string) => `${label} (optional)`,
    fibreHint: "Labels do not have to show fibre. Leave it empty if yours does not: it then counts as not known, not as 0.",
    portions: "Portions (optional)",
    portionsHint: (unit: string) => `Sizes you use, like ${unit === "ml" ? '"1 glass" = 250 ml' : '"1 slice" = 25 g'}. Makes logging faster.`,
    portionName: "Portion name",
    portionPlaceholder: (unit: string) => (unit === "ml" ? "1 glass" : "1 slice"),
    amount: "Amount",
    removePortion: "Remove portion",
    addPortion: "Add a portion",
    micros: "Vitamins and minerals (optional)",
    microsHint: (unit: string) => `Per 100 ${unit}, only if the pack lists them. Vitamin D in µg (1 µg = 40 IU).`,
    more: "More (search words, barcode)",
    aliases: "Other names for search, separated by commas",
    aliasesPlaceholder: "oats, haferflocken",
    barcode: "Barcode (optional)",
    originalKept: "The original numbers are kept. You can go back to them with Reset. Days you already logged stay as they are.",
    saveNew: "Save food",
    saveChanges: "Save changes",
  },

  errors: {
    noName: "Give the food a name.",
    missing: (label: string) => `${label} is missing (type 0 if the label says 0).`,
    negative: (label: string) => `${label} can not be negative.`,
    tooHeavy: (unit: string) => `Protein, carbs, fat, fibre and salt add up to more than possible in 100 ${unit}.`,
    tooManyKcal: (unit: string) => `More than 900 kcal per 100 ${unit} is not possible (pure fat is about 900).`,
    sugarOverCarbs: "Sugars are part of carbohydrate, so they can not be more.",
    satOverFat: "Saturates are part of fat, so they can not be more.",
    portions: "Every portion needs a name and an amount.",
    maths: (fromParts: number, typed: number) =>
      `The label maths gives about ${fromParts} kcal, you typed ${typed}. Worth a second look (drinks with alcohol are the exception).`,
  },

  food: {
    edit: "Edit",
    edited: "Edited",
    reset: "Reset",
    delete: "Delete",
    logThis: "Log this",
    changedByYou: "You changed this food. Reset brings the original back.",
    wasReset: (name: string) => `${name} is back to the original`,
    typedByYou: "Typed in by you.",
  },

  amount: {
    raw: "These numbers are for the raw or dry food: take the amount before cooking. Already cooked? Look for the cooked one.",
    about: "Bowls, spoons and pieces differ from kitchen to kitchen, so this is an about number.",
    useExact: "Exact amount (grams or ml)",
    useMeasures: "Back to bowls, spoons and pieces",
  },

  slices: {
    title: "The day as a body",
    hint: "Touch a slice to see its food. One slice is 1% of your day.",
    empty: "The body fills with slices as you eat: one for every 1% of your calories. Fibre lifts the left arm, protein the right one.",
    count: (n: number) => `${n} slice${n === 1 ? "" : "s"}`,
    free: "Still free",
    freeSmall: (n: number) => `one of ${n} slices`,
    arrange: "Arrange the slices",
    byEaten: "As eaten",
    byNutrient: "By nutrient",
    from: "Where its calories come from",
    kinds: { protein: "Protein", fiber: "Fibre", carbs: "Carbs", fat: "Fat", other: "Other" },
    otherHint: "Other: calories the four nutrients do not explain, like alcohol.",
    noCalories: "No calories, so no slices.",
    rule: "Per gram: protein and carbs 4 kcal, fat 9, fibre 2.",
  },

  quickMissing: (n: number) =>
    `${n} quick entr${n === 1 ? "y has" : "ies have"} only calories: fat, carbs, fibre (and often protein) are not counted.`,

  fibreMissing: (n: number) =>
    `Fibre is "at least": ${n} item${n === 1 ? " has" : "s have"} no full fibre number, so the total can be a little low.`,
};

export type Text = typeof text;
