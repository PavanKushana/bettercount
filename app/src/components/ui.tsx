/**
 * ui.tsx - small building blocks used by many screens:
 * Sheet (pop-up from the bottom), Segmented and RadioCards (pick one), Chips, NumberField, Stepper,
 * NoteList (info/warning messages) and MacroLine (the "210 kcal, 12 g protein ..." line).
 *
 * Accessibility basics are built in: real buttons, labels on every input, the right ARIA roles,
 * Escape closes a sheet, and focus moves into the sheet when it opens and back when it closes.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { fmtFiber, fmtG, fmtInt, fmtQty, parseNumber } from "../lib/format";
import type { TargetNote } from "../lib/targets";
import type { Nutrients } from "../lib/types";
import { AlertIcon, CloseIcon, InfoIcon, MinusIcon, PlusIcon } from "./Icons";

// ---------- Sheet ----------

/** How many sheets are open right now (normally 0 or 1). */
let openSheets = 0;

/**
 * While a sheet is open, the page behind it is made "inert": it can not be clicked, tabbed to or read
 * by a screen reader. Otherwise a keyboard or screen-reader user could wander behind the pop-up.
 */
function setBackgroundInert(inert: boolean) {
  const root = document.getElementById("root");
  if (!root) return;
  if (inert) root.setAttribute("inert", "");
  else root.removeAttribute("inert");
}

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean; // full height (for search lists)
  headerExtra?: ReactNode;
}

/** Pulling the top of a sheet further down than this closes it (in pixels). */
const PULL_TO_CLOSE = 110;

/**
 * A panel that grows up from the bottom, over a dark backdrop (a "bottom sheet"; on wide screens a window in the middle).
 * Tapping the backdrop, pressing Escape or pulling its top down closes it.
 */
