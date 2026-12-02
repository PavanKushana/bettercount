/**
 * main.tsx - the start of the app: loads the styles (and with them the fonts), registers the offline helper
 * (service worker), and puts <App /> into the page's <div id="root">.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/stage.css";
import "./styles/controls.css";
import "./styles/parts.css";
import "./styles/start.css";
import "./styles/today.css";
import "./styles/week.css";
import "./styles/foods.css";
import "./styles/body.css";
import { App } from "./App";

// The service worker keeps a copy of the app on the phone, so it opens without internet.
// "immediate" + autoUpdate (vite.config.ts): a new version is picked up on the next start.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
