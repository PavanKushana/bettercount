/**
 * Icons.tsx - the small icons used in the app, drawn as inline SVG (no icon library needed).
 * Every icon is 24 x 24 and uses the current text colour, so it follows light and dark mode by itself.
 * The style: round lines, and one filled seed somewhere in the bigger ones.
 * Icons are decoration (aria-hidden); the button or text next to them carries the meaning.
 */
import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/** The shared SVG frame every icon is drawn in. */
function Svg({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** A filled part of an icon. */
const Solid = ({ d }: { d: string }) => <path d={d} fill="currentColor" stroke="none" />;

// ---------- the five tabs ----------

/** A flower: the Today tab. */
export const FlowerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 8.2C9.6 6.4 10 3 12 2.2c2 .8 2.4 4.2 0 6ZM15.6 10.1c.4-3 3.4-4.6 5-3.2 1.2 1.6-1 4.1-5 3.2ZM14.3 14.4c2.8-1 5.6 1 5.1 3.1-.9 1.9-4.3 1.2-5.1-3.1ZM9.7 14.4c-.8 4.3-4.2 5-5.1 3.1-.5-2.1 2.3-4.1 5.1-3.1ZM8.4 10.1c-4 .9-6.2-1.6-5-3.2 1.6-1.4 4.6.2 5 3.2Z" />
    <circle cx="12" cy="11.6" r="2.5" fill="currentColor" stroke="none" />
  </Svg>
);
/** Three stems in a field: the Week tab. */
export const FieldIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 21v-7M12 21V10M19 21v-9M5 18c2 0 2.6-1.2 2.6-2.4M19 17c-2 0-2.6-1.2-2.6-2.4" />
    <circle cx="5" cy="10.6" r="2.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="6" r="3.2" fill="currentColor" stroke="none" />
    <circle cx="19" cy="8.6" r="2.6" fill="currentColor" stroke="none" />
  </Svg>
);
/** A bowl with a seed above it: the Foods tab. */
export const BowlIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12.5h18c0 4.7-3.4 8-7.4 8h-3.2c-4 0-7.4-3.3-7.4-8Z" />
    <Solid d="M12 2.6c1.6 1.5 2.5 3.1 2.5 4.6a2.5 2.5 0 0 1-5 0c0-1.5.9-3.1 2.5-4.6Z" />
    <path d="M6.6 8.8c-.6-.8-.6-1.8 0-2.6M17.4 8.8c.6-.8.6-1.8 0-2.6" />
  </Svg>
);
/** A person: the Body tab. */
export const BodyIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="4.8" r="2.7" fill="currentColor" stroke="none" />
    <path d="M6 10.4c4 1.2 8 1.2 12 0M9.6 11.2 9 15l-1 6M14.4 11.2 15 15l1 6M9 15h6" />
  </Svg>
);
/** A face made of a leaf: the Me tab. */
export const MeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 21c-4.8 0-8-3.2-8-7.6C4 7.6 8.6 4 20 3c0 11.6-2.6 18-8 18Z" />
    <path d="M9.4 15.6c1.2 1.3 3.2 1.4 4.6.2" />
    <circle cx="9.4" cy="11.6" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.2" cy="10.6" r="1.1" fill="currentColor" stroke="none" />
  </Svg>
);

// ---------- the body checks ----------

/** A scale: BMI. */
export const BmiIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.5 3.5h11a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3Z" />
    <path d="M7.5 10.5a6 6 0 0 1 9 0" />
    <Solid d="M12 13.8 10.9 9.6 12 7.8l1.1 1.8Z" />
  </Svg>
);
/** A measuring tape: the waist check. */
export const TapeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 9.5C3 7 7 5 12 5s9 2 9 4.5S17 14 12 14s-9-2-9-4.5Z" />
    <path d="M3 9.5V15c0 2.5 4 4.5 9 4.5h9v-5.5M12 16.5v3M16 17v2.5" />
    <ellipse cx="12" cy="9.5" rx="3" ry="1.4" fill="currentColor" stroke="none" />
  </Svg>
);
/** The moon: calories at rest. */
export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.5 14.6A8.2 8.2 0 1 1 10 4a6.6 6.6 0 0 0 9.5 10.6Z" />
    <Solid d="M17.6 3.2c.9 1 1.4 1.9 1.4 2.7a1.4 1.4 0 0 1-2.8 0c0-.8.5-1.7 1.4-2.7Z" />
  </Svg>
);
/** The sun: calories per day. */
export const SunIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" />
    <path d="M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.4 5.4l1.4 1.4M17.2 17.2l1.4 1.4M18.6 5.4l-1.4 1.4M6.8 17.2l-1.4 1.4" />
  </Svg>
);
/** A drop: body fat. */
export const DropIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 2.8c4.4 4.6 6.8 8.1 6.8 11.6a6.8 6.8 0 0 1-13.6 0c0-3.5 2.4-7 6.8-11.6Z" />
    <path d="M8.8 14.6a3.4 3.4 0 0 0 2.6 3.2" />
  </Svg>
);

