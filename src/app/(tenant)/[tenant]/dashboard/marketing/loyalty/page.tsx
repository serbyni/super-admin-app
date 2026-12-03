import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, TenantShell } from "@/components/tenant/tenant-shell";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { can } from "@/lib/access/ability";
import { requireTenantAccess } from "@/lib/access/server";
import { serverApi } from "@/lib/data/server-api";
import { LoyaltyManager } from "./manager";
import { tenantTrail } from "@/lib/navigation/tenant-trail";

export async function generateMetadata(): Promise<Metadata> {
  await applyOwnerLocale();
  return { title: (await getTranslations("loyalty"))("metaTitle") };
}

async function Loyalty({
  params,
}: {
  params: PageProps<"/[tenant]/dashboard/marketing/loyalty">["params"];
}) {
  const { tenant } = await params;
  const { user, ability } = await requireTenantAccess(tenant, "marketing.read");
  const locale = await applyOwnerLocale();
  const t = await getTranslations("loyalty");
  const api = serverApi();
  const [cafe, loyalty, members, menu] = await Promise.all([
    api.cafes.mine(tenant),
    api.marketing.loyalty(tenant),
    api.marketing.members(tenant),
    // Items for "free item" rewards (members without menu access get none).
    api.menu.get(tenant).catch(() => null),
  ]);
  if (!cafe) notFound();
  const items = (menu?.items ?? [])
    .filter((i) => i.price !== null)
    .map((i) => ({ id: i.id, name: i.name, price: i.price as number }));
  return (
    <TenantShell cafe={cafe} email={user.email} active="marketing">
      <PageHeader
        {...await tenantTrail(cafe.slug, "marketing", { label: t("title") })}
        title={t("title")}
        description={t("description")}
      />
      <LoyaltyManager
        slug={cafe.slug}
        currency={cafe.currency}
        locale={locale}
        loyalty={loyalty}
        members={members}
        items={items}
        canEdit={can(ability, "marketing.edit")}
      />
    </TenantShell>
  );
}

export default function LoyaltyPage({
  params,
}: PageProps<"/[tenant]/dashboard/marketing/loyalty">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Loyalty params={params} />
    </Suspense>
  );
}
