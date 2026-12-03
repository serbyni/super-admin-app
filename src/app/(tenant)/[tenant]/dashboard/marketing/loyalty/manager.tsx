"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { SelectField, TextField } from "@/components/auth/fields";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatLocale } from "@/config/locale";
import { useMsg } from "@/i18n/use-msg";
import {
  pointsFor,
  type Member,
  type MyLoyalty,
  type ProgramForm,
  type Reward,
  type RewardForm,
} from "@/lib/marketing/loyalty";
import { PROMO_KINDS } from "@/lib/marketing/promo";
import { formatPrice } from "@/lib/menu/schema";
import {
  adjustPointsAction,
  deleteRewardAction,
  saveProgramAction,
  saveRewardAction,
  searchMembersAction,
  type LoyaltyResult,
} from "./actions";

type Item = { id: string; name: string; price: number };

const CARD = "flex flex-col gap-md rounded-xl bg-surface-container-lowest p-lg shadow-sm";
const BTN_PRIMARY =
  "inline-flex w-fit items-center gap-xs rounded-xl bg-primary px-lg py-sm font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60";
const BTN_GHOST =
  "rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50";

const rewardForm = (r: Reward | null): RewardForm => ({
  name: r?.name ?? "",
  nameEn: r?.i18n.en?.name ?? "",
  nameFr: r?.i18n.fr?.name ?? "",
  nameAr: r?.i18n.ar?.name ?? "",
  costPoints: r ? String(r.costPoints) : "50",
  kind: r?.kind ?? "free_item",
  value: r && r.kind !== "free_item" ? String(r.value) : "",
  maxDiscount: r?.maxDiscount != null ? String(r.maxDiscount) : "",
  itemId: r?.itemId ?? "",
  isActive: r?.isActive ?? true,
});