// ---------- actions ----------

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4.5v15M4.5 12h15" />
  </Svg>
);
export const MinusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 12h15" />
  </Svg>
);
export const ChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 5c-2.4 2.2-4.4 4.4-6 7 1.6 2.6 3.6 4.8 6 7" />
  </Svg>
);
export const ChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 5c2.4 2.2 4.4 4.4 6 7-1.6 2.6-3.6 4.8-6 7" />
  </Svg>
);
export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
);
export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="10.6" cy="10.6" r="6.8" />
    <path d="m20.4 20.4-4.9-4.9" />
  </Svg>
);
export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7c0-2 .8-3.4 3-3.4S15 5 15 7M6 7l.9 11c.2 1.6 1 2.4 2.6 2.4h5c1.6 0 2.4-.8 2.6-2.4L18 7M10.2 11.4v5M13.8 11.4v5" />
  </Svg>
);
export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 8.5h5.5a3 3 0 0 1 3 3V17a3.5 3.5 0 0 1-3.5 3.5h-5.5a3 3 0 0 1-3-3V12A3.5 3.5 0 0 1 12 8.5Z" />
    <path d="M5.2 15.4A2.6 2.6 0 0 1 3.5 13V7A3.5 3.5 0 0 1 7 3.5h6a2.6 2.6 0 0 1 2.4 1.7" />
  </Svg>
);
export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 12.8c1.9 1.4 3.2 2.8 4.2 4.4C11 12.6 14.4 8.6 19.5 5.6" />
  </Svg>
);
export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 21c-4.8 0-8.4-3.4-8.4-8.4C3.6 7 7.4 3.6 12.6 3H20.4v8.4C20.4 17.4 16.8 21 12 21Z" />
    <path d="M12 11.4v5M12 7.6v.2" />
  </Svg>
);
export const AlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.2 4.2 2.8 17.4c-.8 1.5 0 3 1.8 3h14.8c1.8 0 2.6-1.5 1.8-3L13.8 4.2c-.9-1.6-2.7-1.6-3.6 0Z" />
    <path d="M12 9.6v4.2M12 17v.2" />
  </Svg>
);
export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.6v11.6M7.4 11c1.9 1.1 3.4 2.5 4.6 4.2 1.2-1.7 2.7-3.1 4.6-4.2M4.5 20.4h15" />
  </Svg>
);
export const UploadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20.4V8.8M7.4 13c1.9-1.1 3.4-2.5 4.6-4.2 1.2 1.7 2.7 3.1 4.6 4.2M4.5 3.6h15" />
  </Svg>
);
export const ScaleIcon = BmiIcon;
/** A star: favourites (filled by CSS when it is on). */
export const StarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.2c.9 2.4 1.7 4.2 2.4 5.4 1.4.3 3.4.5 6 .6-1.8 1.7-3.1 3.1-4 4.4.2 1.5.7 3.5 1.5 5.9-2.3-1.1-4.3-1.8-5.9-2.1-1.6.3-3.6 1-5.9 2.1.8-2.4 1.3-4.4 1.5-5.9-.9-1.3-2.2-2.7-4-4.4 2.6-.1 4.6-.3 6-.6.7-1.2 1.5-3 2.4-5.4Z" />
  </Svg>
);
/** Two leaves turning around each other: another idea. */
export const TurnIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 13.5A7.5 7.5 0 0 1 17.6 7M19.5 10.5A7.5 7.5 0 0 1 6.4 17M17.8 3v4.2h-4.2M6.2 21v-4.2h4.2" />
  </Svg>
);
