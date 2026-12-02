/**
 * app.ts - the app's name and its one-line promise, in one place.
 * Screens, the page title and the install screen all read it from here, so a new name is a change of one line.
 * The app was called Gramometer until 2 Dec 2026. The database, the saved settings and the backup files keep the internal
 * name "gramometer" on purpose: the app finds the data already saved on a phone by that name, so renaming it would lose it.
 */
export const APP = {
  name: "BetterCount",
  tagline: "Know your body. Eat for it.",
  description: "Understand your body numbers, get a plan, and see what to eat for it.",
} as const;
