import { tenantDashboard } from "@/lib/auth/routes";

/*
 * Breadcrumb trails. Every in-scope page (admin console, café dashboard, public pages) builds its
 * trail here so they all start the same way. The last item is the current page (no link).
 */

export type BreadcrumbItem = { label: string; href?: string; icon?: string };

/** Café dashboard: "Dashboard › …" (labels already translated by the page). */
export function tenantCrumbs(
  slug: string,
  dashboardLabel: string,
  ...rest: BreadcrumbItem[]
): BreadcrumbItem[] {
  return [{ label: dashboardLabel, href: tenantDashboard(slug), icon: "dashboard" }, ...rest];
}

/** A section of the café dashboard ("/<slug>/dashboard/<section>"). */
export function tenantSection(slug: string, section: string): string {
  return `${tenantDashboard(slug).replace(/\/$/, "")}/${section}`;
}

/** Admin console (English): "Dashboard › …". */
export function adminCrumbs(...rest: BreadcrumbItem[]): BreadcrumbItem[] {
  return [{ label: "Dashboard", href: "/admin", icon: "dashboard" }, ...rest];
}

/** Public pages: "Serbi › …". */
export function publicCrumbs(...rest: BreadcrumbItem[]): BreadcrumbItem[] {
  return [{ label: "Serbi", href: "/", icon: "home" }, ...rest];
}

/** schema.org BreadcrumbList (public pages only), absolute URLs from `site`. */
export function breadcrumbJsonLd(items: BreadcrumbItem[], site: string, currentPath: string) {
  const base = site.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.label,
      item: `${base}${it.href ?? currentPath}`,
    })),
  };
}
