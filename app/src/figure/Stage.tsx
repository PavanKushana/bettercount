/**
 * Stage.tsx - the stage the figure stands on. There is only one, for the whole app: it stays while the screens change,
 * so the camera can glide from one screen to the next. A screen says which scene it needs with useScene().
 * Things drawn over the stage (the sun, labels, rulers) are put there with <StageOverlay>.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motionAllowed } from "../lib/motion";
import { useDark } from "../lib/theme";
import type { Inset } from "./camera";
import type { Sex } from "../lib/types";
import { FigureArt } from "./FigureArt";
import { groundAt, hourOf } from "./light";
import { buildOf } from "./skeleton";
import { World, type FaceMood, type Handlers, type SceneName } from "./world";

/** Pixels over and under the figure that other things need: [on a phone, on a big stage]. */
const INSETS: Record<SceneName, [Inset, Inset]> = {
  none: [box(0, 0, 0), box(0, 0, 0)],
  hello: [box(20, 6, 0), box(60, 40, 0)],
  ask: [box(16, 6, 0), box(70, 60, 0)],
  height: [box(30, 8, 0), box(70, 50, 60)],
  today: [box(74, 4, 0), box(120, 34, 0)],
  week: [box(40, 6, 0), box(70, 50, 0)],
  body: [box(34, 8, 0), box(70, 50, 60)],
};

function box(top: number, bottom: number, right: number): Inset {
  return { top, bottom, right, left: 0 };
}

/** What the flat figure shows when a browser can not draw in 3D. */
interface Flat {
  kinds: readonly number[];
  planned?: number; // how many of the last kinds are planned food
  left: number;
  right: number;
  face?: FaceMood;
  scale?: boolean; // the bathroom scale under the feet
}

interface StageValue {
  world: World | null;
  /** The stage in pixels. `big` = a laptop, `safeTop` = the notch of a phone. */
  size: { width: number; height: number; big: boolean; safeTop: number };
  overlay: HTMLElement | null;
  scene: SceneName;
  enter: (scene: SceneName) => void;
  leave: (scene: SceneName) => void;
  describe: (label: string | null) => void;
  /** A lower stage, for screens with much text (phones only). */
  setSmall: (small: boolean) => void;
  /** The hour of the clock. */
  clock: number;
  /** Another hour than the clock's, for the light. null = the clock. */
  setHour: (hour: number | null) => void;
  setFlat: (flat: Flat) => void;
  frames: Set<(dt: number) => void>;
  /** The shape of the figure: -1 female, 0 not said yet, 1 male (for the flat drawings too). */
  build: number;
  setBuild: (sex: Sex | null) => void;
}

const StageContext = createContext<StageValue | null>(null);

/** The stage and its parts. */
export function useStage(): StageValue {
  const value = useContext(StageContext);
  if (!value) throw new Error("useStage must be used inside <StageProvider>");
  return value;
}

