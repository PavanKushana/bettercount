/**
 * motion.ts - one question the animations ask: may we animate?
 *
 * No, when the person turned on "reduce motion" on their phone (some people get dizzy from movement),
 * and no in the test runner (it has no real screen, so window.matchMedia does not exist there).
 */
export function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
