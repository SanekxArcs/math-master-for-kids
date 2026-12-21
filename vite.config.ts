/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

/**
 * Code the child's tablet never runs: the dashboards and the QR reader. Left
 * out of the precache, since an old tablet would download, store and
 * re-download them with every release. They are cached on first use instead.
 */
const ON_DEMAND = /\/src\/(parent\/ParentRoute|admin\/AdminRoute)\.tsx|\/node_modules\/.*\bjsqr\b/;

/**
 * Finds every chunk reachable only through ON_DEMAND. Walking the import graph
 * rather than matching file names also catches chunks the two dashboards share,
 * whatever the bundler decides to call them.
 */
function offlineChunks(): { plugin: Plugin; isOnDemand: (url: string) => boolean } {
  const onDemand = new Set<string>();
  return {
    isOnDemand: (url) => onDemand.has(url),
    plugin: {
      name: "offline-chunks",
      generateBundle(_options, bundle) {
        const chunks = Object.values(bundle).filter((item) => item.type === "chunk");
        const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
        const needed = new Set<string>();
        const visit = (name: string) => {
          const chunk = byName.get(name);
          if (!chunk || needed.has(name)) return;
          needed.add(name);
          for (const css of (chunk as { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss ?? []) needed.add(css);
          chunk.imports.forEach(visit);
          for (const next of chunk.dynamicImports) {
            const id = byName.get(next)?.facadeModuleId?.replaceAll("\\", "/") ?? "";
            if (!ON_DEMAND.test(id)) visit(next);
          }
        };
        for (const chunk of chunks) if (chunk.isEntry) visit(chunk.fileName);
        onDemand.clear();
        for (const chunk of chunks) if (!needed.has(chunk.fileName)) onDemand.add(chunk.fileName);
      },
    },
  };
}

const offline = offlineChunks();

export default defineConfig({
  plugins: [
    offline.plugin,
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Math Master",
        short_name: "Math Master",
        description: "Math practice for kids, with combos, goals and a parent dashboard.",
        theme_color: "#6d28d9",
        background_color: "#faf5ff",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "pwa-512-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // No Vietnamese in the app; its font files would only take up space.
        globIgnores: ["**/node_modules/**/*", "**/nunito-vietnamese-*"],
        // The whole game is kept for offline play; the dashboards are not.
        manifestTransforms: [
          (entries) => ({ manifest: entries.filter((entry) => !offline.isOnDemand(entry.url)), warnings: [] }),
        ],
        runtimeCaching: [
          {
            // File names carry a hash, so a cached copy is never out of date.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/assets/"),
            handler: "CacheFirst",
            options: {
              cacheName: "on-demand-assets",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
        // Recovery also runs in the worker, so it can repair tabs with older app code.
        importScripts: ["/sw-recovery.js"],
        // The Convex websocket must never be intercepted by the service worker;
        // offline durability is handled by the Dexie outbox, not by caching.
        navigateFallbackDenylist: [/^\/api/, /^\/assets\//],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        /**
         * Split so that a deploy re-downloads only what changed.
         *
         * One 730 KiB bundle meant every push to the game re-sent React,
         * Convex and the animation runtime with it. These three barely change
         * between releases, so as their own chunks they stay in the browser
         * cache across deploys. Route modules use automatic splitting: putting
         * them in manual chunks also dragged their shared dependencies into
         * those chunks, forcing the tablet to download both dashboards.
         */
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id))
            return "react";
          if (id.includes("node_modules/convex")) return "convex";
          if (/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return "motion";
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@convex": fileURLToPath(new URL("./convex", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["./src/test-setup.ts"],
  },
});
