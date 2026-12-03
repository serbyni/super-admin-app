import { describe, expect, it } from "vitest";
import {
  adminCrumbs,
  breadcrumbJsonLd,
  publicCrumbs,
  tenantCrumbs,
  tenantSection,
} from "./breadcrumbs";

describe("breadcrumbs", () => {
  it("starts café dashboard trails at the dashboard", () => {
    const c = tenantCrumbs(
      "lune",
      "Tableau de bord",
      { label: "Marketing", href: tenantSection("lune", "marketing") },
      { label: "Codes promo" },
    );
    expect(c.map((x) => x.href)).toEqual([
      "/lune/dashboard",
      "/lune/dashboard/marketing",
      undefined,
    ]);
    expect(c[0].icon).toBe("dashboard");
  });

  it("starts admin trails at the admin dashboard", () => {
    expect(adminCrumbs({ label: "Cafés", href: "/admin/cafes" }, { label: "Lune" })[0]).toEqual({
      label: "Dashboard",
      href: "/admin",
      icon: "dashboard",
    });
  });

  it("describes public trails for search engines", () => {
    const ld = breadcrumbJsonLd(
      publicCrumbs({ label: "Privacy" }),
      "https://serbi.me/",
      "/privacy",
    );
    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Serbi", item: "https://serbi.me/" },
      { "@type": "ListItem", position: 2, name: "Privacy", item: "https://serbi.me/privacy" },
    ]);
  });
});
