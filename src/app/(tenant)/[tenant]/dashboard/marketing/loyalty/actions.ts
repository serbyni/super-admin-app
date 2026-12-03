"use server";

import { revalidatePath } from "next/cache";
import { ensureCan } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { inputField, isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import {
  adjustFormSchema,
  programFormSchema,
  rewardFormSchema,
  type Member,
  type ProgramForm,
  type RewardForm,
} from "@/lib/marketing/loyalty";

/** error = a key of loyalty.errors; message = a translated gate message (msg()). */
export type LoyaltyResult =
  { ok: true } | { ok: false; error: string; field?: string; message?: string };

const page = (slug: string) => `${tenantDashboard(slug).replace(/\/$/, "")}/marketing/loyalty`;
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
const DB_FIELD: Record<string, string> = {
  name: "name",
  cost: "costPoints",
  value: "value",
  item: "itemId",
  max_discount: "maxDiscount",
  points_per_unit: "pointsPerUnit",
  welcome_points: "welcomePoints",
  delta: "delta",
  points: "points",
};

function fail(e: unknown): LoyaltyResult {
  if (isDataError(e, "addon_inactive")) return { ok: false, error: "inactive" };
  const field = inputField(e);
  if (field) return { ok: false, error: DB_FIELD[field] ?? "generic", field: DB_FIELD[field] };
  if (isDataError(e)) return { ok: false, error: "generic" };
  throw e;
}

export async function saveProgramAction(slug: string, form: ProgramForm): Promise<LoyaltyResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  const p = programFormSchema.safeParse(form);
  if (!p.success) {
    const field = String(p.error.issues[0]?.path[0] ?? "generic");
    return { ok: false, error: field, field };
  }
  try {
    await serverApi().marketing.saveLoyaltyProgram(slug, p.data);
  } catch (e) {
    return fail(e);
  }
  revalidatePath(page(slug));
  return { ok: true };
}

export async function saveRewardAction(
  slug: string,
  id: string | null,
  form: RewardForm,
): Promise<LoyaltyResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  if (id !== null && !isUuid(id)) return { ok: false, error: "generic" };
  const r = rewardFormSchema.safeParse(form);
  if (!r.success) {
    const field = String(r.error.issues[0]?.path[0] ?? "generic");
    return { ok: false, error: field, field };
  }
  try {
    await serverApi().marketing.saveReward(slug, id, r.data);
  } catch (e) {
    return fail(e);
  }
  revalidatePath(page(slug));
  return { ok: true };
}

export async function deleteRewardAction(slug: string, id: string): Promise<LoyaltyResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  if (!isUuid(id)) return { ok: false, error: "generic" };
  try {
    await serverApi().marketing.deleteReward(slug, id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath(page(slug));
  return { ok: true };
}

export async function adjustPointsAction(
  slug: string,
  customerId: string,
  form: { delta: string; note: string },
): Promise<LoyaltyResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  const a = adjustFormSchema.safeParse(form);
  if (!isUuid(customerId) || !a.success) return { ok: false, error: "delta", field: "delta" };
  try {
    await serverApi().marketing.adjustPoints(slug, customerId, a.data.delta, a.data.note);
  } catch (e) {
    return fail(e);
  }
  revalidatePath(page(slug));
  return { ok: true };
}

/** Members matching an e-mail search (marketing.read). */
export async function searchMembersAction(slug: string, q: string): Promise<Member[]> {
  const gate = await ensureCan(slug, "marketing.read");
  if (!gate.ok || typeof q !== "string") return [];
  return serverApi().marketing.members(slug, q.trim().toLowerCase().slice(0, 100));
}
