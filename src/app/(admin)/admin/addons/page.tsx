import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminShell, PageHeader } from "@/components/admin/admin-shell";
import { Icon } from "@/components/ui/icon";
import { formatDateTime } from "@/config/locale";
import { requireAdmin } from "@/lib/auth/admin";
import { serverApi } from "@/lib/data/server-api";
import type { AddonRowStatus } from "@/lib/marketing/addons";
import { ADDON_LABEL, AddonAdminButtons, AddonPrices } from "./controls";
import { adminCrumbs } from "@/lib/navigation/breadcrumbs";

export const metadata: Metadata = { title: "Add-ons" };

const TABS = [
  { key: "requested", label: "Requested" },
  { key: "active", label: "Active" },
  { key: "declined", label: "Declined" },
  { key: "ended", label: "Ended" },
  { key: "all", label: "All" },
] as const;

const CHIP: Record<AddonRowStatus, string> = {
  requested: "bg-tertiary-container text-on-tertiary-container",
  active: "bg-success-container text-success",
  declined: "bg-error-container text-on-error-container",
  ended: "bg-surface-container text-on-surface-variant",
};

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/addons">["searchParams"];
}) {
  await requireAdmin();
  const { status: raw } = await searchParams;
  const tab = TABS.find((t) => t.key === raw) ?? TABS[0];
  const api = serverApi();
  const [catalogue, rows] = await Promise.all([
    api.marketing.adminCatalogue(),
    api.marketing.adminRequests(tab.key === "all" ? null : tab.key),
  ]);
  return (
    <div className="flex flex-col gap-xl">
      <section className="flex flex-col gap-sm">
        <h2 className="text-headline-md text-on-surface">Prices</h2>
        <p className="text-body-sm text-on-surface-variant">
          Shown on the pricing page and to owners. Leave the price empty to show “Contact us”.
        </p>
        <AddonPrices addons={catalogue} />
      </section>
      <section className="flex flex-col gap-sm">
        <h2 className="text-headline-md text-on-surface">Cafés</h2>
        <nav aria-label="Status" className="flex flex-wrap gap-xs">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.key === "requested" ? "/admin/addons" : `/admin/addons?status=${t.key}`}
              aria-current={t.key === tab.key ? "page" : undefined}
              className={`rounded-full px-md py-xs text-body-sm font-semibold ${
                t.key === tab.key
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {rows.length === 0 ? (
          <p className="rounded-xl bg-surface-container-lowest p-lg text-on-surface-variant">
            {tab.key === "requested" ? "No pending requests." : "Nothing here."}
          </p>
        ) : (
          <ul className="flex flex-col gap-sm">
            {rows.map((r) => {
              // Only the open row (requested / active) can still be acted on.
              const open = r.status === "requested" || r.status === "active";
              return (
                <li
                  key={r.id}
                  className="flex flex-col gap-sm rounded-xl bg-surface-container-lowest p-lg shadow-sm md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-sm">
                      <span className="text-body-lg font-semibold text-on-surface">
                        {ADDON_LABEL[r.addon]}
                      </span>
                      <span
                        className={`rounded-full px-sm py-xs text-caption font-semibold uppercase ${CHIP[r.status]}`}
                      >
                        {r.status}
                      </span>
                    </p>
                    <p className="text-body-sm text-on-surface-variant">
                      <Link
                        href={`/admin/cafes/${r.cafeSlug}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {r.cafeName}
                      </Link>
                      {r.ownerEmail ? ` · ${r.ownerEmail}` : ""} ·{" "}
                      {formatDateTime(r.requestedAt ?? r.createdAt)}
                      {r.status === "active" && r.endsAt
                        ? ` · until ${formatDateTime(r.endsAt)}`
                        : ""}
                    </p>
                    {r.note ? (
                      <p className="mt-xs text-body-sm text-on-surface">“{r.note}”</p>
                    ) : null}
                    {r.decisionNote ? (
                      <p className="mt-xs flex items-center gap-xs text-caption text-on-surface-variant">
                        <Icon name="reply" className="text-icon-sm" /> {r.decisionNote}
                      </p>
                    ) : null}
                  </div>
                  {open ? (
                    <AddonAdminButtons
                      slug={r.cafeSlug}
                      cafeName={r.cafeName}
                      addon={r.addon}
                      status={r.status as "requested" | "active"}
                      endsAt={r.endsAt}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AddonsPage({ searchParams }: PageProps<"/admin/addons">) {
  return (
    <AdminShell active="/admin/addons">
      <PageHeader
        breadcrumb={adminCrumbs({ label: "Add-ons" })}
        title="Add-ons"
        description="Marketing add-ons (loyalty, lucky wheel, promo codes): prices, owner requests and active cafés. Activate once the owner has paid."
      />
      <Suspense fallback={<div className="min-h-40" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}
