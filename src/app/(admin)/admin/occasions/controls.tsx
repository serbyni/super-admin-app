"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { TextField } from "@/components/auth/fields";
import { OccasionAnimation } from "@/components/occasions/occasion-animation";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import type { OccasionRule } from "@/lib/occasions/dates";
import { SLOT_KINDS, type AdminOccasion, type OccasionForm } from "@/lib/occasions/manage";
import type { OccasionAsset, OccasionSlot } from "@/lib/occasions/schema";
import {
  deleteAssetAction,
  deleteWindowAction,
  recomputeWindowsAction,
  saveOccasionAction,
  setWindowAction,
  uploadAssetAction,
  type OccasionAdminResult,
} from "./actions";

const BTN =
  "inline-flex items-center gap-xs rounded-xl px-md py-sm text-body-sm font-semibold disabled:opacity-60";
const PRIMARY = `${BTN} bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container`;
const OUTLINE = `${BTN} border border-outline-variant text-on-surface hover:bg-surface-container`;
const DANGER = `${BTN} border border-outline-variant text-error hover:bg-error-container`;

/** Runs an action and shows its result as a toast; `then` runs on success. */
function useRun() {
  const toast = useToast();
  const [pending, start] = useTransition();
  const run = (f: () => Promise<OccasionAdminResult>, then?: () => void) =>
    start(async () => {
      const r = await f();
      toast.show({ variant: r.ok ? "success" : "error", title: r.message });
      if (r.ok) then?.();
    });
  return { pending, run };
}

function Actions({
  pending,
  onCancel,
  onConfirm,
  label,
  danger = false,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  label: string;
  danger?: boolean;
}) {
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={onCancel}
        className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={onConfirm}
        className={`inline-flex items-center gap-xs rounded-xl px-lg py-sm font-semibold disabled:opacity-60 ${danger ? "bg-error text-on-error" : "bg-primary text-on-primary"}`}
      >
        {pending ? <Icon name="progress_activity" className="animate-spin text-icon-lg" /> : null}
        {label}
      </button>
    </>
  );
}

/* ── Occasion fields ─────────────────────────────────────────────────────── */

const EMPTY: OccasionForm = {
  key: "",
  name: { fr: "", en: "", ar: "" },
  greeting: { fr: "", en: "", ar: "" },
  rule: { type: "fixed", from: "01-01", to: "01-07" },
  noticeDays: 7,
  priority: 10,
  isActive: true,
};

