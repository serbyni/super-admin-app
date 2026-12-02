"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import { addonPriceFormSchema, isAddonKey } from "@/lib/marketing/addons";

export type AdminAddonResult = { ok: true; message: string } | { ok: false; message: string };

const DONE = {
  activate: "Active — the owner is notified",
  decline: "Declined — the owner is notified",
  end: "Ended — the owner is notified",
} as const;

/**
 * activate (optionally until `endsAt`, a yyyy-mm-dd date: the add-on stops at the end of that
 * day, Tunis time; on an active add-on this only changes the end date) | decline | end.
 */
export async function setCafeAddonAction(
  slug: string,
  addon: string,
  action: "activate" | "decline" | "end",
  endsAt: string,
  note: string,
): Promise<AdminAddonResult> {
  await requireAdmin();
  if (
    !isAddonKey(addon) ||
    !(action in DONE) ||
    note.length > 300 ||
    (endsAt !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(endsAt))
  )
    return { ok: false, message: "Please check the date and the note." };
  const ends = endsAt ? `${endsAt}T23:59:59+01:00` : null;
  try {
    await serverApi().marketing.adminSet(slug, addon, action, ends, note.trim());
  } catch (e) {
    if (isDataError(e, "invalid_status"))
      return { ok: false, message: "This add-on changed meanwhile — reload the page." };
    if (isDataError(e, "invalid_input"))
      return { ok: false, message: "The end date must be in the future." };
    if (isDataError(e)) return { ok: false, message: "Could not save. Please try again." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: DONE[action] };
}

/** Monthly price of an add-on (empty = "Contact us") and whether it is sold. */
export async function setAddonPriceAction(
  key: string,
  input: { price: string; currency: string; available: boolean },
): Promise<AdminAddonResult> {
  await requireAdmin();
  const parsed = addonPriceFormSchema.safeParse(input);
  if (!isAddonKey(key) || !parsed.success)
    return { ok: false, message: "Enter a price with a 3-letter currency, or leave both empty." };
  try {
    await serverApi().marketing.adminSetAddon(
      key,
      parsed.data.price,
      parsed.data.currency,
      parsed.data.available,
    );
  } catch (e) {
    if (isDataError(e))
      return { ok: false, message: "Could not save the price. Please try again." };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Price saved" };
}