export function Sheet({ title, onClose, children, footer, tall, headerExtra }: SheetProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const pull = useRef<number | null>(null); // where the finger started

  /** Moves the panel with the finger, or back to its place. */
  function movePanel(by: number, smooth: boolean) {
    if (!panel.current) return;
    panel.current.style.transition = smooth ? "transform 0.45s var(--spring)" : "none";
    panel.current.style.transform = by > 0 ? `translateY(${by}px)` : "";
  }
  const onPull = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest("button, a") || e.pointerType === "mouse") return;
      pull.current = e.clientY;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (pull.current !== null) movePanel(e.clientY - pull.current, false);
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      if (pull.current === null) return;
      const far = e.clientY - pull.current > PULL_TO_CLOSE;
      pull.current = null;
      if (far) onClose();
      else movePanel(0, true);
    },
    onPointerCancel: () => {
      pull.current = null;
      movePanel(0, true);
    },
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // Focus the first input if there is one, otherwise the panel itself
    const firstInput = panel.current?.querySelector<HTMLElement>("input, select, textarea");
    (firstInput && firstInput.dataset.autofocus === "true" ? firstInput : panel.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // stop the page behind from scrolling
    openSheets += 1;
    setBackgroundInert(true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = oldOverflow;
      openSheets -= 1;
      if (openSheets === 0) setBackgroundInert(false);
      opener?.focus?.();
    };
    // onClose changes on every render of the parent; we only want this once per open sheet
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        className={`sheet${tall ? " tall" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="sheet-head" {...onPull}>
          <h2 className="h2" id={titleId}>
            {title}
          </h2>
          {headerExtra}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------- pick one ----------

interface Option<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** One choice from 2 to 4 short options, shown as one connected bar with a thumb that slides to the chosen one. */
export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  const { label, value, options, onChange, hideLabel } = props;
  const labelId = useId();
  return (
    <div className="field">
      <span id={labelId} className={hideLabel ? "sr-only" : "field-label"}>
        {label}
      </span>
      <div
        className="segmented"
        role="radiogroup"
        aria-labelledby={labelId}
        style={{ "--n": options.length, "--at": Math.max(options.findIndex((o) => o.value === value), 0) } as CSSProperties}
      >
        <i className={options.some((o) => o.value === value) ? "segmented-thumb" : "segmented-thumb none"} aria-hidden="true" />
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** One choice from a list of options with a hint line each (activity level). */
export function RadioCards<T extends string>(props: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  const { label, value, options, onChange } = props;
  const labelId = useId();
  return (
    <div className="field">
      <span id={labelId} className="field-label">
        {label}
      </span>
      <div className="radio-list" role="radiogroup" aria-labelledby={labelId}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className="radio-card"
            onClick={() => onChange(o.value)}
          >
            <span className="radio-dot" />
            <span>
              <span className="h3">{o.label}</span>
              {o.hint && <span className="small muted" style={{ display: "block" }}>{o.hint}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A row of toggle chips where exactly one is selected (meal, unit, filter). */
export function Chips<T extends string>(props: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  const { label, value, options, onChange } = props;
  const labelId = useId();
  return (
    <div className="field">
      <span id={labelId} className="field-label">
        {label}
      </span>
      <div className="chips" role="radiogroup" aria-labelledby={labelId}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" className="chip" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- numbers ----------

interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  unit?: string;
  error?: string;
  step?: string;
  placeholder?: string;
  autoFocus?: boolean;
  integer?: boolean;
}

/**
 * A number input that keeps what the person types (also "77,5" with a German comma)
 * and reports a number, or null while the box is empty or not a number yet.
 */
export function NumberField({ label, value, onChange, unit, error, placeholder, autoFocus, integer }: NumberFieldProps) {
  const id = useId();
  const [text, setText] = useState(value === null || Number.isNaN(value) ? "" : String(value));
  const lastReported = useRef(value);

  // If the value is changed from outside (for example "Reset"), show it
  useEffect(() => {
    if (value !== lastReported.current) {
      setText(value === null || Number.isNaN(value) ? "" : String(value));
      lastReported.current = value;
    }
  }, [value]);

  return (
    <div className="field">
      {/* only the words are the label, so a screen reader hears "Height", not "Height cm" */}
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="input-wrap">
        <input
          id={id}
          className="input"
          inputMode={integer ? "numeric" : "decimal"}
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          data-autofocus={autoFocus ? "true" : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const n = parseNumber(e.target.value);
            const next = Number.isFinite(n) ? n : null;
            lastReported.current = next;
            onChange(next);
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {error && (
        <span className="field-error" id={`${id}-err`}>
          {error}
        </span>
      )}
    </div>
  );
}

/** Minus / number / plus, for amounts like "1.5 bowls". */
export function Stepper(props: { label: string; value: number; step: number; min: number; onChange: (v: number) => void; suffix?: string }) {
  const { label, value, step, min, onChange, suffix } = props;
  const id = useId();
  const [text, setText] = useState(fmtQty(value));
  useEffect(() => setText(fmtQty(value)), [value]);
  const set = (v: number) => onChange(Math.max(min, Math.round(v * 100) / 100));
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="row">
        <div className="stepper">
          <button type="button" className="icon-btn" aria-label={`Less (${fmtQty(step)})`} onClick={() => set(value - step)} disabled={value - step < min}>
            <MinusIcon />
          </button>
          <input
            id={id}
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const n = parseNumber(e.target.value);
              if (Number.isFinite(n) && n >= min) onChange(n);
            }}
            onBlur={() => setText(fmtQty(value))}
          />
          <button type="button" className="icon-btn" aria-label={`More (${fmtQty(step)})`} onClick={() => set(value + step)}>
            <PlusIcon />
          </button>
        </div>
        {suffix && <span className="ink-2">{suffix}</span>}
      </div>
    </div>
  );
}

// ---------- messages and nutrient lines ----------

/** Shows the calculator's notes; "block" and "warn" get a warning icon, "info" an info icon. */
export function NoteList({ notes }: { notes: TargetNote[] }) {
  if (notes.length === 0) return null;
  return (
    <div className="stack-sm">
      {notes.map((n) => (
        <div key={n.text} className={`note ${n.level === "info" ? "" : n.level}`} role={n.level === "info" ? undefined : "status"}>
          {n.level === "info" ? <InfoIcon size={18} /> : <AlertIcon size={18} />}
          <span>
            {n.level === "block" && <b>Changed for your safety: </b>}
            {n.level === "warn" && <b>Note: </b>}
            {n.text}
          </span>
        </div>
      ))}
    </div>
  );
}

/** "210 kcal · protein 12 g · carbs 30 g · fat 6 g · fibre 4 g" with colour keys next to the words. */
export function MacroLine({ n, compact }: { n: Nutrients; compact?: boolean }) {
  return (
    <div className="macro-line">
      <span>
        <b>{fmtInt(n.kcal)}</b> kcal
      </span>
      <span>
        <i className="key protein" />
        {compact ? "P" : "Protein"} <b>{fmtG(n.protein)}</b>
      </span>
      <span>
        <i className="key carbs" />
        {compact ? "C" : "Carbs"} <b>{fmtG(n.carbs)}</b>
      </span>
      <span>
        <i className="key fat" />
        {compact ? "F" : "Fat"} <b>{fmtG(n.fat)}</b>
      </span>
      <span>
        <i className="key fiber" />
        Fibre <b>{fmtFiber(n)}</b>
      </span>
    </div>
  );
}
