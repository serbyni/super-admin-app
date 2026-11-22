import { after } from "next/server";
import { Suspense } from "react";
import { OwnerIntl } from "@/i18n/owner-intl";
import { requireTenantAccess } from "@/lib/access/server";
import { serverApi } from "@/lib/data/server-api";

/**
 * (tenant) — /<slug>/… pages of ONE café, for its members (owner: active account; staff: per role and shift). Signed out →
 * /login?next=…; anyone else (other owners, pending owners, admins) → their own home.
 */
async function TenantGate({
  params,
  children,
}: {
  params: LayoutProps<"/[tenant]">["params"];
  children: React.ReactNode;
}) {
  const { tenant } = await params;
  await requireTenantAccess(tenant);
  // "Last seen" on the Staff page (at most one write per 5 minutes, after the response).
  after(
    serverApi()
      .staff.touch(tenant)
      .catch(() => undefined),
  );
  // The owner's dashboard language (Settings → Profile), right-to-left in Arabic.
  return <OwnerIntl>{children}</OwnerIntl>;
}

export default function TenantLayout({ params, children }: LayoutProps<"/[tenant]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <TenantGate params={params}>{children}</TenantGate>
    </Suspense>
  );
}
