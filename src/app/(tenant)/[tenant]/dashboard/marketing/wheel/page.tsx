import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, TenantShell } from "@/components/tenant/tenant-shell";
import { Icon } from "@/components/ui/icon";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { can } from "@/lib/access/ability";
import { requireTenantAccess } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { serverApi } from "@/lib/data/server-api";
import { WheelEditor } from "./editor";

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
      <Link
        href={`${tenantDashboard(cafe.slug).replace(/\/$/, "")}/marketing`}
        className="mb-sm inline-flex items-center gap-xs text-body-sm font-semibold text-primary hover:text-primary-container"
      >
        <Icon name="arrow_back" className="text-icon-md" flipRtl />
        {t("back")}
      </Link>
      <PageHeader title={t("title")} description={t("description")} />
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
