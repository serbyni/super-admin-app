"use server";

import { revalidatePath } from "next/cache";
import { ensureCan } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { inputField, isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import { dayIn, promoFormSchema, type PromoForm } from "@/lib/marketing/promo";

/** error = a key of promo.errors (field problems: the field name). */
export type PromoActionResult =
  { ok: true } | { ok: false; error: string; field?: string; message?: string };

const page = (slug: string) => `${tenantDashboard(slug).replace(/\/$/, "")}/marketing/promo`;
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

/** Creates (id null) or updates a promo code (marketing.edit; the add-on must be active). */
export async function savePromoAction(
  slug: string,
  id: string | null,
  form: PromoForm,
): Promise<PromoActionResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  if (id !== null && !isUuid(id)) return { ok: false, error: "generic" };
  const parsed = promoFormSchema.safeParse(form);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    return { ok: false, error: field in FIELD_ERROR ? FIELD_ERROR[field] : "generic", field };
  }
  const v = parsed.data;
  const api = serverApi();
  const cafe = await api.cafes.mine(slug);
  if (!cafe) return { ok: false, error: "generic" };
  try {
    await api.marketing.savePromoCode(slug, id, {
      code: v.code,
      kind: v.kind,
      value: v.kind === "free_item" ? 0 : v.value,
      maxDiscount: v.kind === "percent" ? v.maxDiscount : null,
      itemId: v.kind === "free_item" ? v.itemId : null,
      minSubtotal: v.minSubtotal,
      startsAt: v.startsOn ? dayIn(v.startsOn, cafe.timezone) : null,
      endsAt: v.endsOn ? dayIn(v.endsOn, cafe.timezone, true) : null,
      maxUses: v.maxUses,
      maxPerCustomer: v.maxPerCustomer,
      isActive: v.isActive,
      note: v.note,
    });
  } catch (e) {
    if (isDataError(e, "conflict")) return { ok: false, error: "taken", field: "code" };
    if (isDataError(e, "addon_inactive")) return { ok: false, error: "inactive" };
    const field = inputField(e);
    if (field) return { ok: false, error: DB_FIELD[field] ?? "generic", field };
    if (isDataError(e)) return { ok: false, error: "generic" };
    throw e;
  }
  revalidatePath(page(slug));
  return { ok: true };
}

export async function deletePromoAction(slug: string, id: string): Promise<PromoActionResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  if (!isUuid(id)) return { ok: false, error: "generic" };
  try {
    await serverApi().marketing.deletePromoCode(slug, id);
  } catch (e) {
    if (isDataError(e)) return { ok: false, error: "generic" };
    throw e;
  }
  revalidatePath(page(slug));
  return { ok: true };
}

const FIELD_ERROR: Record<string, string> = {
  code: "code",
  value: "value",
  itemId: "itemId",
  maxDiscount: "maxDiscount",
  endsOn: "endsOn",
  startsOn: "endsOn",
};
const DB_FIELD: Record<string, string> = {
  code: "code",
  value: "value",
  item: "itemId",
  max_discount: "maxDiscount",
  ends_at: "endsOn",
};
