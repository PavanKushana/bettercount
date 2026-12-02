/**
 * vite.config.ts - build + dev server + test settings for the BetterCount app.
 *
 * - react(): compiles our .tsx files.
 * - VitePWA: makes the app installable on the phone and work offline
 *   (it writes a "service worker" that caches the app files).
 * - basicSsl (only when HTTPS=1): the offline mode and "install on the home screen" only work on
 *   https:// pages (or "localhost"). So to try them from the phone over WiFi we need https.
 * - test: settings for Vitest (our unit + component tests).
 * - define: puts the version from package.json into the app (shown in Me > About).
 *
 * This file runs in Node, not in the browser. It is not part of the TypeScript check of src/
 * (that would need the Node type package); Vite reads it directly.
 */
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { VitePWA } from "vite-plugin-pwa";
import { APP } from "./src/lib/app";

const useHttps = process.env.HTTPS === "1";

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "0.1.0"),
  },
  // relative base so the built app also works from a sub-folder (e.g. GitHub Pages or S3)
  base: "./",
  build: {
    // One main file (React, Dexie, GSAP, the food list, the drawings and the 3D figure). It is stored on the phone after the
    // first visit, so its size is fine for an installed app; the limit only stops Vite's warning.
    chunkSizeWarningLimit: 900,
  },
  plugins: [
    react(),
    // the name and description come from src/lib/app.ts, also in index.html
    {
      name: "app-name",
      transformIndexHtml: (html: string) => html.replace("%APP_NAME%", APP.name).replace("%APP_DESCRIPTION%", APP.description),
    },
    ...(useHttps ? [basicSsl()] : []),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/*.png", "icons/*.svg"],
      manifest: {
        name: APP.name,
        short_name: APP.name,
        description: APP.description,
        theme_color: "#b5e7f5",
        background_color: "#b5e7f5",
        display: "standalone",
        orientation: "portrait",
        start_url: "./",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // cache the app itself, so it opens without internet
        globPatterns: ["**/*.{js,css,html,png,svg,woff2,json}"],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
