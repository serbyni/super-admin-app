import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Keep Next's default metadata streaming. Do NOT set htmlLimitedBots: /.*/ — with Cache
  // Components, blocking metadata that reads the language cookie (generateMetadata) breaks the
  // static shell of "/" ("did not produce a static shell" invariant). Crawlers in Next's list
  // (Google, Bing, Facebook, WhatsApp, X…) still get metadata in <head>.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Owner-side translations (EN/FR/AR): src/i18n/request.ts.
export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
