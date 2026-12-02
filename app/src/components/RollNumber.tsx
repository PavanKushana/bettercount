/**
 * RollNumber.tsx - a number whose digits roll to their new value, like the counter of a market scale.
 * Screen readers get the plain number; the rolling digits are only for the eyes.
 */
const DIGITS = Array.from({ length: 10 }, (_, d) => d);

export function RollNumber({ text, className }: { text: string; className?: string }) {
  const chars = [...text];
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span className="roll" aria-hidden="true">
        {chars.map((c, i) => {
          const key = chars.length - i; // counted from the right, so the ones stay the ones when a digit is added
          return /\d/.test(c) ? (
            <span className="roll-digit" key={key}>
              <span className="roll-strip" style={{ "--d": Number(c) } as React.CSSProperties}>
                {DIGITS.map((d) => (
                  <i key={d}>{d}</i>
                ))}
              </span>
            </span>
          ) : (
            <span key={key}>{c}</span>
          );
        })}
      </span>
    </span>
  );
}