/** "Edit" on an occasion, or "New occasion" without one. */
export function OccasionEditButton({ occasion }: { occasion?: AdminOccasion }) {
  const { pending, run } = useRun();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<OccasionForm>(() =>
    occasion
      ? {
          key: occasion.key,
          name: { fr: "", en: "", ar: "", ...occasion.name },
          greeting: { fr: "", en: "", ar: "", ...occasion.greeting },
          rule: occasion.rule,
          noticeDays: occasion.noticeDays,
          priority: occasion.priority,
          isActive: occasion.isActive,
        }
      : EMPTY,
  );
  const id = useId();
  const tri = (field: "name" | "greeting", lang: "fr" | "en" | "ar", label: string) => (
    <TextField
      id={`${id}-${field}-${lang}`}
      label={label}
      dir={lang === "ar" ? "rtl" : "ltr"}
      maxLength={field === "name" ? 40 : 60}
      value={f[field][lang] ?? ""}
      onChange={(e) => setF({ ...f, [field]: { ...f[field], [lang]: e.target.value } })}
    />
  );
  const rule = f.rule;
  const setRule = (r: OccasionRule) => setF({ ...f, rule: r });
  const num = (v: string) => Number.parseInt(v, 10) || 0;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={occasion ? OUTLINE : PRIMARY}>
        <Icon name={occasion ? "edit" : "add"} className="text-icon-md" />
        {occasion ? "Edit" : "New occasion"}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!pending}
        size="md"
        icon="celebration"
        title={occasion ? `Edit ${occasion.name.en ?? occasion.key}` : "New occasion"}
        description="Names and greetings in French, English and Arabic. Owners can rewrite the greeting."
        actions={
          <Actions
            pending={pending}
            label="Save"
            onCancel={() => setOpen(false)}
            onConfirm={() =>
              run(
                () => saveOccasionAction(f),
                () => setOpen(false),
              )
            }
          />
        }
      >
        <div className="flex flex-col gap-md">
          {occasion ? null : (
            <TextField
              id={`${id}-key`}
              label="Key (a-z, 0-9, _)"
              value={f.key}
              onChange={(e) => setF({ ...f, key: e.target.value.toLowerCase() })}
            />
          )}
          <div className="grid gap-sm sm:grid-cols-3">
            {tri("name", "fr", "Name (FR)")}
            {tri("name", "en", "Name (EN)")}
            {tri("name", "ar", "Name (AR)")}
          </div>
          <div className="grid gap-sm sm:grid-cols-3">
            {tri("greeting", "fr", "Greeting (FR)")}
            {tri("greeting", "en", "Greeting (EN)")}
            {tri("greeting", "ar", "Greeting (AR)")}
          </div>
          <fieldset className="flex flex-col gap-sm">
            <legend className="mb-xs text-body-md font-semibold">Dates</legend>
            <div className="flex gap-xs">
              {(["hijri", "fixed"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={rule.type === type}
                  onClick={() =>
                    setRule(
                      type === "hijri"
                        ? { type, month: 9, day: 1, days: 30 }
                        : { type, from: "12-15", to: "12-31" },
                    )
                  }
                  className={`rounded-full px-md py-xs text-body-sm font-semibold ${rule.type === type ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant"}`}
                >
                  {type === "hijri" ? "Hijri calendar (moves each year)" : "Same dates each year"}
                </button>
              ))}
            </div>
            {rule.type === "hijri" ? (
              <div className="grid gap-sm sm:grid-cols-3">
                <TextField
                  id={`${id}-hm`}
                  type="number"
                  label="Hijri month (1–12)"
                  value={String(rule.month)}
                  onChange={(e) => setRule({ ...rule, month: num(e.target.value) })}
                />
                <TextField
                  id={`${id}-hd`}
                  type="number"
                  label="Day (1–30)"
                  value={String(rule.day)}
                  onChange={(e) => setRule({ ...rule, day: num(e.target.value) })}
                />
                <TextField
                  id={`${id}-hn`}
                  type="number"
                  label="Number of days"
                  value={String(rule.days)}
                  onChange={(e) => setRule({ ...rule, days: num(e.target.value) })}
                />
              </div>
            ) : (
              <div className="grid gap-sm sm:grid-cols-2">
                <TextField
                  id={`${id}-ff`}
                  label="From (MM-DD)"
                  value={rule.from}
                  onChange={(e) => setRule({ ...rule, from: e.target.value })}
                />
                <TextField
                  id={`${id}-ft`}
                  label="To (MM-DD, may be next year)"
                  value={rule.to}
                  onChange={(e) => setRule({ ...rule, to: e.target.value })}
                />
              </div>
            )}
          </fieldset>
          <div className="grid gap-sm sm:grid-cols-2">
            <TextField
              id={`${id}-notice`}
              type="number"
              label="Owners are told N days before"
              value={String(f.noticeDays)}
              onChange={(e) => setF({ ...f, noticeDays: num(e.target.value) })}
            />
            <TextField
              id={`${id}-prio`}
              type="number"
              label="Priority when periods overlap (0–100)"
              value={String(f.priority)}
              onChange={(e) => setF({ ...f, priority: num(e.target.value) })}
            />
          </div>
          <label className="flex items-center gap-sm text-body-md">
            <input
              type="checkbox"
              checked={f.isActive}
              onChange={(e) => setF({ ...f, isActive: e.target.checked })}
              className="h-4 w-4 accent-primary"
            />
            Active (offered to cafés)
          </label>
        </div>
      </Dialog>
    </>
  );
}

