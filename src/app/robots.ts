import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env";

/** Public pages only; the dashboards, admin console, invitations and auth flows stay out. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  // Built per request: the site URL is an environment value (absent in CI builds).
  await connection();
  const site = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/about", "/contact", "/privacy", "/terms", "/dpa"],
      disallow: ["/admin", "/*/dashboard", "/join/", "/auth/", "/api/", "/onboarding", "/pending"],
    },
    sitemap: `${site}/sitemap.xml`,
  };
}
