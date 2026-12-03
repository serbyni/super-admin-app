"use server";

import { revalidatePath } from "next/cache";
import { ensureCan } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { inputField, isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import { wheelFormSchema, type WheelForm } from "@/lib/marketing/wheel";

/** error = a key of wheel.errors; message = a translated gate message (msg()). */
export type WheelResult = { ok: true } | { ok: false; error: string; message?: string };

const FIELD: Record<string, string> = {
  rules: "rules",
  pointsCost: "pointsCost",
  points_cost: "pointsCost",
  prizeDays: "prizeDays",
  prize_days: "prizeDays",
  slices: "slices",
};

/** Saves the wheel (marketing.edit; the add-on must be active). */
export async function saveWheelAction(slug: string, form: WheelForm): Promise<WheelResult> {
  const gate = await ensureCan(slug, "marketing.edit");
  if (!gate.ok) return { ok: false, error: "generic", message: gate.message };
  const parsed = wheelFormSchema.safeParse(form);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.message === "weights") return { ok: false, error: "weights" };
    return { ok: false, error: FIELD[String(issue?.path[0] ?? "")] ?? "slices" };
  }
  try {
    await serverApi().marketing.saveWheel(slug, parsed.data);
  } catch (e) {
    if (isDataError(e, "addon_inactive")) return { ok: false, error: "inactive" };
    const field = inputField(e);
    if (field) return { ok: false, error: FIELD[field] ?? "generic" };
    if (isDataError(e)) return { ok: false, error: "generic" };
    throw e;
  }
  revalidatePath(`${tenantDashboard(slug).replace(/\/$/, "")}/marketing/wheel`);
  return { ok: true };
}
