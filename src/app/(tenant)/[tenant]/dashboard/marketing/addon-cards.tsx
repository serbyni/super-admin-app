"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { TextAreaField } from "@/components/auth/fields";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatLocale } from "@/config/locale";
import { useMsg } from "@/i18n/use-msg";
import { ADDON_ICON, ADDON_POINTS, type AddonKey, type CafeAddon } from "@/lib/marketing/addons";
import { cancelAddonRequestAction, requestAddonAction } from "./actions";

const CHIP = {
  active: "bg-success-container text-success",
  requested: "bg-tertiary-container text-on-tertiary-container",
  off: "bg-surface-container text-on-surface-variant",
} as const;

/** One card per marketing add-on: what it does, its price, its state and what the owner can do. */
export function AddonCards({
  slug,
  addons,
  canRequest,
  setUp,
  locale,
}: {
  slug: string;
  addons: CafeAddon[];
  canRequest: boolean;
  /** Settings page of each add-on that has one already. */
  setUp: Partial<Record<AddonKey, string>>;
  locale: string;
}) {
  const t = useTranslations("marketing");
  const m = useMsg();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState<AddonKey | null>(null);
  const [note, setNote] = useState("");
  const noteId = useId();

  const price = (a: CafeAddon) =>
    a.price !== null && a.currency
      ? t("price", {
          price: new Intl.NumberFormat(formatLocale(locale), {
            style: "currency",
            currency: a.currency,
            maximumFractionDigits: 3,
          }).format(a.price),
        })
      : t("priceOnRequest");

  const send = () =>
    start(async () => {
      if (!asking) return;
      const r = await requestAddonAction(slug, asking, note);
      toast.show({ variant: r.ok ? "success" : "error", title: m(r.message) });
      if (r.ok) {
        setAsking(null);
        setNote("");
      }
    });
  const cancel = (key: AddonKey) =>
    start(async () => {
      const r = await cancelAddonRequestAction(slug, key);
      toast.show({ variant: r.ok ? "success" : "error", title: m(r.message) });
    });

  return (
    <>
      <ul className="grid grid-cols-1 gap-md lg:grid-cols-3">
        {addons.map((a) => {
          const state = a.status ?? "off";
          return (
            <li
              key={a.key}
              className={`flex flex-col gap-md rounded-xl bg-surface-container-lowest p-lg shadow-sm ${state === "active" ? "ring-2 ring-primary" : ""}`}
            >
              <div className="flex items-start justify-between gap-sm">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                  <Icon name={ADDON_ICON[a.key]} className="text-icon-xl" />
                </span>
                <span
                  className={`rounded-full px-sm py-xs text-caption font-semibold uppercase ${CHIP[state]}`}
                >
                  {t(`status.${state}`)}
                </span>
              </div>
              <div className="flex flex-col gap-xs">
                <h2 className="text-headline-md text-on-surface">{t(`addons.${a.key}.name`)}</h2>
                <p className="text-body-sm text-on-surface-variant">{t(`addons.${a.key}.pitch`)}</p>
              </div>
              <ul className="flex flex-1 flex-col gap-xs">
                {ADDON_POINTS[a.key].map((p) => (
                  <li key={p} className="flex items-start gap-xs text-body-sm text-on-surface">
                    <Icon name="check" className="text-icon-md text-success" />
                    {t(`addons.${a.key}.points.${p}` as Parameters<typeof t>[0])}
                  </li>
                ))}
              </ul>
              <p className="text-body-lg font-semibold text-primary">{price(a)}</p>

              {state === "active" ? (
                <p className="text-body-sm text-on-surface-variant">
                  {a.endsAt
                    ? t("activeUntil", { date: formatDateTime(a.endsAt, locale) })
                    : t("status.active")}
                </p>
              ) : null}
              {state === "requested" ? (
                <p className="text-body-sm text-on-surface-variant">
                  {t("requestedOn", { date: formatDateTime(a.requestedAt, locale) })}
                </p>
              ) : null}
              {state === "off" && a.last ? (
                <div className="rounded-lg bg-surface-container-low p-sm text-body-sm text-on-surface-variant">
                  <p>
                    {t(a.last.status === "declined" ? "declined" : "ended", {
                      date: formatDateTime(a.last.at, locale),
                    })}
                  </p>
                  {a.last.note ? <p>{t("decisionNote", { note: a.last.note })}</p> : null}
                </div>
              ) : null}

              {state === "active" && setUp[a.key] ? (
                <Link
                  href={setUp[a.key] as string}
                  className="inline-flex items-center justify-center gap-xs rounded-xl bg-primary px-md py-sm font-semibold text-on-primary hover:bg-primary-container"
                >
                  <Icon name="tune" className="text-icon-md" /> {t("setUp")}
                </Link>
              ) : state === "active" ? (
                <button
                  type="button"
                  disabled
                  title={t("soon")}
                  className="inline-flex items-center justify-center gap-xs rounded-xl bg-primary px-md py-sm font-semibold text-on-primary disabled:opacity-60"
                >
                  <Icon name="tune" className="text-icon-md" /> {t("setUp")}
                  <span className="sr-only"> — {t("soon")}</span>
                </button>
              ) : state === "requested" ? (
                canRequest ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => cancel(a.key)}
                    className="inline-flex items-center justify-center gap-xs rounded-xl border border-outline-variant px-md py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-60"
                  >
                    <Icon name="close" className="text-icon-md" /> {t("cancelRequest")}
                  </button>
                ) : null
              ) : canRequest && a.available ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setAsking(a.key)}
                  className="inline-flex items-center justify-center gap-xs rounded-xl bg-primary px-md py-sm font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                >
                  <Icon name="campaign" className="text-icon-md" />
                  {a.last ? t("requestAgain") : t("request")}
                </button>
              ) : !canRequest ? (
                <p className="text-caption text-on-surface-variant">{t("ownerOnly")}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Dialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        dismissible={!pending}
        icon={asking ? ADDON_ICON[asking] : "campaign"}
        title={asking ? t("requestTitle", { addon: t(`addons.${asking}.name`) }) : ""}
        description={t("requestBody")}
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setAsking(null)}
              className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={send}
              className="inline-flex items-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary disabled:opacity-60"
            >
              {pending ? (
                <Icon name="progress_activity" className="animate-spin text-icon-lg" />
              ) : null}
              {t("send")}
            </button>
          </>
        }
      >
        <TextAreaField
          id={noteId}
          label={t("noteLabel")}
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Dialog>
    </>
  );
}
