"use server";

import { revalidatePath } from "next/cache";
import { msg } from "@/i18n/msg";
import { ensureCan } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import { isAddonKey } from "@/lib/marketing/addons";

export type AddonActionResult = { ok: boolean; message: string };

const page = (slug: string) => `${tenantDashboard(slug).replace(/\/$/, "")}/marketing`;

/** Owner only (a paid service): asks Serbi to activate an add-on; the admins are notified. */
export async function requestAddonAction(
  slug: string,
  addon: string,
  note: string,
): Promise<AddonActionResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isAddonKey(addon) || typeof note !== "string" || note.trim().length > 300)
    return { ok: false, message: msg("checkValue") };
  try {
    await serverApi().marketing.request(slug, addon, note.trim());
  } catch (e) {
    if (isDataError(e, "conflict")) return { ok: false, message: msg("addonAlreadyRequested") };
    if (isDataError(e)) return { ok: false, message: msg("saveFailed") };
    throw e;
  }
  revalidatePath(page(slug));
  return { ok: true, message: msg("addonRequested") };
}

/** Owner only: withdraws a pending request. */
export async function cancelAddonRequestAction(
  slug: string,
  addon: string,
): Promise<AddonActionResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isAddonKey(addon)) return { ok: false, message: msg("checkValue") };
  try {
    await serverApi().marketing.cancelRequest(slug, addon);
  } catch (e) {
    if (isDataError(e, "invalid_status")) return { ok: false, message: msg("addonNothingPending") };
    if (isDataError(e)) return { ok: false, message: msg("saveFailed") };
    throw e;
  }
  revalidatePath(page(slug));
  return { ok: true, message: msg("addonCancelled") };
}
