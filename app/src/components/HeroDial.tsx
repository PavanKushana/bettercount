/**
 * HeroDial.tsx - the dial on the Welcome screen. It shows the drawn dial right away and swaps in the real
 * 3D one when that has loaded. If 3D is not possible (old phone, no internet for that file, "reduce motion"),
 * the drawn dial simply stays.
 */
import { useEffect, useState } from "react";
import { motionAllowed } from "../lib/motion";
import { DayDial } from "./Dial";
import type { Dial3D as Dial3DType } from "./Dial3D";

export function HeroDial({ kcal, kcalTarget }: { kcal: number; kcalTarget: number }) {
  const [Dial3D, setDial3D] = useState<typeof Dial3DType | null>(null);
  useEffect(() => {
    if (!motionAllowed()) return;
    let gone = false;
    import("./Dial3D").then(
      (m) => {
        if (!gone) setDial3D(() => m.Dial3D);
      },
      () => undefined, // could not load: keep the drawn dial
    );
    return () => {
      gone = true;
    };
  }, []);

  if (!Dial3D) return <DayDial kcal={kcal} kcalTarget={kcalTarget} />;
  return <Dial3D kcal={kcal} kcalTarget={kcalTarget} onFail={() => setDial3D(null)} />;
}
