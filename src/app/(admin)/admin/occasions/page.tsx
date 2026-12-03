import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell, PageHeader } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth/admin";
import { serverApi } from "@/lib/data/server-api";
import { adminCrumbs } from "@/lib/navigation/breadcrumbs";
import type { OccasionRule } from "@/lib/occasions/dates";
import { occasionUrl } from "@/lib/occasions/assets";
import { OCCASION_SLOTS, resolveAssets } from "@/lib/occasions/schema";
import {
  AssetTile,
  DeleteWindowButton,
  OccasionEditButton,
  RecomputeButton,
  WindowButton,
} from "./controls";

export const metadata: Metadata = { title: "Occasions" };

const HIJRI_MONTHS = [
  "Muharram",
  "Safar",
  "Rabi al-Awwal",
  "Rabi al-Thani",
  "Jumada al-Ula",
  "Jumada al-Akhira",
  "Rajab",
  "Shaban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qada",
  "Dhu al-Hijja",
];
const ruleText = (r: OccasionRule) =>
  r.type === "hijri"
    ? `${r.day} ${HIJRI_MONTHS[r.month - 1]} · ${r.days} days (Hijri, moves each year)`
    : `${r.from} → ${r.to} every year`;

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fmt = (d: string) => day.format(new Date(`${d}T00:00:00Z`));

async function Content() {
  await requireAdmin();
  const occasions = await serverApi().occasions.adminList();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="flex flex-col gap-lg">
      <div>
        <OccasionEditButton />
      </div>
      {occasions.map((o) => {
        const assets = resolveAssets(o.assets, occasionUrl);
        return (
          <section
            key={o.id}
            aria-labelledby={`occ-${o.key}`}
            className="flex flex-col gap-md rounded-2xl bg-surface-container-low p-lg"
          >
            <header className="flex flex-wrap items-start justify-between gap-md">
              <div className="min-w-0">
                <h2
                  id={`occ-${o.key}`}
                  className="flex flex-wrap items-center gap-sm text-headline-md text-on-surface"
                >
                  {o.name.en ?? o.name.fr}
                  <span className="text-body-sm font-normal text-on-surface-variant">
                    {o.name.fr} · <span dir="rtl">{o.name.ar}</span>
                  </span>
                  <span
                    className={`rounded-full px-sm py-xs text-caption font-semibold uppercase ${o.isActive ? "bg-success-container text-success" : "bg-surface-container text-on-surface-variant"}`}
                  >
                    {o.isActive ? "active" : "off"}
                  </span>
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  {ruleText(o.rule)} · owners told {o.noticeDays} days before · priority{" "}
                  {o.priority}
                </p>
                <p className="text-body-sm text-on-surface">“{o.greeting.en ?? o.greeting.fr}”</p>
              </div>
              <OccasionEditButton occasion={o} />
            </header>

            <div className="flex flex-col gap-sm">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <h3 className="text-body-lg font-semibold text-on-surface">Periods</h3>
                <div className="flex flex-wrap gap-xs">
                  <RecomputeButton occasionKey={o.key} rule={o.rule} />
                  <WindowButton occasionKey={o.key} />
                </div>
              </div>
              {o.windows.length ? (
                <ul className="flex flex-col divide-y divide-outline-variant rounded-xl bg-surface-container-lowest">
                  {o.windows.map((w) => {
                    const status =
                      w.endsOn < today ? "over" : w.startsOn > today ? "upcoming" : "live";
                    return (
                      <li key={w.id} className="flex flex-wrap items-center gap-sm px-md py-sm">
                        <span className="min-w-48 font-semibold text-on-surface">
                          {fmt(w.startsOn)} → {fmt(w.endsOn)}
                        </span>
                        <span
                          className={`rounded-full px-sm py-xs text-caption font-semibold ${status === "live" ? "bg-success-container text-success" : status === "upcoming" ? "bg-tertiary-container text-on-tertiary-container" : "bg-surface-container text-on-surface-variant"}`}
                        >
                          {status}
                        </span>
                        {w.adjusted ? (
                          <span className="text-caption text-on-surface-variant">
                            moved by hand
                          </span>
                        ) : null}
                        <span className="text-caption text-on-surface-variant">
                          {w.announced
                            ? "owners told"
                            : status === "over"
                              ? ""
                              : "not announced yet ·"}{" "}
                          {w.cafes} café
                          {w.cafes === 1 ? "" : "s"} on
                        </span>
                        <span className="ms-auto flex gap-xs">
                          <WindowButton occasionKey={o.key} window={w} />
                          <DeleteWindowButton
                            id={w.id}
                            label={`the period of ${fmt(w.startsOn)}`}
                          />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-body-sm text-on-surface-variant">No period yet.</p>
              )}
            </div>

            <div className="flex flex-col gap-sm">
              <h3 className="text-body-lg font-semibold text-on-surface">Files</h3>
              <ul className="grid gap-sm sm:grid-cols-2 lg:grid-cols-4">
                {OCCASION_SLOTS.map((slot) => (
                  <AssetTile
                    key={slot}
                    occasionKey={o.key}
                    slot={slot}
                    asset={assets[slot] ?? null}
                  />
                ))}
              </ul>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function OccasionsPage() {
  return (
    <AdminShell active="/admin/occasions">
      <PageHeader
        breadcrumb={adminCrumbs({ label: "Occasions" })}
        title="Occasions"
        description="Seasonal decorations cafés can switch on (Ramadan, Eid, Christmas, summer…): dates per year, files, greetings. Owners are told before each period starts."
      />
      <Suspense fallback={<div className="min-h-40" />}>
        <Content />
      </Suspense>
    </AdminShell>
  );
}
