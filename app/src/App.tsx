/**
 * App.tsx - the frame of the app: the stage with the figure, then the first start, otherwise the 5 tabs
 * (Today, Week, Foods, Body, Me) with the tab bar: at the bottom, on wide screens at the left.
 *
 * There is no router library: 5 screens are just a value in React state.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { todayKey } from "./lib/dates";
import { applyTheme, getThemeChoice } from "./lib/theme";
import { AppDataProvider, useAppData } from "./state/AppData";
import { AppleIcon, BodyIcon, IconCut, MeIcon, SunIcon, TowersIcon } from "./components/Icons";
import { StageProvider, useStage } from "./figure/Stage";
import { Body } from "./screens/Body";
import { Library } from "./screens/Library";
import { Me } from "./screens/Me";
import { Today } from "./screens/Today";
import { Week } from "./screens/Week";
import { Start } from "./screens/Start";

type Tab = "today" | "week" | "library" | "body" | "me";

const TABS: { id: Tab; label: string; Icon: typeof MeIcon }[] = [
  { id: "today", label: "Today", Icon: SunIcon },
  { id: "week", label: "Week", Icon: TowersIcon },
  { id: "library", label: "Foods", Icon: AppleIcon },
  { id: "body", label: "Body", Icon: BodyIcon },
  { id: "me", label: "Me", Icon: MeIcon },
];

/** Picks the screen to show. */
function Shell() {
  const { loading, profile } = useAppData();
  const { setBuild } = useStage();
  const [tab, setTab] = useState<Tab>("today");
  const at = TABS.findIndex((t) => t.id === tab);
  const [day, setDay] = useState(todayKey());

  // If the app stays open past midnight, "today" moves on when you come back to it
  const lastToday = useRef(todayKey());
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) return;
      const now = todayKey();
      if (now !== lastToday.current) {
        const oldToday = lastToday.current;
        lastToday.current = now;
        setDay((d) => (d === oldToday ? now : d)); // only follow along if you were looking at "today"
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // The figure has the shape of the sex in the profile (the first start sets it while you answer)
  const sex = profile?.sex ?? null;
  useEffect(() => {
    if (sex) setBuild(sex);
  }, [sex, setBuild]);

  // "Just look" on the first start: the app opens on the Body tab, where the results are
  const noPlan = profile?.planChosen === false;
  const placed = useRef(false);
  useEffect(() => {
    if (!profile) placed.current = false;
    else if (!placed.current) {
      placed.current = true;
      setTab(noPlan ? "body" : "today");
    }
  }, [profile, noPlan]);

  // Each tab starts at the top of the page, and so does Today right after the welcome steps
  const hasProfile = !!profile;
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab, hasProfile]);

  if (loading) return null; // the database answers within milliseconds; no spinner needed
  if (!profile) return <Start />;

  return (
    <>
      <main className="app">
        {tab === "today" && <Today day={day} onDayChange={setDay} />}
        {tab === "week" && (
          <Week
            onOpenDay={(d) => {
              setDay(d);
              setTab("today");
            }}
          />
        )}
        {tab === "library" && <Library />}
        {tab === "body" && <Body />}
        {tab === "me" && <Me />}
      </main>
      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-plate" style={{ "--at": at } as CSSProperties}>
          {/* the marker is three plates, and each one follows the one above a little later */}
          <i className="tabbar-marker" aria-hidden="true" />
          <i className="tabbar-marker" aria-hidden="true" />
          <i className="tabbar-marker" aria-hidden="true" />
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className="tab"
              aria-current={tab === id ? "page" : undefined}
              onClick={() => {
                if (id === "today" && tab === "today") setDay(todayKey()); // tapping Today again jumps back to today
                setTab(id);
              }}
            >
              <Icon size={24} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}

export function App() {
  useEffect(() => applyTheme(getThemeChoice()), []);
  return (
    <AppDataProvider>
      <IconCut />
      <StageProvider>
        <Shell />
      </StageProvider>
    </AppDataProvider>
  );
}
