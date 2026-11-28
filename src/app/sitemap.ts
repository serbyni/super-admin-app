import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env";

export const PUBLIC_PAGES = ["/", "/about", "/contact", "/privacy", "/terms", "/dpa"] as const;

/** Public pages of the platform (café sites are served by cafe-app). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Built per request: the site URL is an environment value (absent in CI builds).
  await connection();
  const site = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return PUBLIC_PAGES.map((p) => ({
    url: `${site}${p === "/" ? "/" : p}`,
    changeFrequency: p === "/" ? "weekly" : "monthly",
    priority: p === "/" ? 1 : 0.5,
  }));
}
