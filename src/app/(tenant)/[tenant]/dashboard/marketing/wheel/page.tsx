import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, TenantShell } from "@/components/tenant/tenant-shell";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { can } from "@/lib/access/ability";
import { requireTenantAccess } from "@/lib/access/server";
import { serverApi } from "@/lib/data/server-api";
import { WheelEditor } from "./editor";
import { tenantTrail } from "@/lib/navigation/tenant-trail";

export async function generateMetadata(): Promise<Metadata> {
  await applyOwnerLocale();
  return { title: (await getTranslations("wheel"))("metaTitle") };
}

async function Wheel({
  params,
}: {
  params: PageProps<"/[tenant]/dashboard/marketing/wheel">["params"];
}) {
  const { tenant } = await params;
  const { user, ability } = await requireTenantAccess(tenant, "marketing.read");
  const locale = await applyOwnerLocale();
  const t = await getTranslations("wheel");
  const api = serverApi();
  const [cafe, wheel, menu] = await Promise.all([
    api.cafes.mine(tenant),
    api.marketing.wheel(tenant),
    api.menu.get(tenant).catch(() => null),
  ]);
  if (!cafe) notFound();
  const items = (menu?.items ?? [])
    .filter((i) => i.price !== null)
    .map((i) => ({ id: i.id, name: i.name }));
  return (
    <TenantShell cafe={cafe} email={user.email} active="marketing">
      <PageHeader
        {...await tenantTrail(cafe.slug, "marketing", { label: t("title") })}
        title={t("title")}
        description={t("description")}
      />
      <WheelEditor
        slug={cafe.slug}
        currency={cafe.currency}
        locale={locale}
        wheel={wheel}
        items={items}
        canEdit={can(ability, "marketing.edit")}
      />
    </TenantShell>
  );
}

export default function WheelPage({ params }: PageProps<"/[tenant]/dashboard/marketing/wheel">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Wheel params={params} />
    </Suspense>
  );
}
