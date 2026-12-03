import "server-only";
import { getTranslations } from "next-intl/server";
import { tenantCrumbs, tenantSection, type BreadcrumbItem } from "./breadcrumbs";

/** Sidebar sections (labels in the "nav" namespace, pages at /<slug>/dashboard/<section>). */
type Section = "website" | "menu" | "tables" | "orders" | "marketing" | "staff" | "settings";

/**
 * Props for PageHeader on a café dashboard page: the trail "Dashboard › …" in the owner's
 * language. A section name links to its page unless it is the last step.
 */
export async function tenantTrail(
  slug: string,
  ...steps: (Section | BreadcrumbItem)[]
): Promise<{ breadcrumb: BreadcrumbItem[]; breadcrumbLabel: string }> {
  const [tb, tn] = await Promise.all([getTranslations("breadcrumb"), getTranslations("nav")]);
  const items = steps.map((s, i): BreadcrumbItem => {
    if (typeof s !== "string") return s;
    const last = i === steps.length - 1;
    return { label: tn(s), href: last ? undefined : tenantSection(slug, s) };
  });
  return {
    breadcrumb: tenantCrumbs(slug, tb("dashboard"), ...items),
    breadcrumbLabel: tb("label"),
  };
}
