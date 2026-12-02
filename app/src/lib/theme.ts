/**
 * theme.ts - Light, Dark or "same as my phone" (System).
 *
 * The choice is a per-phone convenience, so it lives in localStorage (not in the database).
 * localStorage can be blocked (private mode, strict settings), so every access is inside try/catch
 * and the app simply falls back to System.
 */
import { useSyncExternalStore } from "react";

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

/** Is the page dark right now? (the choice of the person, otherwise the phone's) */
export function isDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  if (chosen) return chosen === "dark";
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

/** Calls back whenever the page could have become light or dark. */
function watchTheme(onChange: () => void): () => void {
  const choice = new MutationObserver(onChange);
  choice.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const phone = window.matchMedia?.("(prefers-color-scheme: dark)");
  phone?.addEventListener("change", onChange);
  return () => {
    choice.disconnect();
    phone?.removeEventListener("change", onChange);
  };
}

/** isDark() that keeps up to date. Drawings on a canvas need it, they do not see the style sheets. */
export function useDark(): boolean {
  return useSyncExternalStore(watchTheme, isDark);
}