/** Loyalty page: totals, program settings, rewards and members. */
export function LoyaltyManager({
  slug,
  currency,
  locale,
  loyalty,
  members: initialMembers,
  items,
  canEdit,
}: {
  slug: string;
  currency: string;
  locale: string;
  loyalty: MyLoyalty;
  members: Member[];
  items: Item[];
  canEdit: boolean;
}) {
  const t = useTranslations("loyalty");
  const tp = useTranslations("promo");
  const m = useMsg();
  const toast = useToast();
  const [pending, start] = useTransition();
  const uid = useId();
  const editable = canEdit && loyalty.active;
  const n = new Intl.NumberFormat(formatLocale(locale));
  const money = (v: number) => formatPrice(v, currency);

  const errorText = (r: Extract<LoyaltyResult, { ok: false }>) =>
    r.message ? m(r.message) : t(`errors.${r.error}` as Parameters<typeof t>[0]);

  /* Program */
  const [program, setProgram] = useState<ProgramForm>({
    enabled: loyalty.program.enabled,
    pointsPerUnit: String(loyalty.program.pointsPerUnit),
    welcomePoints: String(loyalty.program.welcomePoints),
  });
  const [programError, setProgramError] = useState<{ field?: string; text: string } | null>(null);
  const perUnit = Number(program.pointsPerUnit.replace(",", "."));
  const saveProgram = () =>
    start(async () => {
      setProgramError(null);
      const r = await saveProgramAction(slug, program);
      if (!r.ok) {
        setProgramError({ field: r.field, text: errorText(r) });
        return;
      }
      toast.show({ variant: "success", title: t("program.saved") });
    });

  /* Rewards */
  const [editing, setEditing] = useState<{ id: string | null; form: RewardForm } | null>(null);
  const [rewardError, setRewardError] = useState<{ field?: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<Reward | null>(null);
  const setR = <K extends keyof RewardForm>(k: K, v: RewardForm[K]) =>
    setEditing((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));
  const saveReward = () =>
    start(async () => {
      if (!editing) return;
      setRewardError(null);
      const r = await saveRewardAction(slug, editing.id, editing.form);
      if (!r.ok) {
        setRewardError({ field: r.field, text: errorText(r) });
        return;
      }
      toast.show({ variant: "success", title: t("rewards.saved") });
      setEditing(null);
    });
  const removeReward = () =>
    start(async () => {
      if (!deleting) return;
      const r = await deleteRewardAction(slug, deleting.id);
      toast.show({
        variant: r.ok ? "success" : "error",
        title: r.ok ? t("rewards.deleted") : errorText(r),
      });
      if (r.ok) setDeleting(null);
    });
  const offer = (r: Reward) =>
    r.kind === "percent"
      ? r.maxDiscount
        ? tp("offer.percentMax", { value: r.value, max: money(r.maxDiscount) })
        : tp("offer.percent", { value: r.value })
      : r.kind === "fixed"
        ? tp("offer.fixed", { amount: money(r.value) })
        : r.itemName
          ? tp("offer.free_item", { item: r.itemName })
          : tp("offer.free_itemNone");

  /* Members */
  const [members, setMembers] = useState(initialMembers);
  const [q, setQ] = useState("");
  const [adjusting, setAdjusting] = useState<Member | null>(null);
  const [adjust, setAdjust] = useState({ delta: "", note: "" });
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const search = (value: string) =>
    start(async () => {
      setMembers(await searchMembersAction(slug, value));
    });
  const saveAdjust = () =>
    start(async () => {
      if (!adjusting) return;
      setAdjustError(null);
      const r = await adjustPointsAction(slug, adjusting.customerId, adjust);
      if (!r.ok) {
        setAdjustError(errorText(r));
        return;
      }
      toast.show({ variant: "success", title: t("members.adjusted") });
      setAdjusting(null);
      setMembers(await searchMembersAction(slug, q));
    });

  const stats = [
    ["members", loyalty.stats.members],
    ["earned", loyalty.stats.earned],
    ["redeemed", loyalty.stats.redeemed],
    ["outstanding", loyalty.stats.outstanding],
    ["vouchersUsed", loyalty.stats.vouchersUsed],
  ] as const;

  return (
    <div className="flex flex-col gap-lg">
      {!loyalty.active ? (
        <p className="flex items-start gap-sm rounded-xl bg-tertiary-container p-md text-body-sm text-on-tertiary-container">
          <Icon name="info" className="text-icon-lg" />
          {t("inactive")}
        </p>
      ) : null}

      <ul className="grid grid-cols-2 gap-sm md:grid-cols-5">
        {stats.map(([k, v]) => (
          <li key={k} className="rounded-xl bg-surface-container-lowest p-md shadow-sm">
            <p className="text-caption text-on-surface-variant">{t(`stats.${k}`)}</p>
            <p className="text-headline-md text-on-surface tabular-nums">{n.format(v)}</p>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-lg lg:grid-cols-2">
        <section className={CARD}>
          <h2 className="flex items-center gap-sm text-headline-md text-on-surface">
            <Icon name="loyalty" className="text-icon-xl text-primary" /> {t("program.title")}
          </h2>
          <label className="flex items-center gap-sm text-body-sm text-on-surface">
            <input
              type="checkbox"
              role="switch"
              checked={program.enabled}
              disabled={!editable}
              onChange={(e) => setProgram((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 accent-primary"
            />
            {t("program.enabled")}
          </label>
          <TextField
            id={`${uid}-ppu`}
            label={t("program.pointsPerUnit", { currency })}
            inputMode="decimal"
            disabled={!editable}
            value={program.pointsPerUnit}
            onChange={(e) => setProgram((p) => ({ ...p, pointsPerUnit: e.target.value }))}
            hint={t("program.pointsPerUnitHint", { currency })}
            error={programError?.field === "pointsPerUnit" ? programError.text : undefined}
          />
          <TextField
            id={`${uid}-welcome`}
            label={t("program.welcomePoints")}
            inputMode="numeric"
            disabled={!editable}
            value={program.welcomePoints}
            onChange={(e) => setProgram((p) => ({ ...p, welcomePoints: e.target.value }))}
            hint={t("program.welcomeHint")}
            error={programError?.field === "welcomePoints" ? programError.text : undefined}
          />
          {Number.isFinite(perUnit) && perUnit > 0 ? (
            <p className="flex items-center gap-xs text-body-sm text-on-surface-variant">
              <Icon name="calculate" className="text-icon-md" />
              {t("program.example", { amount: money(20), points: pointsFor(20, perUnit) })}
            </p>
          ) : null}
          {programError && !programError.field ? (
            <p role="alert" className="text-body-sm text-error">
              {programError.text}
            </p>
          ) : null}
          {editable ? (
            <button type="button" disabled={pending} onClick={saveProgram} className={BTN_PRIMARY}>
              <Icon name="check" className="text-icon-md" /> {t("program.save")}
            </button>
          ) : null}
        </section>

        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <h2 className="flex items-center gap-sm text-headline-md text-on-surface">
              <Icon name="redeem" className="text-icon-xl text-primary" /> {t("rewards.title")}
            </h2>
            {editable ? (
              <button
                type="button"
                onClick={() => {
                  setRewardError(null);
                  setEditing({ id: null, form: rewardForm(null) });
                }}
                className={BTN_PRIMARY}
              >
                <Icon name="add" className="text-icon-md" /> {t("rewards.new")}
              </button>
            ) : null}
          </div>
          {loyalty.rewards.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">{t("rewards.empty")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-surface-container-high">
              {loyalty.rewards.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-sm py-sm">
                  <span className="rounded-full bg-primary-container px-sm py-xs text-body-sm font-bold text-on-primary-container tabular-nums">
                    {t("rewards.cost", { points: n.format(r.costPoints) })}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-on-surface" dir="auto">
                      {r.name}
                      {!r.isActive ? (
                        <span className="ms-xs rounded-full bg-surface-container px-xs text-caption text-on-surface-variant">
                          {t("rewards.off")}
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-caption text-on-surface-variant">
                      {offer(r)} · {t("rewards.redeemed", { n: r.redeemed, used: r.used })}
                    </span>
                  </span>
                  {editable ? (
                    <span className="flex gap-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setRewardError(null);
                          setEditing({ id: r.id, form: rewardForm(r) });
                        }}
                        aria-label={`${t("rewards.edit")} — ${r.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-primary hover:bg-surface-container"
                      >
                        <Icon name="edit" className="text-icon-md" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(r)}
                        aria-label={`${t("rewards.delete")} — ${r.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-error hover:bg-error-container"
                      >
                        <Icon name="delete" className="text-icon-md" />
                      </button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-sm">
          <h2 className="flex items-center gap-sm text-headline-md text-on-surface">
            <Icon name="group" className="text-icon-xl text-primary" /> {t("members.title")}
          </h2>
          <label className="flex items-center gap-xs rounded-xl border border-outline-variant px-sm">
            <Icon name="search" className="text-icon-md text-on-surface-variant" />
            <span className="sr-only">{t("members.search")}</span>
            <input
              type="search"
              value={q}
              placeholder={t("members.search")}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search(q)}
              onBlur={() => search(q)}
              className="w-56 bg-transparent py-xs text-body-sm text-on-surface focus:outline-none"
              dir="ltr"
            />
          </label>
        </div>
        {members.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">{t("members.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-body-sm">
              <thead className="text-caption text-on-surface-variant">
                <tr className="border-b border-surface-container-high">
                  <th className="px-sm py-xs text-start font-semibold">E-mail</th>
                  <th className="px-sm py-xs text-end font-semibold">{t("members.points")}</th>
                  <th className="px-sm py-xs text-end font-semibold">{t("members.lifetime")}</th>
                  <th className="px-sm py-xs text-end font-semibold">{t("members.orders")}</th>
                  <th className="px-sm py-xs text-end font-semibold">{t("members.spent")}</th>
                  <th className="px-sm py-xs text-start font-semibold">{t("members.lastSeen")}</th>
                  {editable ? <th className="px-sm py-xs" /> : null}
                </tr>
              </thead>
              <tbody>
                {members.map((mb) => (
                  <tr key={mb.customerId} className="border-b border-surface-container-high">
                    <td className="px-sm py-sm text-on-surface" dir="ltr">
                      {mb.email}
                    </td>
                    <td className="px-sm py-sm text-end font-bold tabular-nums">
                      {n.format(mb.points)}
                    </td>
                    <td className="px-sm py-sm text-end tabular-nums">{n.format(mb.lifetime)}</td>
                    <td className="px-sm py-sm text-end tabular-nums">{n.format(mb.orders)}</td>
                    <td className="px-sm py-sm text-end tabular-nums" dir="ltr">
                      {money(mb.spent)}
                    </td>
                    <td className="px-sm py-sm text-on-surface-variant">
                      {formatDateTime(mb.lastSeenAt, locale)}
                    </td>
                    {editable ? (
                      <td className="px-sm py-sm text-end">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustError(null);
                            setAdjust({ delta: "", note: "" });
                            setAdjusting(mb);
                          }}
                          className="inline-flex items-center gap-xs rounded-lg px-sm py-xs font-semibold text-primary hover:bg-surface-container"
                        >
                          <Icon name="exposure" className="text-icon-md" /> {t("members.adjust")}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        dismissible={!pending}
        icon="redeem"
        title={
          editing?.id ? t("rewards.editTitle", { name: editing.form.name }) : t("rewards.newTitle")
        }
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setEditing(null)}
              className={BTN_GHOST}
            >
              {tp("form.cancel")}
            </button>
            <button type="button" disabled={pending} onClick={saveReward} className={BTN_PRIMARY}>
              {tp("form.save")}
            </button>
          </>
        }
      >
        {editing ? (
          <div className="flex flex-col gap-md">
            <TextField
              id={`${uid}-name`}
              label={t("rewards.name")}
              maxLength={60}
              value={editing.form.name}
              onChange={(e) => setR("name", e.target.value)}
              error={rewardError?.field === "name" ? rewardError.text : undefined}
              dir="auto"
            />
            <details className="rounded-xl border border-outline-variant p-sm">
              <summary className="cursor-pointer text-body-sm font-semibold text-on-surface-variant">
                {t("rewards.translations")}
              </summary>
              <div className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-3">
                {(["nameFr", "nameEn", "nameAr"] as const).map((k) => (
                  <TextField
                    key={k}
                    id={`${uid}-${k}`}
                    label={t(`rewards.${k}`)}
                    maxLength={60}
                    value={editing.form[k]}
                    onChange={(e) => setR(k, e.target.value)}
                    dir={k === "nameAr" ? "rtl" : "ltr"}
                  />
                ))}
              </div>
            </details>
            <TextField
              id={`${uid}-cost`}
              label={t("rewards.costPoints")}
              inputMode="numeric"
              value={editing.form.costPoints}
              onChange={(e) => setR("costPoints", e.target.value)}
              error={rewardError?.field === "costPoints" ? rewardError.text : undefined}
            />
            <fieldset className="flex flex-col gap-xs">
              <legend className="mb-xs text-body-sm font-semibold text-on-surface">
                {tp("form.kind")}
              </legend>
              <div className="grid grid-cols-3 gap-xs">
                {PROMO_KINDS.map((k) => (
                  <label
                    key={k}
                    className={`flex cursor-pointer items-center justify-center rounded-xl border px-sm py-sm text-center text-body-sm font-semibold ${editing.form.kind === k ? "border-primary bg-primary-container text-on-primary-container" : "border-outline-variant text-on-surface-variant hover:bg-surface-container"}`}
                  >
                    <input
                      type="radio"
                      name={`${uid}-kind`}
                      checked={editing.form.kind === k}
                      onChange={() => setR("kind", k)}
                      className="sr-only"
                    />
                    {tp(`form.kinds.${k}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            {editing.form.kind === "percent" ? (
              <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                <TextField
                  id={`${uid}-value`}
                  label={tp("form.percent")}
                  inputMode="numeric"
                  value={editing.form.value}
                  onChange={(e) => setR("value", e.target.value)}
                  error={rewardError?.field === "value" ? rewardError.text : undefined}
                />
                <TextField
                  id={`${uid}-max`}
                  label={tp("form.maxDiscount", { currency })}
                  inputMode="decimal"
                  value={editing.form.maxDiscount}
                  onChange={(e) => setR("maxDiscount", e.target.value)}
                  error={rewardError?.field === "maxDiscount" ? rewardError.text : undefined}
                />
              </div>
            ) : editing.form.kind === "fixed" ? (
              <TextField
                id={`${uid}-value`}
                label={tp("form.amount", { currency })}
                inputMode="decimal"
                value={editing.form.value}
                onChange={(e) => setR("value", e.target.value)}
                error={rewardError?.field === "value" ? rewardError.text : undefined}
              />
            ) : items.length ? (
              <SelectField
                id={`${uid}-item`}
                label={tp("form.item")}
                icon="restaurant"
                placeholder={tp("form.itemPick")}
                value={editing.form.itemId}
                onChange={(e) => setR("itemId", e.target.value)}
                options={items.map((i) => ({
                  value: i.id,
                  label: `${i.name} · ${money(i.price)}`,
                }))}
                error={rewardError?.field === "itemId" ? rewardError.text : undefined}
              />
            ) : (
              <p className="text-body-sm text-error">{tp("form.noItems")}</p>
            )}
            <label className="flex items-center gap-sm text-body-sm text-on-surface">
              <input
                type="checkbox"
                role="switch"
                checked={editing.form.isActive}
                onChange={(e) => setR("isActive", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              {t("rewards.active")}
            </label>
            {rewardError && !rewardError.field ? (
              <p role="alert" className="text-body-sm text-error">
                {rewardError.text}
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
        title={t("rewards.deleteTitle", { name: deleting?.name ?? "" })}
        description={t("rewards.deleteBody")}
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setDeleting(null)}
              className={BTN_GHOST}
            >
              {tp("form.cancel")}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={removeReward}
              className="inline-flex items-center gap-xs rounded-xl bg-error px-lg py-sm font-semibold text-on-error disabled:opacity-60"
            >
              {t("rewards.delete")}
            </button>
          </>
        }
      />

      <Dialog
        open={adjusting !== null}
        onClose={() => setAdjusting(null)}
        dismissible={!pending}
        icon="exposure"
        title={t("members.adjustTitle", { email: adjusting?.email ?? "" })}
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setAdjusting(null)}
              className={BTN_GHOST}
            >
              {tp("form.cancel")}
            </button>
            <button type="button" disabled={pending} onClick={saveAdjust} className={BTN_PRIMARY}>
              {tp("form.save")}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-md">
          <TextField
            id={`${uid}-delta`}
            label={t("members.delta")}
            inputMode="numeric"
            value={adjust.delta}
            onChange={(e) => setAdjust((a) => ({ ...a, delta: e.target.value }))}
            error={adjustError ?? undefined}
          />
          <TextField
            id={`${uid}-note`}
            label={t("members.note")}
            maxLength={200}
            value={adjust.note}
            onChange={(e) => setAdjust((a) => ({ ...a, note: e.target.value }))}
          />
        </div>
      </Dialog>
    </div>
  );
}
