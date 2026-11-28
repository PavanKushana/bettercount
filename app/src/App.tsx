/**
 * App.tsx - the frame of the app: shows the Welcome steps on first start, otherwise the 4 tabs
 * (Today, Week, Dishes & foods, Me) with the tab bar at the bottom.
 *
 * There is no router library: 4 screens are just a value in React state.
 */
import { useEffect, useRef, useState } from "react";
import { todayKey } from "./lib/dates";
import { applyTheme, getThemeChoice } from "./lib/theme";
import { AppDataProvider, useAppData } from "./state/AppData";
import { BookIcon, GaugeIcon, UserIcon, WeekIcon } from "./components/Icons";
import { Library } from "./screens/Library";
import { Me } from "./screens/Me";
import { Today } from "./screens/Today";
import { Week } from "./screens/Week";
import { Welcome } from "./screens/Welcome";

type Tab = "today" | "week" | "library" | "me";

const TABS: { id: Tab; label: string; Icon: typeof GaugeIcon }[] = [
  { id: "today", label: "Today", Icon: GaugeIcon },
  { id: "week", label: "Week", Icon: WeekIcon },
  { id: "library", label: "Dishes", Icon: BookIcon },
  { id: "me", label: "Me", Icon: UserIcon },
];

/** Picks the screen to show. */
function Shell() {
  const { loading, profile } = useAppData();
  const [tab, setTab] = useState<Tab>("today");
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

  // Each tab starts at the top of the page, and so does Today right after the welcome steps
  const hasProfile = !!profile;
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab, hasProfile]);

  if (loading) return null; // the database answers within milliseconds; no spinner needed
  if (!profile) return <Welcome />;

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
        {tab === "me" && <Me />}
      </main>
      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-inner">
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
      <Shell />
    </AppDataProvider>
  );
}
