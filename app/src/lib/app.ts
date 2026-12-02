/**
 * app.ts - the app's name and its one-line promise, in one place.
 * Screens, the page title and the install screen all read it from here, so a new name is a change of one line.
 * (The database and the backup files keep their internal name on purpose: renaming those would lose saved data.)
 */
export const APP = {
  name: "Gramometer",
  tagline: "Know your body. Eat for it.",
  description: "Understand your body numbers, get a plan, and see what to eat for it.",
} as const;
