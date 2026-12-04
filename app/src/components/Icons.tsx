/**
 * Icons.tsx - the small icons used in the app, drawn as inline SVG (no icon library needed).
 * Every icon is 24 x 24 and uses the current text colour, so it follows light and dark mode by itself.
 * Two styles: the pictures (tabs, body checks) are solid shapes cut into slices like the figure; the actions (plus,
 * arrows, search) are plain lines, because they have to be read in a moment.
 * Icons are decoration (aria-hidden); the button or text next to them carries the meaning.
 */
import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

// ---------- solid shapes in slices ----------

const CUT_ID = "icon-slices";

/** The cut all solid icons share. Has to be on the page once (App.tsx puts it there). */
export function IconCut() {
  return (
    <svg className="icon-cut" width="0" height="0" aria-hidden="true">
      <mask id={CUT_ID} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <path d="M0 1h24v3.6H0zM0 5.8h24v3.6H0zM0 10.6h24v3.6H0zM0 15.4h24v3.6H0zM0 20.2h24v3.6H0z" fill="#fff" />
      </mask>
    </svg>
  );
}

/** The frame of a solid icon. */
function Sliced({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" {...rest}>
      <g mask={`url(#${CUT_ID})`}>{children}</g>
    </svg>
  );
}

/** The sun: the Today tab, and calories per day. */
export const SunIcon = (p: IconProps) => (
  <Sliced {...p}>
    <circle cx="12" cy="12" r="10" />
  </Sliced>
);
/** Three towers: the Week tab. */
export const TowersIcon = (p: IconProps) => (
  <Sliced {...p}>
    <rect x="1.5" y="10" width="5" height="13.5" rx="1" />
    <rect x="9.5" y="5" width="5" height="18.5" rx="1" />
    <rect x="17.5" y="1" width="5" height="22.5" rx="1" />
  </Sliced>
);
/** An apple: the Foods tab. */
export const AppleIcon = (p: IconProps) => (
  <Sliced {...p}>
    <path d="M12 7.6C13.5 5.5 16.2 5 18.4 6c2.9 1.4 3.7 5.1 2.5 9.1-1.2 4-3.9 8.2-6.3 8.2-1 0-1.6-.5-2.6-.5s-1.6.5-2.6.5c-2.4 0-5.1-4.2-6.3-8.2C1.9 11.1 2.7 7.4 5.6 6c2.2-1 4.9-.5 6.4 1.6z" />
    <path d="M12.3 5.3c-.2-2.5 1.5-4.5 4-4.8.3 2.6-1.5 4.7-4 4.8z" />
  </Sliced>
);
/** A person with open arms: the Body tab. */
export const BodyIcon = (p: IconProps) => (
  <Sliced {...p}>
    <circle cx="12" cy="4" r="3.3" />
    <path d="M3.2 8.3l5.6 1.2h6.4l5.6-1.2.6 2.4-5.4 1.7-.6 11.2h-2.6L12 16.5l-.8 7.1H8.6L8 12.4 2.6 10.7z" />
  </Sliced>
);
/** Head and shoulders: the Me tab. */
export const MeIcon = (p: IconProps) => (
  <Sliced {...p}>
    <path d="M12 1.5a5.1 5.1 0 0 1 5.1 5.1c0 1.7-.8 3.2-2.1 4.1 3.5 1 6 3.9 6.3 7.7.1 2.7-.4 4.9-1.7 4.9H4.4c-1.3 0-1.8-2.2-1.7-4.9.3-3.8 2.8-6.7 6.3-7.7a5.1 5.1 0 0 1-2.1-4.1A5.1 5.1 0 0 1 12 1.5z" />
  </Sliced>
);
/** A bathroom scale: BMI. */
export const BmiIcon = (p: IconProps) => (
  <Sliced {...p}>
    <path fillRule="evenodd" d="M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm7 3.2a6.5 6.5 0 0 0-5.8 3.6l3.1 1.9a3 3 0 0 1 5.4 0l3.1-1.9A6.5 6.5 0 0 0 12 5.2z" />
  </Sliced>
);
/** A hoop around the body: the waist check. */
export const TapeIcon = (p: IconProps) => (
  <Sliced {...p}>
    <path d="M8 1.5h8l-1 7h-6zM9 15.5h6l1.5 7.5h-9z" />
    <path fillRule="evenodd" d="M12 7.5c5.8 0 10.5 2 10.5 4.5s-4.7 4.5-10.5 4.5S1.5 14.5 1.5 12 6.2 7.5 12 7.5zm0 2.6c-4 0-7 .9-7 1.9s3 1.9 7 1.9 7-.9 7-1.9-3-1.9-7-1.9z" />
  </Sliced>
);
/** The moon: calories at rest. */
export const MoonIcon = (p: IconProps) => (
  <Sliced {...p}>
    <path d="M21 14.8A9.6 9.6 0 0 1 9.2 3a9.6 9.6 0 1 0 11.8 11.8z" />
  </Sliced>
);
/** A drop: body fat. */
export const DropIcon = (p: IconProps) => (
  <Sliced {...p}>
    <path d="M12 1.2c4.8 5.2 7.6 9.2 7.6 13.4a7.6 7.6 0 0 1-15.2 0c0-4.2 2.8-8.2 7.6-13.4z" />
  </Sliced>
);
export const ScaleIcon = BmiIcon;

// ---------- actions: lines ----------

/** The frame of a line icon. */
function Svg({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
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
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);
export const ChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 5l7 7-7 7" />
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
    <path d="M4 7h16M9.5 7V4h5v3M6.2 7l1 13h9.6l1-13M10.2 11.4v5M13.8 11.4v5" />
  </Svg>
);
export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 8.5h11.5v12H9zM5.5 15.5h-2v-12h11.5v2" />
  </Svg>
);
/** A calendar page: opens the month view. */
export const CalendarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6.5h16v13.5H4zM4 10.5h16M8.5 4v4.5M15.5 4v4.5" />
  </Svg>
);
export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 12.8l5 5L19.5 6.5" />
  </Svg>
);
export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11.4v5M12 7.6v.2" />
  </Svg>
);
export const AlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5 2.6 20h18.8zM12 10v4M12 17v.2" />
  </Svg>
);
export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.6v12M7 11l5 5 5-5M4.5 20.4h15" />
  </Svg>
);
export const UploadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20.4v-12M7 13l5-5 5 5M4.5 3.6h15" />
  </Svg>
);
/** A star: favourites (filled by CSS when it is on). */
export const StarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3l2.7 5.9 6.3.8-4.7 4.3 1.3 6.3L12 17.2l-5.6 3.1 1.3-6.3L3 9.7l6.3-.8z" />
  </Svg>
);
/** Two arrows around each other: another idea. */
export const TurnIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 13.5A7.5 7.5 0 0 1 17.6 7M19.5 10.5A7.5 7.5 0 0 1 6.4 17M17.8 3v4.2h-4.2M6.2 21v-4.2h4.2" />
  </Svg>
);