/** The hour of the clock, kept up to date. */
function useClock(): number {
  const [hour, setHour] = useState(() => hourOf(new Date()));
  useEffect(() => {
    const tick = () => setHour(hourOf(new Date()));
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return hour;
}

/** The ground of the whole app has the colour of the hour (in light mode, see tokens.css). */
function useGround(hour: number): void {
  useLayoutEffect(() => {
    const colour = groundAt(hour);
    document.documentElement.style.setProperty("--daylight", colour);
    document.querySelector('meta[name="theme-color"][media*="light"]')?.setAttribute("content", colour); // the bar of the phone
  }, [hour]);
}

export function StageProvider({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const section = useRef<HTMLElement>(null);
  const safe = useRef<HTMLElement>(null);
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [scene, setScene] = useState<SceneName>("none");
  const [label, describe] = useState<string | null>(null);
  const [ownHour, setHour] = useState<number | null>(null);
  const [small, setSmall] = useState(false);
  const [flat, setFlat] = useState<Flat>({ kinds: [], left: 0, right: 0 });
  const [size, setSize] = useState({ width: 390, height: 440, big: false, safeTop: 0 });
  const [frames] = useState(() => new Set<(dt: number) => void>());
  const [build, setBuildValue] = useState(0);
  const dark = useDark();
  const clock = useClock();
  const hour = ownHour ?? clock;
  useGround(hour);

  // the 3D world lives as long as the app
  useEffect(() => {
    if (!canvas.current) return;
    const w = new World(canvas.current);
    setWorld(w);
    return () => w.destroy();
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const sizes = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      if (width < 2 || height < 2) return; // hidden
      setSize({ width, height, big: width > 600 && height > 600, safeTop: safe.current?.offsetHeight ?? 0 });
    });
    sizes.observe(el);
    return () => sizes.disconnect();
  }, []);

  // what the world has to know, before the next picture is drawn
  useLayoutEffect(() => {
    if (!world) return;
    const inset = INSETS[scene][size.big ? 1 : 0];
    world.inset = { ...inset, top: inset.top + size.safeTop };
    world.dark = dark;
    world.hour = hour;
    world.still = !motionAllowed();
    world.setScene(scene);
    world.wake();
  }, [world, scene, size, dark, hour]);

  // the shape follows the sex you pick, and only that
  useLayoutEffect(() => world?.setBuild(build), [world, build]);
  const setBuild = useCallback((sex: Sex | null) => setBuildValue(buildOf(sex)), []);

  const enter = useCallback((next: SceneName) => setScene(next), []);
  const leave = useCallback((old: SceneName) => setScene((now) => (now === old ? "none" : now)), []);
  const value = useMemo<StageValue>(
    () => ({ world, size, overlay, scene, clock, enter, leave, describe, setSmall, setHour, setFlat, frames, build, setBuild }),
    [world, size, overlay, scene, clock, enter, leave, frames, build, setBuild],
  );

  return (
    <StageContext.Provider value={value}>
      <div className="frame" data-scene={scene} data-small={small ? "" : undefined}>
        <section className="stage" ref={section} aria-label="The figure" aria-hidden={scene === "none" ? true : undefined}>
          <i className="safe-top" ref={safe} aria-hidden="true" />
          <canvas
            ref={canvas}
            className="stage-canvas"
            tabIndex={label ? 0 : -1}
            role={label ? "img" : "presentation"}
            aria-label={label ?? undefined}
            aria-hidden={label ? undefined : true}
            hidden={world !== null && !world.works}
          />
          {world && !world.works && (
            <FigureArt className="stage-flat" kinds={flat.kinds} planned={flat.planned} left={flat.left} right={flat.right} build={build} face={flat.face} scale={flat.scale} />
          )}
          <div className="stage-overlay" ref={setOverlay} />
        </section>
        {children}
      </div>
    </StageContext.Provider>
  );
}

interface SceneOptions {
  /** The picture in words, for people who do not see it. Without words it is decoration. */
  label?: string;
  handlers?: Handlers;
  small?: boolean;
}

/**
 * Shows a scene while the calling screen is there. Returns the world (null for a moment at the very start).
 * The handlers may be new functions at every render.
 */
export function useScene(scene: SceneName, { label, handlers, small = false }: SceneOptions = {}): World | null {
  const { world, enter, leave, describe, setSmall, frames } = useStage();
  useLayoutEffect(() => {
    enter(scene);
    return () => leave(scene);
  }, [scene, enter, leave]);
  useLayoutEffect(() => setSmall(small), [small, setSmall]);
  useEffect(() => {
    describe(label ?? null);
  }, [label, describe]);
  useEffect(() => {
    if (!world) return;
    world.handlers = { ...handlers, frame: (dt) => frames.forEach((f) => f(dt)) };
  });
  return world;
}

/** Calls a function before every picture, for things over the stage that have to follow the figure. */
export function useFrame(onFrame: (dt: number) => void): void {
  const { frames } = useStage();
  const ref = useRef(onFrame);
  useEffect(() => {
    ref.current = onFrame;
  });
  useEffect(() => {
    const call = (dt: number) => ref.current(dt);
    frames.add(call);
    return () => {
      frames.delete(call);
    };
  }, [frames]);
}

/** Puts something over the stage. */
export function StageOverlay({ children }: { children: ReactNode }) {
  const { overlay } = useStage();
  return overlay ? createPortal(children, overlay) : null;
}