/* ── Periods ─────────────────────────────────────────────────────────────── */

export function RecomputeButton({
  occasionKey,
  rule,
}: {
  occasionKey: string;
  rule: OccasionRule;
}) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => recomputeWindowsAction(occasionKey, rule))}
      className={OUTLINE}
    >
      <Icon name="event_repeat" className="text-icon-md" />
      {rule.type === "hijri" ? "Compute from the Hijri calendar" : "Add this year's dates"}
    </button>
  );
}

/** Move (with `window`) or add a period. */
export function WindowButton({
  occasionKey,
  window,
}: {
  occasionKey: string;
  window?: { id: string; startsOn: string; endsOn: string };
}) {
  const { pending, run } = useRun();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(window?.startsOn ?? "");
  const [to, setTo] = useState(window?.endsOn ?? "");
  const id = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={window ? `Move the period of ${window.startsOn}` : undefined}
        className={window ? `${BTN} px-sm text-primary hover:bg-surface-container` : OUTLINE}
      >
        <Icon name={window ? "edit_calendar" : "add"} className="text-icon-md" />
        {window ? null : "Add a period"}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!pending}
        icon="edit_calendar"
        title={window ? "Move this period" : "Add a period"}
        description="For example when the moon sighting moves Eid by a day. Owners see the new dates at once."
        actions={
          <Actions
            pending={pending}
            label="Save"
            onCancel={() => setOpen(false)}
            onConfirm={() =>
              run(
                () => setWindowAction(occasionKey, window?.id ?? null, from, to),
                () => setOpen(false),
              )
            }
          />
        }
      >
        <div className="grid gap-sm sm:grid-cols-2">
          <TextField
            id={`${id}-f`}
            type="date"
            label="First day"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <TextField
            id={`${id}-t`}
            type="date"
            label="Last day"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      </Dialog>
    </>
  );
}

