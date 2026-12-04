/**
 * RollingText.tsx - text whose changed characters roll in, like the numbers on a bathroom scale.
 * Every character has its own place; when one changes, the new one rolls in from below (unchanged ones stay still).
 * With "reduce motion" the CSS animation is off, so the text just changes.
 */
export function RollingText({ text }: { text: string }) {
  return (
    <span className="rolling" aria-label={text}>
      {[...text].map((char, i) => (
        // the key holds the character: a new character is a new element, and that starts its roll
        <span key={`${i}-${char}`} className="rolling-char" aria-hidden="true">
          {char === " " ? " " : char}
        </span>
      ))}
    </span>
  );
}
