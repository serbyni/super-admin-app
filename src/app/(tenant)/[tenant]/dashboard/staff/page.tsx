import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { KpiTile, StatStrip } from "@/components/stats/charts";
import { PeriodBar } from "@/components/stats/period-bar";
import { PageHeader, TenantShell } from "@/components/tenant/tenant-shell";
import { Icon } from "@/components/ui/icon";
import { formatLocale } from "@/config/locale";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { roleLabel } from "@/lib/access/schema";
import { requireTenantAccess } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { serverApi } from "@/lib/data/server-api";
import { publicEnv } from "@/lib/env";
import { formatPrice } from "@/lib/menu/schema";
import { bestByRole, formatSecs, type MemberStat } from "@/lib/staff/schema";
import { delta, nowMs, resolvePeriod, todayIn } from "@/lib/stats/period";
import { InvitesTab, MembersTab } from "./staff-manager";

export async function generateMetadata(): Promise<Metadata> {
  await applyOwnerLocale();
  return { title: (await getTranslations("staff"))("metaTitle") };
}

/** Weighted average of accept times (by orders accepted). */
function avgAccept(rows: readonly MemberStat[]): number | null {
  const n = rows.reduce((s, r) => s + (r.avgAcceptSecs != null ? r.accepted : 0), 0);
  if (!n) return null;
  return rows.reduce((s, r) => s + (r.avgAcceptSecs ?? 0) * r.accepted, 0) / n;
}

/**
 * Staff (owner): statistics → tabs [Members · Invitations · Statistics] → view. Members and
 * invitations are managed in the client components; statistics are rendered here.
 */
