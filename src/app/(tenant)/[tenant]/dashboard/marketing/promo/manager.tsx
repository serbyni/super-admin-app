"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { SelectField, TextAreaField, TextField } from "@/components/auth/fields";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { formatLocale } from "@/config/locale";
import { useMsg } from "@/i18n/use-msg";
import {
  dayOf,
  generatePromoCode,
  promoState,
  PROMO_KINDS,
  type PromoCode,
  type PromoForm,
  type PromoState,
} from "@/lib/marketing/promo";
import { formatPrice } from "@/lib/menu/schema";
import { deletePromoAction, savePromoAction } from "./actions";

const CHIP: Record<PromoState, string> = {
  active: "bg-success-container text-success",
  paused: "bg-surface-container text-on-surface-variant",
  scheduled: "bg-tertiary-container text-on-tertiary-container",
  expired: "bg-surface-container text-on-surface-variant",
  used_up: "bg-error-container text-on-error-container",
};

type Item = { id: string; name: string; price: number };

const emptyForm = (): PromoForm => ({
  code: generatePromoCode(),
  kind: "percent",
  value: "10",
  maxDiscount: "",
  itemId: "",
  minSubtotal: "",
  startsOn: "",
  endsOn: "",
  maxUses: "",
  maxPerCustomer: "",
  isActive: true,
  note: "",
});

const str = (n: number | null) => (n === null ? "" : String(n));

