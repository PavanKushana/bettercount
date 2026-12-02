/**
 * StageTip.tsx - the small label next to a touched slice. It stands beside the body, never on it, and follows the slice.
 * Only for the eyes: what it says is also in the text of the screen.
 */
import { useRef, type ReactNode } from "react";
import { clamp } from "./maths";
import { SLOTS } from "./skeleton";
import { StageOverlay, useFrame, useStage } from "./Stage";

export function StageTip({ slot, children }: { slot: number; children: ReactNode }) {
  const { world, size } = useStage();
  const tip = useRef<HTMLDivElement>(null);

  /** Moves the label to its slice. */
  function follow() {
    const el = tip.current;
    if (!el || !world || slot < 0) return;
    const p = world.onScreen(slot);
    const middle = world.camera.project([0, 0.5, 0])[0];
    const body = world.camera.project([0.17, 0.5, 0])[0] - middle;
    const onArm = SLOTS[slot].limb === "arm";
    const left = p[0] < middle;
    const w = el.offsetWidth;
    const x = onArm ? (left ? p[0] - 34 - w : p[0] + 34) : left ? middle - body - w : middle + body;
    const y = p[1] - el.offsetHeight / 2;
    el.style.transform = `translate(${clamp(x, 8, size.width - w - 8).toFixed(1)}px, ${clamp(y, size.safeTop + 46, size.height - el.offsetHeight - 8).toFixed(1)}px)`;
  }
  useFrame(follow);

  return (
    <StageOverlay>
      <div ref={tip} className={slot >= 0 ? "stage-tip on" : "stage-tip"} aria-hidden="true">
        {slot >= 0 && children}
      </div>
    </StageOverlay>
  );
}
