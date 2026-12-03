import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, TenantShell } from "@/components/tenant/tenant-shell";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { can } from "@/lib/access/ability";
import { requireTenantAccess } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { serverApi } from "@/lib/data/server-api";
import { AddonCards } from "./addon-cards";
import { tenantTrail } from "@/lib/navigation/tenant-trail";

export async function generateMetadata(): Promise<Metadata> {
  await applyOwnerLocale();
  return { title: (await getTranslations("marketing"))("metaTitle") };
}

async function Marketing({
  params,
}: {
  params: PageProps<"/[tenant]/dashboard/marketing">["params"];
}) {
  const { tenant } = await params;
  const { user, ability } = await requireTenantAccess(tenant, "marketing.read");
  const locale = await applyOwnerLocale();
  const t = await getTranslations("marketing");
  const api = serverApi();
  const [cafe, addons] = await Promise.all([api.cafes.mine(tenant), api.marketing.mine(tenant)]);
  if (!cafe) notFound();
  return (
    <TenantShell cafe={cafe} email={user.email} active="marketing">
      <PageHeader
        {...await tenantTrail(cafe.slug, "marketing")}
        title={t("title")}
        description={t("description")}
      />
      <AddonCards
        slug={cafe.slug}
        addons={addons}
        // Add-ons are paid services: only the owner may ask for one.
        canRequest={can(ability, "staff.manage")}
        setUp={{
          promo: `${tenantDashboard(cafe.slug).replace(/\/$/, "")}/marketing/promo`,
          loyalty: `${tenantDashboard(cafe.slug).replace(/\/$/, "")}/marketing/loyalty`,
          wheel: `${tenantDashboard(cafe.slug).replace(/\/$/, "")}/marketing/wheel`,
        }}
        locale={locale}
      />
    </TenantShell>
  );
}

export default function MarketingPage({ params }: PageProps<"/[tenant]/dashboard/marketing">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Marketing params={params} />
    </Suspense>
  );
}
