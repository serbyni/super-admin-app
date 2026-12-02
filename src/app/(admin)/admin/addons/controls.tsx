"use client";

import { useId, useState, useTransition } from "react";
import { TextAreaField, TextField } from "@/components/auth/fields";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import type { AddonKey, AdminAddon } from "@/lib/marketing/addons";
import { setAddonPriceAction, setCafeAddonAction } from "./actions";

export const ADDON_LABEL: Record<AddonKey, string> = {
  loyalty: "Loyalty points",
  wheel: "Lucky wheel",
  promo: "Promo codes",
};

type Mode = "activate" | "decline" | "end";

const BTN =
  "inline-flex items-center gap-xs rounded-xl px-md py-sm text-body-sm font-semibold disabled:opacity-60";

/**
 * Admin actions on a café's add-on: Activate (with an optional end date) / Decline a request,
 * change the end date or End an active one. The owner is notified.
 */
export function AddonAdminButtons({
  slug,
  cafeName,
  addon,
  status,
  endsAt,
}: {
  slug: string;
  cafeName: string;
  addon: AddonKey;
  status: "requested" | "active" | null;
  endsAt: string | null;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<Mode | null>(null);
  const [note, setNote] = useState("");
  const [until, setUntil] = useState(endsAt ? endsAt.slice(0, 10) : "");
  const noteId = useId();
  const untilId = useId();
  const label = `${ADDON_LABEL[addon]} for ${cafeName}`;
  const run = () =>
    start(async () => {
      if (!mode) return;
      const r = await setCafeAddonAction(slug, addon, mode, mode === "activate" ? until : "", note);
      toast.show({ variant: r.ok ? "success" : "error", title: r.message });
      if (r.ok) {
        setMode(null);
        setNote("");
      }
    });
  return (
    <>
      <div className="flex flex-wrap gap-xs">
        <button
          type="button"
          onClick={() => setMode("activate")}
          className={`${BTN} bg-primary text-on-primary hover:bg-primary-container`}
        >
          <Icon name={status === "active" ? "event" : "check"} className="text-icon-md" />
          {status === "active" ? "End date" : "Activate"}
        </button>
        {status === "requested" ? (
          <button
            type="button"
            onClick={() => setMode("decline")}
            className={`${BTN} border border-outline-variant text-error hover:bg-error-container`}
          >
            <Icon name="close" className="text-icon-md" /> Decline
          </button>
        ) : null}
        {status === "active" ? (
          <button
            type="button"
            onClick={() => setMode("end")}
            className={`${BTN} border border-outline-variant text-error hover:bg-error-container`}
          >
            <Icon name="stop_circle" className="text-icon-md" /> End
          </button>
        ) : null}
      </div>
      <Dialog
        open={mode !== null}
        onClose={() => setMode(null)}
        dismissible={!pending}
        tone={mode === "activate" ? "primary" : "danger"}
        icon={mode === "activate" ? "campaign" : "do_not_disturb_on"}
        title={
          mode === "activate"
            ? status === "active"
              ? `End date of ${label}`
              : `Activate ${label}?`
            : mode === "decline"
              ? `Decline ${label}?`
              : `End ${label}?`
        }
        description={
          mode === "activate"
            ? "Activate once the owner has paid. Leave the date empty for no end date."
            : mode === "decline"
              ? "The owner is notified. You can explain why in the note."
              : "The add-on stops now for this café. The owner is notified."
        }
        actions={
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => setMode(null)}
              className="rounded-xl px-lg py-sm font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={run}
              className={`inline-flex items-center gap-xs rounded-xl px-lg py-sm font-semibold disabled:opacity-60 ${mode === "activate" ? "bg-primary text-on-primary" : "bg-error text-on-error"}`}
            >
              {pending ? (
                <Icon name="progress_activity" className="animate-spin text-icon-lg" />
              ) : null}
              {mode === "activate" ? "Save" : mode === "decline" ? "Decline" : "End"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-md">
          {mode === "activate" ? (
            <TextField
              id={untilId}
              type="date"
              label="Active until (optional)"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          ) : null}
          <TextAreaField
            id={noteId}
            label="Note for the owner (optional)"
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </Dialog>
    </>
  );
}

/** Monthly price per add-on (empty = "Contact us" on the pricing page) and whether it is sold. */
export function AddonPrices({ addons }: { addons: AdminAddon[] }) {
  return (
    <ul className="grid grid-cols-1 gap-md md:grid-cols-3">
      {addons.map((a) => (
        <PriceRow key={a.key} addon={a} />
      ))}
    </ul>
  );
}

function PriceRow({ addon }: { addon: AdminAddon }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [price, setPrice] = useState(addon.price === null ? "" : String(addon.price));
  const [currency, setCurrency] = useState(addon.currency ?? "");
  const [available, setAvailable] = useState(addon.available);
  const id = useId();
  return (
    <li className="flex flex-col gap-sm rounded-xl bg-surface-container-lowest p-lg shadow-sm">
      <p className="flex items-center justify-between gap-sm">
        <span className="font-semibold text-on-surface">{ADDON_LABEL[addon.key]}</span>
        <span className="text-caption text-on-surface-variant">
          {addon.active} active · {addon.requested} requested
        </span>
      </p>
      <div className="grid grid-cols-2 gap-sm">
        <TextField
          id={`${id}-price`}
          label="Price / month"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <TextField
          id={`${id}-currency`}
          label="Currency"
          maxLength={3}
          value={currency}
          onChange={(e) => setCurrency(e.target.value.toUpperCase())}
        />
      </div>
      <label className="flex items-center gap-xs text-body-sm text-on-surface">
        <input
          type="checkbox"
          checked={available}
          onChange={(e) => setAvailable(e.target.checked)}
          className="h-4 w-4 accent-primary"
        />
        Sold (owners can request it)
      </label>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setAddonPriceAction(addon.key, { price, currency, available });
            toast.show({ variant: r.ok ? "success" : "error", title: r.message });
          })
        }
        className="inline-flex w-fit items-center gap-xs rounded-xl bg-primary px-md py-sm text-body-sm font-semibold text-on-primary disabled:opacity-60"
      >
        <Icon
          name={pending ? "progress_activity" : "check"}
          className={`text-icon-md ${pending ? "animate-spin" : ""}`}
        />
        Save
      </button>
    </li>
  );
}
