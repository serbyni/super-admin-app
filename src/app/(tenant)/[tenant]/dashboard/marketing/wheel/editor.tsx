"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { TextField } from "@/components/auth/fields";
import { WheelSvg } from "@/components/marketing/wheel-svg";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { formatLocale } from "@/config/locale";
import { useMsg } from "@/i18n/use-msg";
import { formatPrice } from "@/lib/menu/schema";
import {
  chances,
  SLICE_KINDS,
  toRow,
  WHEEL_MAX,
  WHEEL_MIN,
  type MyWheel,
  type SliceRow,
} from "@/lib/marketing/wheel";
import { saveWheelAction } from "./actions";

const CARD = "flex flex-col gap-md rounded-xl bg-surface-container-lowest p-lg shadow-sm";
const INPUT =
  "rounded-lg border border-outline-variant bg-transparent px-sm py-xs text-body-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-60";
const COLORS: [string, string][] = [
  ["var(--color-primary)", "var(--color-on-primary)"],
  ["var(--color-primary-container)", "var(--color-on-primary-container)"],
  ["var(--color-secondary-container)", "var(--color-on-secondary-container)"],
];

/** Lucky wheel settings: when customers spin, the slices and their odds, a live preview. */
export function WheelEditor({
  slug,
  currency,
  locale,
  wheel,
  items,
  canEdit,
}: {
  slug: string;
  currency: string;
  locale: string;
  wheel: MyWheel;
  items: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const t = useTranslations("wheel");
  const m = useMsg();
  const toast = useToast();
  const [pending, start] = useTransition();
  const uid = useId();
  const editable = canEdit && wheel.active;
  const cfg = wheel.config;
  const [enabled, setEnabled] = useState(cfg.enabled);
  const [afterOrder, setAfterOrder] = useState(cfg.afterOrder);
  const [daily, setDaily] = useState(cfg.daily);
  const [pointsSpin, setPointsSpin] = useState(cfg.pointsCost !== null);
  const [pointsCost, setPointsCost] = useState(
    cfg.pointsCost === null ? "50" : String(cfg.pointsCost),
  );
  const [prizeDays, setPrizeDays] = useState(String(cfg.prizeDays));
  const [rows, setRows] = useState<SliceRow[]>(() =>
    cfg.slices.length
      ? cfg.slices.map(toRow)
      : [
          { label: t("defaults.tenOff"), kind: "percent", value: "10", itemId: "", weight: "10" },
          { label: t("defaults.tryAgain"), kind: "nothing", value: "", itemId: "", weight: "30" },
          { label: t("defaults.fiveOff"), kind: "percent", value: "5", itemId: "", weight: "20" },
          { label: t("defaults.tryAgain"), kind: "nothing", value: "", itemId: "", weight: "20" },
          {
            label: t("defaults.oneOff", { currency }),
            kind: "fixed",
            value: "1",
            itemId: "",
            weight: "20",
          },
        ],
  );
  const [error, setError] = useState<string | null>(null);
  const odds = chances(rows.map((r) => ({ weight: Number(r.weight) || 0 })));
  const n = new Intl.NumberFormat(formatLocale(locale));
  const set = (i: number, patch: Partial<SliceRow>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const out = [...rs];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });

  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveWheelAction(slug, {
        enabled,
        afterOrder,
        daily,
        pointsSpin,
        pointsCost,
        prizeDays,
        slices: rows,
      });
      if (!r.ok) {
        setError(r.message ? m(r.message) : t(`errors.${r.error}` as Parameters<typeof t>[0]));
        return;
      }
      toast.show({ variant: "success", title: t("saved") });
    });

  const stats = [
    ["spins", n.format(wheel.stats.spins)],
    ["week", n.format(wheel.stats.week)],
    ["prizesWon", n.format(wheel.stats.prizesWon)],
    ["vouchersUsed", n.format(wheel.stats.vouchersUsed)],
    ["discountGiven", formatPrice(wheel.stats.discountGiven, currency)],
  ] as const;

  return (
    <div className="flex flex-col gap-lg">
      {!wheel.active ? (
        <p className="flex items-start gap-sm rounded-xl bg-tertiary-container p-md text-body-sm text-on-tertiary-container">
          <Icon name="info" className="text-icon-lg" />
          {t("inactive")}
        </p>
      ) : null}
      <ul className="grid grid-cols-2 gap-sm md:grid-cols-5">
        {stats.map(([k, v]) => (
          <li key={k} className="rounded-xl bg-surface-container-lowest p-md shadow-sm">
            <p className="text-caption text-on-surface-variant">{t(`stats.${k}`)}</p>
            <p className="text-headline-md text-on-surface tabular-nums">{v}</p>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-lg lg:grid-cols-3">
        <section className={`${CARD} lg:col-span-2`}>
          <h2 className="flex items-center gap-sm text-headline-md text-on-surface">
            <Icon name="casino" className="text-icon-xl text-primary" /> {t("rules.title")}
          </h2>
          <fieldset disabled={!editable} className="flex flex-col gap-sm">
            {(
              [
                ["enabled", enabled, setEnabled],
                ["afterOrder", afterOrder, setAfterOrder],
                ["daily", daily, setDaily],
              ] as const
            ).map(([k, v, setV]) => (
              <label key={k} className="flex items-center gap-sm text-body-sm text-on-surface">
                <input
                  type="checkbox"
                  role="switch"
                  checked={v}
                  onChange={(e) => setV(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                {t(`rules.${k}`)}
              </label>
            ))}
            <label className="flex flex-wrap items-center gap-sm text-body-sm text-on-surface">
              <input
                type="checkbox"
                role="switch"
                checked={pointsSpin}
                onChange={(e) => setPointsSpin(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              {t("rules.pointsSpin")}
              {pointsSpin ? (
                <span className="flex items-center gap-xs">
                  <input
                    aria-label={t("rules.pointsCost")}
                    inputMode="numeric"
                    value={pointsCost}
                    onChange={(e) => setPointsCost(e.target.value)}
                    className={`${INPUT} w-24`}
                  />
                  <span className="text-on-surface-variant">{t("rules.pointsCost")}</span>
                </span>
              ) : null}
            </label>
            {pointsSpin && !wheel.loyalty ? (
              <p className="text-caption text-error">{t("rules.pointsNeedsLoyalty")}</p>
            ) : null}
            <div className="max-w-48">
              <TextField
                id={`${uid}-days`}
                label={t("rules.prizeDays")}
                inputMode="numeric"
                value={prizeDays}
                onChange={(e) => setPrizeDays(e.target.value)}
              />
            </div>
            <p className="flex items-center gap-xs text-caption text-on-surface-variant">
              <Icon name="mail" className="text-icon-sm" /> {t("rules.signIn")}
            </p>
          </fieldset>

          <h2 className="mt-sm flex items-center gap-sm text-headline-md text-on-surface">
            <Icon name="donut_large" className="text-icon-xl text-primary" /> {t("slices.title")}
          </h2>
          <p className="text-body-sm text-on-surface-variant">{t("slices.hint")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-body-sm">
              <thead className="text-caption text-on-surface-variant">
                <tr>
                  <th className="px-xs py-xs text-start font-semibold">{t("slices.label")}</th>
                  <th className="px-xs py-xs text-start font-semibold">{t("slices.kind")}</th>
                  <th className="px-xs py-xs text-start font-semibold">{t("slices.value")}</th>
                  <th className="px-xs py-xs text-end font-semibold">{t("slices.weight")}</th>
                  <th className="px-xs py-xs text-end font-semibold">{t("slices.chance")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-surface-container-high">
                    <td className="px-xs py-xs">
                      <input
                        aria-label={`${t("slices.label")} ${i + 1}`}
                        maxLength={30}
                        disabled={!editable}
                        value={r.label}
                        onChange={(e) => set(i, { label: e.target.value })}
                        className={`${INPUT} w-full`}
                        dir="auto"
                      />
                    </td>
                    <td className="px-xs py-xs">
                      <select
                        aria-label={`${t("slices.kind")} ${i + 1}`}
                        disabled={!editable}
                        value={r.kind}
                        onChange={(e) => set(i, { kind: e.target.value as SliceRow["kind"] })}
                        className={`${INPUT} w-full`}
                      >
                        {SLICE_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {t(`slices.kinds.${k}`)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-xs py-xs">
                      {r.kind === "free_item" ? (
                        <select
                          aria-label={`${t("slices.item")} ${i + 1}`}
                          disabled={!editable}
                          value={r.itemId}
                          onChange={(e) => set(i, { itemId: e.target.value })}
                          className={`${INPUT} w-full`}
                        >
                          <option value="">{t("slices.itemPick")}</option>
                          {items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name}
                            </option>
                          ))}
                        </select>
                      ) : r.kind === "nothing" ? (
                        <span className="text-on-surface-variant">—</span>
                      ) : (
                        <span className="flex items-center gap-xs">
                          <input
                            aria-label={`${t("slices.value")} ${i + 1}`}
                            inputMode="decimal"
                            disabled={!editable}
                            value={r.value}
                            onChange={(e) => set(i, { value: e.target.value })}
                            className={`${INPUT} w-20`}
                          />
                          <span className="text-caption text-on-surface-variant">
                            {r.kind === "percent" ? "%" : r.kind === "fixed" ? currency : "pts"}
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="px-xs py-xs text-end">
                      <input
                        aria-label={`${t("slices.weight")} ${i + 1}`}
                        inputMode="numeric"
                        disabled={!editable}
                        value={r.weight}
                        onChange={(e) => set(i, { weight: e.target.value })}
                        className={`${INPUT} w-20 text-end`}
                      />
                    </td>
                    <td className="px-xs py-xs text-end font-semibold tabular-nums">
                      {n.format(odds[i])} %
                    </td>
                    <td className="px-xs py-xs">
                      {editable ? (
                        <span className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => move(i, -1)}
                            disabled={i === 0}
                            aria-label={t("slices.up")}
                            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-container disabled:opacity-30"
                          >
                            <Icon name="arrow_upward" className="text-icon-md" />
                          </button>
                          <button
                            type="button"
                            onClick={() => move(i, 1)}
                            disabled={i === rows.length - 1}
                            aria-label={t("slices.down")}
                            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-container disabled:opacity-30"
                          >
                            <Icon name="arrow_downward" className="text-icon-md" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                            disabled={rows.length <= WHEEL_MIN}
                            aria-label={t("slices.remove", { label: r.label })}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-error hover:bg-error-container disabled:opacity-30"
                          >
                            <Icon name="delete" className="text-icon-md" />
                          </button>
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable && rows.length < WHEEL_MAX ? (
            <button
              type="button"
              onClick={() =>
                setRows((rs) => [
                  ...rs,
                  {
                    label: t("defaults.tryAgain"),
                    kind: "nothing",
                    value: "",
                    itemId: "",
                    weight: "10",
                  },
                ])
              }
              className="inline-flex w-fit items-center gap-xs rounded-xl border border-outline-variant px-md py-sm text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container"
            >
              <Icon name="add" className="text-icon-md" /> {t("slices.add")}
            </button>
          ) : null}
          {error ? (
            <p
              role="alert"
              className="rounded-xl bg-error-container p-sm text-body-sm text-on-error-container"
            >
              {error}
            </p>
          ) : null}
          {editable ? (
            <button
              type="button"
              disabled={pending}
              onClick={save}
              className="inline-flex w-fit items-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
            >
              {pending ? (
                <Icon name="progress_activity" className="animate-spin text-icon-md" />
              ) : (
                <Icon name="check" className="text-icon-md" />
              )}
              {t("save")}
            </button>
          ) : null}
        </section>

        <section className={`${CARD} items-center`}>
          <h2 className="self-start text-headline-md text-on-surface">{t("preview")}</h2>
          <div className="relative w-full max-w-72">
            <WheelSvg labels={rows.map((r) => r.label)} colors={COLORS} className="w-full" />
            <Icon
              name="arrow_drop_down"
              className="absolute -top-sm left-1/2 -translate-x-1/2 text-icon-3xl text-on-surface"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