/** Promo codes of the café: list with results, create / edit / pause / delete. */
export function PromoManager({
  slug,
  currency,
  timezone,
  locale,
  active,
  codes,
  items,
  canEdit,
}: {
  slug: string;
  currency: string;
  timezone: string;
  locale: string;
  active: boolean;
  codes: PromoCode[];
  items: Item[];
  canEdit: boolean;
}) {
  const t = useTranslations("promo");
  const m = useMsg();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<{ id: string | null; form: PromoForm } | null>(null);
  const [error, setError] = useState<{ field?: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<PromoCode | null>(null);
  const uid = useId();
  const day = new Intl.DateTimeFormat(formatLocale(locale), {
    dateStyle: "medium",
    timeZone: timezone,
  });
  const money = (n: number) => formatPrice(n, currency);
  const editable = canEdit && active;

  const offer = (p: PromoCode) =>
    p.kind === "percent"
      ? p.maxDiscount
        ? t("offer.percentMax", { value: p.value, max: money(p.maxDiscount) })
        : t("offer.percent", { value: p.value })
      : p.kind === "fixed"
        ? t("offer.fixed", { amount: money(p.value) })
        : p.itemName
          ? t("offer.free_item", { item: p.itemName })
          : t("offer.free_itemNone");

  const limits = (p: PromoCode) =>
    [
      p.minSubtotal > 0 ? t("limits.min", { amount: money(p.minSubtotal) }) : null,
      p.startsAt ? t("limits.from", { date: day.format(new Date(p.startsAt)) }) : null,
      p.endsAt ? t("limits.until", { date: day.format(new Date(Date.parse(p.endsAt) - 1)) }) : null,
      p.maxUses !== null
        ? t("limits.uses", { uses: p.uses, max: p.maxUses })
        : t("limits.usesNoMax", { uses: p.uses }),
      p.maxPerCustomer !== null ? t("limits.perCustomer", { n: p.maxPerCustomer }) : null,
    ].filter((x): x is string => x !== null);

  const open = (p: PromoCode | null) => {
    setError(null);
    setEditing(
      p
        ? {
            id: p.id,
            form: {
              code: p.code,
              kind: p.kind,
              value: p.kind === "free_item" ? "" : str(p.value),
              maxDiscount: str(p.maxDiscount),
              itemId: p.itemId ?? "",
              minSubtotal: p.minSubtotal > 0 ? str(p.minSubtotal) : "",
              startsOn: dayOf(p.startsAt, timezone),
              endsOn: dayOf(p.endsAt, timezone, true),
              maxUses: str(p.maxUses),
              maxPerCustomer: str(p.maxPerCustomer),
              isActive: p.isActive,
              note: p.note,
            },
          }
        : { id: null, form: emptyForm() },
    );
  };
  const set = <K extends keyof PromoForm>(k: K, v: PromoForm[K]) =>
    setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));

  const save = (id: string | null, form: PromoForm, close = true) =>
    start(async () => {
      setError(null);
      const r = await savePromoAction(slug, id, form);
      if (!r.ok) {
        const text = r.message ? m(r.message) : t(`errors.${r.error}` as Parameters<typeof t>[0]);
        if (close) setError({ field: r.field, text });
        else toast.show({ variant: "error", title: text });
        return;
      }
      toast.show({ variant: "success", title: t("saved") });
      if (close) setEditing(null);
    });

  const toggle = (p: PromoCode) =>
    save(
      p.id,
      {
        code: p.code,
        kind: p.kind,
        value: p.kind === "free_item" ? "" : str(p.value),
        maxDiscount: str(p.maxDiscount),
        itemId: p.itemId ?? "",
        minSubtotal: p.minSubtotal > 0 ? str(p.minSubtotal) : "",
        startsOn: dayOf(p.startsAt, timezone),
        endsOn: dayOf(p.endsAt, timezone, true),
        maxUses: str(p.maxUses),
        maxPerCustomer: str(p.maxPerCustomer),
        isActive: !p.isActive,
        note: p.note,
      },
      false,
    );

  const remove = () =>
    start(async () => {
      if (!deleting) return;
      const r = await deletePromoAction(slug, deleting.id);
      toast.show({
        variant: r.ok ? "success" : "error",
        title: r.ok ? t("deleted") : r.message ? m(r.message) : t("errors.generic"),
      });
      if (r.ok) setDeleting(null);
    });

  const f = editing?.form;
  const err = (field: string) => (error?.field === field ? error.text : undefined);

  return (
    <div className="flex flex-col gap-md">
      {!active ? (
        <p className="flex items-start gap-sm rounded-xl bg-tertiary-container p-md text-body-sm text-on-tertiary-container">
          <Icon name="info" className="text-icon-lg" />
          {t("inactive")}
        </p>
      ) : null}
      {editable ? (
        <button
          type="button"
          onClick={() => open(null)}
          className="inline-flex w-fit items-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary hover:bg-primary-container"
        >
          <Icon name="add" className="text-icon-lg" /> {t("new")}
        </button>
      ) : null}

      {codes.length === 0 ? (
        <p className="rounded-xl bg-surface-container-lowest p-lg text-on-surface-variant shadow-sm">
          {t("empty")}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-md lg:grid-cols-2">
          {codes.map((p) => {
            const state = promoState(p);
            return (
              <li
                key={p.id}
                className="flex flex-col gap-sm rounded-xl bg-surface-container-lowest p-lg shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <span
                    className="rounded-lg bg-surface-container px-sm py-xs font-mono text-body-lg font-bold tracking-wider text-on-surface"
                    dir="ltr"
                  >
                    {p.code}
                  </span>
                  <span
                    className={`rounded-full px-sm py-xs text-caption font-semibold uppercase ${CHIP[state]}`}
                  >
                    {t(`state.${state}`)}
                  </span>
                </div>
                <p className="text-headline-md text-primary">{offer(p)}</p>
                <ul className="flex flex-wrap gap-xs">
                  {limits(p).map((l) => (
                    <li
                      key={l}
                      className="rounded-full bg-surface-container-low px-sm py-xs text-caption text-on-surface-variant"
                    >
                      {l}
                    </li>
                  ))}
                </ul>
                <p className="flex items-center gap-xs text-body-sm text-on-surface">
                  <Icon name="insights" className="text-icon-md text-primary" />
                  {t("results", {
                    orders: p.orders,
                    discount: money(p.discountTotal),
                  })}
                </p>
                {p.note ? (
                  <p className="text-caption text-on-surface-variant" dir="auto">
                    {p.note}
                  </p>
                ) : null}
                {editable ? (
                  <div className="mt-auto flex flex-wrap gap-xs border-t border-surface-container-high pt-sm">
                    <button
                      type="button"
                      onClick={() => open(p)}
                      className="inline-flex items-center gap-xs rounded-lg px-sm py-xs text-body-sm font-semibold text-primary hover:bg-surface-container"
                    >
                      <Icon name="edit" className="text-icon-md" /> {t("edit")}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggle(p)}
                      className="inline-flex items-center gap-xs rounded-lg px-sm py-xs text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-60"
                    >
                      <Icon name={p.isActive ? "pause" : "play_arrow"} className="text-icon-md" />
                      {p.isActive ? t("pause") : t("resume")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(p)}
                      className="ms-auto inline-flex items-center gap-xs rounded-lg px-sm py-xs text-body-sm font-semibold text-error hover:bg-error-container"
                    >
                      <Icon name="delete" className="text-icon-md" /> {t("delete")}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        dismissible={!pending}
        icon="confirmation_number"
        title={editing?.id ? t("editTitle", { code: f?.code ?? "" }) : t("newTitle")}
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setEditing(null)}
              className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
            >
              {t("form.cancel")}
            </button>
            <button
              type="button"
              disabled={pending || !editing}
              onClick={() => editing && save(editing.id, editing.form)}
              className="inline-flex items-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary disabled:opacity-60"
            >
              {pending ? (
                <Icon name="progress_activity" className="animate-spin text-icon-lg" />
              ) : null}
              {t("form.save")}
            </button>
          </>
        }
      >
        {f ? (
          <div className="flex flex-col gap-md">
            <div className="flex items-start gap-sm">
              <div className="flex-1">
                <TextField
                  id={`${uid}-code`}
                  label={t("form.code")}
                  value={f.code}
                  maxLength={20}
                  dir="ltr"
                  autoCapitalize="characters"
                  onChange={(e) => set("code", e.target.value.toUpperCase())}
                  hint={t("form.codeHint")}
                  error={err("code")}
                />
              </div>
              <button
                type="button"
                onClick={() => set("code", generatePromoCode())}
                className="mt-xs inline-flex items-center gap-xs rounded-xl border border-outline-variant px-md py-sm text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container"
              >
                <Icon name="casino" className="text-icon-md" /> {t("form.generate")}
              </button>
            </div>
            <fieldset className="flex flex-col gap-xs">
              <legend className="mb-xs text-body-sm font-semibold text-on-surface">
                {t("form.kind")}
              </legend>
              <div className="grid grid-cols-3 gap-xs">
                {PROMO_KINDS.map((k) => (
                  <label
                    key={k}
                    className={`flex cursor-pointer items-center justify-center rounded-xl border px-sm py-sm text-center text-body-sm font-semibold ${f.kind === k ? "border-primary bg-primary-container text-on-primary-container" : "border-outline-variant text-on-surface-variant hover:bg-surface-container"}`}
                  >
                    <input
                      type="radio"
                      name={`${uid}-kind`}
                      value={k}
                      checked={f.kind === k}
                      onChange={() => set("kind", k)}
                      className="sr-only"
                    />
                    {t(`form.kinds.${k}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            {f.kind === "percent" ? (
              <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                <TextField
                  id={`${uid}-value`}
                  label={t("form.percent")}
                  inputMode="numeric"
                  value={f.value}
                  onChange={(e) => set("value", e.target.value)}
                  error={err("value")}
                />
                <TextField
                  id={`${uid}-max`}
                  label={t("form.maxDiscount", { currency })}
                  inputMode="decimal"
                  value={f.maxDiscount}
                  onChange={(e) => set("maxDiscount", e.target.value)}
                  error={err("maxDiscount")}
                />
              </div>
            ) : f.kind === "fixed" ? (
              <TextField
                id={`${uid}-value`}
                label={t("form.amount", { currency })}
                inputMode="decimal"
                value={f.value}
                onChange={(e) => set("value", e.target.value)}
                error={err("value")}
              />
            ) : items.length ? (
              <SelectField
                id={`${uid}-item`}
                label={t("form.item")}
                icon="restaurant"
                placeholder={t("form.itemPick")}
                value={f.itemId}
                onChange={(e) => set("itemId", e.target.value)}
                options={items.map((i) => ({
                  value: i.id,
                  label: `${i.name} · ${money(i.price)}`,
                }))}
                error={err("itemId") ?? undefined}
              />
            ) : (
              <p className="text-body-sm text-error">{t("form.noItems")}</p>
            )}
            {f.kind === "free_item" && items.length ? (
              <p className="-mt-sm text-caption text-on-surface-variant">{t("form.itemHint")}</p>
            ) : null}
            <TextField
              id={`${uid}-min`}
              label={t("form.minSubtotal", { currency })}
              inputMode="decimal"
              value={f.minSubtotal}
              onChange={(e) => set("minSubtotal", e.target.value)}
            />
            <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
              <TextField
                id={`${uid}-starts`}
                type="date"
                label={t("form.startsOn")}
                value={f.startsOn}
                onChange={(e) => set("startsOn", e.target.value)}
              />
              <TextField
                id={`${uid}-ends`}
                type="date"
                label={t("form.endsOn")}
                value={f.endsOn}
                onChange={(e) => set("endsOn", e.target.value)}
                error={err("endsOn")}
              />
            </div>
            <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
              <TextField
                id={`${uid}-uses`}
                label={t("form.maxUses")}
                inputMode="numeric"
                value={f.maxUses}
                onChange={(e) => set("maxUses", e.target.value)}
              />
              <TextField
                id={`${uid}-per`}
                label={t("form.maxPerCustomer")}
                inputMode="numeric"
                value={f.maxPerCustomer}
                onChange={(e) => set("maxPerCustomer", e.target.value)}
                hint={t("form.perCustomerHint")}
              />
            </div>
            <TextAreaField
              id={`${uid}-note`}
              label={t("form.note")}
              rows={2}
              maxLength={200}
              value={f.note}
              onChange={(e) => set("note", e.target.value)}
            />
            <label className="flex items-center gap-sm text-body-sm text-on-surface">
              <input
                type="checkbox"
                role="switch"
                checked={f.isActive}
                onChange={(e) => set("isActive", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              {t("form.active")}
            </label>
            {error && !error.field ? (
              <p
                role="alert"
                className="rounded-xl bg-error-container p-sm text-body-sm text-on-error-container"
              >
                {error.text}
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        dismissible={!pending}
        tone="danger"
        icon="delete"
        title={t("deleteTitle", { code: deleting?.code ?? "" })}
        description={t("deleteBody")}
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setDeleting(null)}
              className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
            >
              {t("form.cancel")}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={remove}
              className="inline-flex items-center gap-xs rounded-xl bg-error px-lg py-sm font-semibold text-on-error disabled:opacity-60"
            >
              {t("delete")}
            </button>
          </>
        }
      />
    </div>
  );
}
