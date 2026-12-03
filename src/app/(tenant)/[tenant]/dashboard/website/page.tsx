import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CafePageLink } from "@/components/cafe/cafe-page-link";
import { PageHeader, TenantShell } from "@/components/tenant/tenant-shell";
import { requireTenantAccess } from "@/lib/access/server";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { cafePalette } from "@/lib/cafes/theme";
import { serverApi } from "@/lib/data/server-api";
import { tenantDashboard } from "@/lib/auth/routes";
import { formatPrice } from "@/lib/menu/schema";
import { SPECIALTIES_MAX, defaultWebsite, withAllSections } from "@/lib/website/schema";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { WebsiteEditor } from "./editor";
import { OccasionMode } from "./occasion-mode";
import { tenantTrail } from "@/lib/navigation/tenant-trail";

export async function generateMetadata(): Promise<Metadata> {
  await applyOwnerLocale();
  return { title: (await getTranslations("website"))("metaTitle") };
}

/** Site | Occasion switch (kept in the URL so notifications can open the Occasion mode). */
async function ModeSwitch({
  base,
  mode,
  fresh,
}: {
  base: string;
  mode: "site" | "occasion";
  /** Occasions open now that are not switched on yet. */
  fresh: number;
}) {
  const t = await getTranslations("occasions");
  const tab = (on: boolean) =>
    `inline-flex items-center gap-xs rounded-full px-md py-sm text-body-md font-semibold ${
      on
        ? "bg-primary text-on-primary"
        : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
    }`;
  return (
    <nav aria-label={t("modeLabel")} className="mb-lg flex flex-wrap gap-xs">
      <Link
        href={base}
        aria-current={mode === "site" ? "page" : undefined}
        className={tab(mode === "site")}
      >
        <Icon name="web" className="text-icon-md" /> {t("modeSite")}
      </Link>
      <Link
        href={`${base}?mode=occasion`}
        aria-current={mode === "occasion" ? "page" : undefined}
        className={tab(mode === "occasion")}
      >
        <Icon name="celebration" className="text-icon-md" /> {t("modeOccasion")}
        {fresh ? (
          <span className="rounded-full bg-error px-xs text-caption font-bold text-on-error">
            {t("newCount", { count: fresh })}
          </span>
        ) : null}
      </Link>
    </nav>
  );
}

async function Website({
  params,
  searchParams,
}: {
  params: PageProps<"/[tenant]/dashboard/website">["params"];
  searchParams: PageProps<"/[tenant]/dashboard/website">["searchParams"];
}) {
  const { tenant } = await params;
  const query = await searchParams;
  const mode = query.mode === "occasion" ? "occasion" : "site";
  const { user } = await requireTenantAccess(tenant, "website.read");
  await applyOwnerLocale();
  const t = await getTranslations("website");
  const api = serverApi();
  const cafe = await api.cafes.mine(tenant);
  if (!cafe) notFound();
  const [site, menu, langs, occasions] = await Promise.all([
    api.website.get(tenant),
    api.menu.get(tenant),
    api.languages.mine(tenant),
    api.occasions.mine(tenant),
  ]);
  const base = `${tenantDashboard(cafe.slug).replace(/\/$/, "")}/website`;
  const contact = {
    address: [cafe.address, cafe.city].filter(Boolean).join(", ") || null,
    phone: cafe.phone
      ? (parsePhoneNumberFromString(cafe.phone)?.formatInternational() ?? cafe.phone)
      : null,
    hours: cafe.openingHours,
  };
  const visibleCats = new Set(menu.categories.filter((c) => c.isVisible).map((c) => c.id));
  // Same rule as the café site: featured, visible, priced, in a visible category.
  const featured = menu.items
    .filter((i) => i.isFeatured && i.isVisible && i.price !== null && visibleCats.has(i.categoryId))
    .slice(0, SPECIALTIES_MAX)
    .map((i) => ({
      id: i.id,
      name: i.name,
      price: formatPrice(i.price!, cafe.currency),
      image: i.image,
    }));

  return (
    <TenantShell cafe={cafe} email={user.email} active="website">
      <PageHeader
        {...await tenantTrail(cafe.slug, "website")}
        title={t("title")}
        description={t("description")}
        actions={<CafePageLink slug={cafe.slug} />}
      />
      <ModeSwitch base={base} mode={mode} fresh={occasions.filter((o) => !o.enabled).length} />
      {mode === "occasion" ? (
        <OccasionMode
          slug={cafe.slug}
          cafeName={cafe.name}
          palette={cafePalette(cafe.seed)}
          contact={contact}
          website={withAllSections(site.published ?? site.draft ?? defaultWebsite(cafe))}
          featured={featured}
          menu={{
            categories: menu.categories
              .filter((c) => c.isVisible)
              .map((c) => ({
                id: c.id,
                name: c.name,
                icon: c.icon,
                items: menu.items
                  .filter((i) => i.categoryId === c.id && i.isVisible && i.price !== null)
                  .map((i) => ({
                    id: i.id,
                    name: i.name,
                    description: i.description,
                    price: formatPrice(i.price!, cafe.currency),
                    image: i.image,
                  })),
              })),
          }}
          occasions={occasions}
          initialId={typeof query.occasion === "string" ? query.occasion : null}
          previewLabels={{
            headline: t("previewHeadline"),
            viewMenu: t("previewViewMenu"),
            steps: t("previewSteps").split("|"),
            days: t("days").split("|"),
            closed: t("closed"),
            hours: t("hoursTitle"),
            today: t("previewToday"),
            popular: t("previewPopular"),
          }}
        />
      ) : (
        <WebsiteEditor
          slug={cafe.slug}
          cafeId={cafe.id}
          cafeName={cafe.name}
          palette={cafePalette(cafe.seed)}
          contact={contact}
          hoursHref={`${tenantDashboard(cafe.slug).replace(/\/$/, "")}/settings?tab=hours`}
          initial={withAllSections(site.draft ?? site.published ?? defaultWebsite(cafe))}
          published={site.published ? withAllSections(site.published) : null}
          publishedAt={site.publishedAt}
          featured={featured}
          menuHref={`${tenantDashboard(cafe.slug).replace(/\/$/, "")}/menu`}
          languages={{ main: langs.main, others: langs.offered.filter((l) => l !== langs.main) }}
        />
      )}
    </TenantShell>
  );
}

export default function WebsitePage({
  params,
  searchParams,
}: PageProps<"/[tenant]/dashboard/website">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Website params={params} searchParams={searchParams} />
    </Suspense>
  );
}
