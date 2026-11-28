/**
 * tilt.ts - lets a flat element lean in 3D, like an instrument you hold in your hand.
 *
 * It follows the mouse or a finger, and (on phones that allow it without asking, mostly Android) the movement
 * of the phone. When you let go, it swings back. Nothing happens with "reduce motion" switched on.
 *
 * The element needs a parent with the CSS "perspective" property; children can stand out with translateZ().
 */
import gsap from "gsap";
import { useEffect, type RefObject } from "react";
import { motionAllowed } from "./motion";

const MAX_DEG = 14; // how far it leans

/** Keeps a number between -1 and 1. */
const clamp1 = (n: number) => Math.min(Math.max(n, -1), 1);

/** Adds the tilt to an element. `glare` is an optional light spot that slides across the glass. */
export function useTilt(target: RefObject<HTMLElement | null>, glare: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = target.current;
    const area = el?.parentElement;
    if (!el || !area || !motionAllowed()) return;

    // quickTo makes one reusable tween per property, which is light enough to run on every pointer move
    const turnX = gsap.quickTo(el, "rotationX", { duration: 0.7, ease: "power3.out" });
    const turnY = gsap.quickTo(el, "rotationY", { duration: 0.7, ease: "power3.out" });
    const glareX = glare.current ? gsap.quickTo(glare.current, "xPercent", { duration: 0.8, ease: "power3.out" }) : null;
    const glareY = glare.current ? gsap.quickTo(glare.current, "yPercent", { duration: 0.8, ease: "power3.out" }) : null;

    /** Leans towards a direction: x and y from -1 to 1. */
    const lean = (x: number, y: number) => {
      turnY(clamp1(x) * MAX_DEG);
      turnX(-clamp1(y) * MAX_DEG);
      glareX?.(-clamp1(x) * 22);
      glareY?.(-clamp1(y) * 22);
    };

    const onMove = (e: PointerEvent) => {
      const box = area.getBoundingClientRect();
      lean(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1);
    };
    const onLeave = () => lean(0, 0);
    area.addEventListener("pointermove", onMove);
    area.addEventListener("pointerleave", onLeave);
    area.addEventListener("pointercancel", onLeave);

    // The phone's own movement. The resting position is whatever way you hold it, so it follows slowly.
    let rest: { beta: number; gamma: number } | null = null;
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      rest ??= { beta: e.beta, gamma: e.gamma };
      rest.beta += (e.beta - rest.beta) * 0.02;
      rest.gamma += (e.gamma - rest.gamma) * 0.02;
      lean((e.gamma - rest.gamma) / 25, (e.beta - rest.beta) / 25);
    };
    // iPhones want a permission pop-up for this; the app does not ask, the finger is enough there
    const needsPermission =
      typeof DeviceOrientationEvent === "undefined" || "requestPermission" in DeviceOrientationEvent;
    if (!needsPermission) window.addEventListener("deviceorientation", onOrientation);

    return () => {
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("pointerleave", onLeave);
      area.removeEventListener("pointercancel", onLeave);
      window.removeEventListener("deviceorientation", onOrientation);
      gsap.killTweensOf([el, glare.current].filter(Boolean));
    };
  }, [target, glare]);
}
