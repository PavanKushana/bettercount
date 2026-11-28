/**
 * theme.ts - Light, Dark or "same as my phone" (System).
 *
 * The choice is a per-phone convenience, so it lives in localStorage (not in the database).
 * localStorage can be blocked (private mode, strict settings), so every access is inside try/catch
 * and the app simply falls back to System.
 */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "gramometer-theme";

/** The saved choice, or "system". */
export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

/** Puts the choice on the page: <html data-theme="dark">. tokens.css reacts to that attribute. */
export function applyTheme(choice: ThemeChoice): void {
  if (choice === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
}

/** Saves and applies a new choice. */
export function setThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // storage blocked: the theme still changes for this visit
  }
  applyTheme(choice);
}