export function DeleteWindowButton({ id, label }: { id: string; label: string }) {
  const { pending, run } = useRun();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Delete ${label}`}
        className={`${BTN} px-sm text-error hover:bg-error-container`}
      >
        <Icon name="delete" className="text-icon-md" />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        dismissible={!pending}
        tone="danger"
        icon="delete"
        title={`Delete ${label}?`}
        description="Cafés that switched it on stop showing it."
        actions={
          <Actions
            pending={pending}
            danger
            label="Delete"
            onCancel={() => setOpen(false)}
            onConfirm={() =>
              run(
                () => deleteWindowAction(id),
                () => setOpen(false),
              )
            }
          />
        }
      />
    </>
  );
}

/* ── Files ───────────────────────────────────────────────────────────────── */

const SLOT_HELP: Record<OccasionSlot, string> = {
  background: "Tile repeated behind the page (soft, about 120 × 120)",
  ambient: "Animation floating over the screen (tall, 9:16)",
  card: "Small animation in the corner of item cards (square)",
  button: "Icon added to the main buttons (24 × 24)",
  header: "Garland strip repeated under the header (wide, about 240 × 36)",
  banner: "Illustration of the greeting banner (about 320 × 140)",
  book: "Corner ornament of the 3D menu book (square)",
  empty: "Illustration of the “menu coming soon” card",
};

export function AssetTile({
  occasionKey,
  slot,
  asset,
}: {
  occasionKey: string;
  slot: OccasionSlot;
  asset: OccasionAsset | null;
}) {
  const { pending, run } = useRun();
  const [open, setOpen] = useState<"replace" | "remove" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const id = useId();
  const kinds = SLOT_KINDS[slot];
  const accept = [
    kinds.includes("svg") ? "image/svg+xml" : "",
    kinds.includes("image") ? "image/webp,image/png" : "",
    kinds.includes("lottie") ? "application/json,.json" : "",
  ]
    .filter(Boolean)
    .join(",");
  const lottie = file?.type === "application/json" || file?.name.endsWith(".json");
  const upload = () => {
    if (!file) return;
    const fd = new FormData();
    fd.set("key", occasionKey);
    fd.set("slot", slot);
    // Browsers often send .json without a type: name it.
    fd.set(
      "file",
      lottie && !file.type ? new File([file], file.name, { type: "application/json" }) : file,
    );
    if (poster) fd.set("poster", poster);
    run(
      () => uploadAssetAction(fd),
      () => setOpen(null),
    );
  };
  let preview: ReactNode = (
    <Icon name="hide_image" className="text-icon-xl text-on-surface-variant" />
  );
  if (asset) preview = <OccasionAnimation asset={asset} eager className="relative h-full w-full" />;
  return (
    <li className="flex flex-col gap-xs rounded-xl bg-surface-container-lowest p-sm shadow-sm">
      <div className="flex h-24 items-center justify-center rounded-lg bg-surface-container">
        {preview}
      </div>
      <p className="flex items-center justify-between gap-xs">
        <span className="text-body-sm font-semibold text-on-surface">{slot}</span>
        {asset ? <span className="text-caption text-on-surface-variant">{asset.kind}</span> : null}
      </p>
      <p className="text-caption text-on-surface-variant">{SLOT_HELP[slot]}</p>
      <div className="mt-auto flex gap-xs">
        <button type="button" onClick={() => setOpen("replace")} className={`${OUTLINE} px-sm`}>
          <Icon name="upload" className="text-icon-md" /> {asset ? "Replace" : "Add"}
        </button>
        {asset ? (
          <button
            type="button"
            onClick={() => setOpen("remove")}
            aria-label={`Remove the ${slot} file`}
            className={`${DANGER} px-sm`}
          >
            <Icon name="delete" className="text-icon-md" />
          </button>
        ) : null}
      </div>
      <Dialog
        open={open === "replace"}
        onClose={() => setOpen(null)}
        dismissible={!pending}
        icon="upload"
        title={`${asset ? "Replace" : "Add"} the ${slot} file`}
        description={`${SLOT_HELP[slot]}. Accepted: ${kinds.join(", ")} (max 2 MB). An animation needs a still SVG poster, shown before it starts and when motion is reduced.`}
        actions={
          <Actions
            pending={pending}
            label="Upload"
            onCancel={() => setOpen(null)}
            onConfirm={upload}
          />
        }
      >
        <div className="flex flex-col gap-md">
          <label htmlFor={`${id}-file`} className="flex flex-col gap-xs text-body-sm font-semibold">
            File
            <input
              id={`${id}-file`}
              type="file"
              accept={accept}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-body-sm"
            />
          </label>
          {lottie ? (
            <label
              htmlFor={`${id}-poster`}
              className="flex flex-col gap-xs text-body-sm font-semibold"
            >
              Still poster (SVG)
              <input
                id={`${id}-poster`}
                type="file"
                accept="image/svg+xml"
                onChange={(e) => setPoster(e.target.files?.[0] ?? null)}
                className="text-body-sm"
              />
            </label>
          ) : null}
        </div>
      </Dialog>
      <Dialog
        open={open === "remove"}
        onClose={() => setOpen(null)}
        dismissible={!pending}
        tone="danger"
        icon="delete"
        title={`Remove the ${slot} file?`}
        description="Cafés stop showing this part of the decoration."
        actions={
          <Actions
            pending={pending}
            danger
            label="Remove"
            onCancel={() => setOpen(null)}
            onConfirm={() =>
              run(
                () => deleteAssetAction(occasionKey, slot),
                () => setOpen(null),
              )
            }
          />
        }
      />
    </li>
  );
}