async function StaffPage({
  params,
  searchParams,
}: {
  params: PageProps<"/[tenant]/dashboard/staff">["params"];
  searchParams: PageProps<"/[tenant]/dashboard/staff">["searchParams"];
}) {
  const { tenant } = await params;
  const access = await requireTenantAccess(tenant, "staff.manage");
  const locale = await applyOwnerLocale();
  await connection();
  const [t, tp, tr] = await Promise.all([
    getTranslations("staff"),
    getTranslations("stats"),
    getTranslations("roles"),
  ]);
  const api = serverApi();
  const cafe = await api.cafes.mine(tenant);
  if (!cafe) notFound();
  const sp = await searchParams;
  const view = sp.view === "invites" || sp.view === "stats" ? sp.view : "members";
  const today = todayIn(cafe.timezone);
  const period = resolvePeriod(sp, today, "30d");
  const [staff, roles, shifts, stats] = await Promise.all([
    api.staff.list(tenant),
    api.access.roles(tenant),
    api.access.shifts(tenant),
    api.staff.stats(tenant, period.from, period.to),
  ]);
  const base = `${tenantDashboard(cafe.slug).replace(/\/$/, "")}/staff`;
  const fl = formatLocale(locale);
  const count = new Intl.NumberFormat(fl);
  const role = (r: { roleKey: string | null; roleName: string | null }) =>
    roleLabel({ key: r.roleKey, name: r.roleName }, (k) => tr(`builtin.${k}`));
  const team = staff.members.filter((m) => !m.isOwner);
  const active = team.filter((m) => !m.paused);
  const onShift = active.filter((m) => m.onShift);
  const handled = stats.members.reduce((s, m) => s + m.accepted, 0);
  const avg = avgAccept(stats.members);
  const best = bestByRole(stats.members);
  const now = nowMs();
  const periodQuery = new URLSearchParams(
    Object.entries({ period: sp.period, from: sp.from, to: sp.to }).filter(
      (e): e is [string, string] => typeof e[1] === "string",
    ),
  );
  const tabHref = (v: string) => {
    const q = new URLSearchParams(periodQuery);
    if (v !== "members") q.set("view", v);
    return q.size ? `${base}?${q}` : base;
  };
  const tabs = [
    { key: "members", icon: "group", label: t("tabMembers"), count: team.length },
    { key: "invites", icon: "mail", label: t("tabInvites"), count: staff.invites.length },
    { key: "stats", icon: "leaderboard", label: t("tabStats"), count: null },
  ] as const;
  const ctx = {
    slug: cafe.slug,
    roles,
    shifts,
    siteUrl: publicEnv().NEXT_PUBLIC_SITE_URL,
    locale: cafe.locale === "ar" || cafe.locale === "en" ? cafe.locale : "fr",
  };

  return (
    <TenantShell cafe={cafe} email={access.user.email} active="staff">
      <PageHeader title={t("title")} description={t("description")} />

      <section aria-label={t("tabStats")} className="mb-lg flex flex-col gap-sm">
        <PeriodBar
          period={period}
          today={today}
          base={base}
          locale={locale}
          fallback="30d"
          keep={view === "members" ? {} : { view }}
        />
        <StatStrip>
          <KpiTile
            label={t("kpiMembers")}
            value={count.format(active.length)}
            sub={t("membersCount", { count: team.length })}
          />
          <KpiTile label={t("kpiOnShift")} value={count.format(onShift.length)} />
          <KpiTile
            label={t("kpiHandled")}
            value={count.format(handled)}
            change={delta(handled, stats.previous.accepted)}
            noPrevious={tp("noPrevious")}
            sub={avg != null ? `${t("kpiAvgAccept")} · ${formatSecs(avg)}` : undefined}
          />
          <KpiTile
            label={t("kpiBest")}
            value={best[0]?.name ?? t("kpiBestNone")}
            sub={best[0] ? role(best[0]) : undefined}
          />
        </StatStrip>
      </section>

      <nav
        aria-label={t("title")}
        className="mb-lg flex gap-xs overflow-x-auto border-b border-surface-container-high"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tabHref(tab.key)}
            aria-current={view === tab.key ? "page" : undefined}
            className={`-mb-px inline-flex shrink-0 items-center gap-xs border-b-2 px-md py-sm text-body-sm font-semibold whitespace-nowrap ${
              view === tab.key
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={tab.icon} className="text-icon-md" />
            {tab.label}
            {tab.count !== null ? (
              <span className="rounded-full bg-surface-container px-sm text-caption">
                {tab.count}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>

      {view === "members" ? (
        <MembersTab ctx={ctx} members={staff.members} meId={access.user.id} now={now} />
      ) : view === "invites" ? (
        <InvitesTab ctx={ctx} invites={staff.invites} now={now} />
      ) : (
        <div className="flex flex-col gap-lg">
          {best.length ? (
            <section className="flex flex-col gap-sm">
              <h2 className="text-headline-md text-on-surface">{t("bestByRole")}</h2>
              <ul className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-3">
                {best.map((b) => (
                  <li
                    key={b.userId}
                    className="flex items-center gap-md rounded-xl bg-surface-container-lowest p-md shadow-sm"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary-container text-primary">
                      <Icon name="emoji_events" className="text-icon-xl" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-caption text-on-surface-variant">{role(b)}</span>
                      <span className="block truncate font-semibold text-on-surface">{b.name}</span>
                      <span className="block text-caption text-on-surface-variant">
                        {t("colServed")} {count.format(b.served)} · {t("colAccepted")}{" "}
                        {count.format(b.accepted)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {stats.members.length ? (
            <div className="overflow-x-auto rounded-xl bg-surface-container-lowest shadow-sm">
              <table className="w-full min-w-max text-start text-body-sm">
                <thead className="bg-surface-container-low font-label-sm text-label-sm tracking-wider text-on-surface-variant uppercase">
                  <tr>
                    <th className="px-md py-sm text-start">{t("colMember")}</th>
                    <th className="px-md py-sm text-end">{t("colAccepted")}</th>
                    <th className="px-md py-sm text-end">{t("colServed")}</th>
                    <th className="px-md py-sm text-end">{t("colRevenue")}</th>
                    <th className="px-md py-sm text-end">{t("colAvgAccept")}</th>
                    <th className="px-md py-sm text-end">{t("colDays")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high">
                  {stats.members.map((r) => (
                    <tr key={r.userId}>
                      <td className="px-md py-sm">
                        <span className="block font-semibold text-on-surface">{r.name}</span>
                        <span className="text-caption text-on-surface-variant">
                          {r.removed ? t("removedTag") : role(r)}
                        </span>
                      </td>
                      <td className="px-md py-sm text-end tabular-nums">
                        {count.format(r.accepted)}
                      </td>
                      <td className="px-md py-sm text-end tabular-nums">
                        {count.format(r.served)}
                      </td>
                      <td className="px-md py-sm text-end tabular-nums" dir="ltr">
                        {formatPrice(r.revenue, cafe.currency)}
                      </td>
                      <td className="px-md py-sm text-end tabular-nums">
                        {formatSecs(r.avgAcceptSecs)}
                      </td>
                      <td className="px-md py-sm text-end tabular-nums">
                        {count.format(r.activeDays)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl bg-surface-container-low p-lg text-center text-on-surface-variant">
              {t("noActivity")}
            </p>
          )}
        </div>
      )}
    </TenantShell>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[tenant]/dashboard/staff">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <StaffPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}
