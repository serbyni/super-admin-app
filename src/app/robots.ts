import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

/** Public pages only; the dashboards, admin console, invitations and auth flows stay out. */
export default function robots(): MetadataRoute.Robots {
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
