/**
 * NutArt.tsx - one drawing of a nut or seed as a picture. Decoration: the name always stands next to it.
 */
import { memo } from "react";
import { nutLayers } from "./nutDrawings";

export const NutArt = memo(function NutArt({ art, size = 32 }: { art: string; size?: number }) {
  // the drawings are fixed text from nutDrawings.ts, nothing a person typed ever gets here
  return <svg className="nut-art" viewBox="-2 -4 104 108" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: nutLayers(art) }} />;
});
