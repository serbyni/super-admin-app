"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { isDataError } from "@/lib/data/errors";
import { storeOccasionFile } from "@/lib/data/occasion-jobs";
import { serverApi } from "@/lib/data/server-api";
import { windowsInYear } from "@/lib/occasions/dates";
import {
  SLOT_KINDS,
  UPLOAD_MAX_BYTES,
  UPLOAD_TYPES,
  occasionFormSchema,
  ruleSchema,
} from "@/lib/occasions/manage";
import { OCCASION_SLOTS, type OccasionSlot } from "@/lib/occasions/schema";

export type OccasionAdminResult = { ok: true; message: string } | { ok: false; message: string };

const done = (message: string): OccasionAdminResult => {
  revalidatePath("/admin/occasions");
  return { ok: true, message };
};
const fail = (message: string): OccasionAdminResult => ({ ok: false, message });

function failed(e: unknown, fallback: string): OccasionAdminResult {
  if (isDataError(e, "conflict")) return fail("Another period of this occasion starts that day.");
  if (isDataError(e, "invalid_input")) return fail("Please check the values.");
  if (isDataError(e)) return fail(fallback);
  throw e;
}

/** Creates or updates an occasion (names, greeting, date rule, notice, priority, active). */
export async function saveOccasionAction(input: unknown): Promise<OccasionAdminResult> {
  await requireAdmin();
  const parsed = occasionFormSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the name, the dates rule and the numbers.");
  try {
    await serverApi().occasions.adminSave(parsed.data);
  } catch (e) {
    return failed(e, "Could not save the occasion.");
  }
  return done("Occasion saved");
}

/**
 * Adds the periods of this year and next year computed from the rule (Hijri dates follow the Umm
 * al-Qura calendar). Periods moved by hand are kept.
 */
export async function recomputeWindowsAction(
  key: string,
  rule: unknown,
): Promise<OccasionAdminResult> {
  await requireAdmin();
  const parsed = ruleSchema.safeParse(rule);
  if (!parsed.success) return fail("Invalid date rule.");
  const year = new Date().getUTCFullYear();
  const windows = [year, year + 1].flatMap((y) => windowsInYear(parsed.data, y));
  try {
    const added = await serverApi().occasions.sync(key, windows);
    return done(added ? `${added} period(s) added` : "Periods already up to date");
  } catch (e) {
    return failed(e, "Could not compute the periods.");
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Moves a period (id) or adds one (id null) — e.g. when the moon sighting shifts Eid. */
export async function setWindowAction(
  key: string,
  id: string | null,
  startsOn: string,
  endsOn: string,
): Promise<OccasionAdminResult> {
  await requireAdmin();
  if (!DATE.test(startsOn) || !DATE.test(endsOn) || endsOn < startsOn)
    return fail("The end date must be on or after the start date.");
  try {
    await serverApi().occasions.adminSetWindow(key, id, startsOn, endsOn);
  } catch (e) {
    return failed(e, "Could not save the period.");
  }
  return done(id ? "Period moved" : "Period added");
}

export async function deleteWindowAction(id: string): Promise<OccasionAdminResult> {
  await requireAdmin();
  try {
    await serverApi().occasions.adminDeleteWindow(id);
  } catch (e) {
    return failed(e, "Could not delete the period.");
  }
  return done("Period deleted (cafés using it no longer show it)");
}

/** Rejects SVGs that could run code when opened directly. */
const UNSAFE_SVG = /<script|<foreignObject|\bon[a-z]+\s*=|javascript:|<iframe|<embed|<object/i;

/**
 * Replaces the file of a slot: SVG, Lottie JSON, WebP or PNG (max 2 MB), stored in the public
 * "occasions" bucket under a content-named path. Lottie files need an SVG poster: upload it as
 * the same slot first — it is kept next to the animation as `<name>.svg`.
 */
export async function uploadAssetAction(form: FormData): Promise<OccasionAdminResult> {
  await requireAdmin();
  const key = String(form.get("key") ?? "");
  const slot = String(form.get("slot") ?? "") as OccasionSlot;
  const file = form.get("file");
  const poster = form.get("poster");
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(key) || !OCCASION_SLOTS.includes(slot))
    return fail("Unknown occasion or slot.");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a file.");
  const type = UPLOAD_TYPES[file.type];
  if (!type || !SLOT_KINDS[slot].includes(type.kind))
    return fail(`This slot takes: ${SLOT_KINDS[slot].join(", ")}.`);
  if (file.size > UPLOAD_MAX_BYTES) return fail("Files are limited to 2 MB.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const text = type.kind === "image" ? "" : bytes.toString("utf8");
  if (type.kind === "svg" && (!/<svg[\s>]/i.test(text) || UNSAFE_SVG.test(text)))
    return fail("This SVG contains scripts or links and cannot be used.");
  let posterBytes: Buffer | null = null;
  if (type.kind === "lottie") {
    try {
      const json = JSON.parse(text) as { v?: unknown; layers?: unknown };
      if (typeof json.v !== "string" || !Array.isArray(json.layers)) throw new Error("lottie");
    } catch {
      return fail("This is not a Lottie animation (JSON with layers).");
    }
    if (
      !(poster instanceof File) ||
      poster.type !== "image/svg+xml" ||
      poster.size > UPLOAD_MAX_BYTES
    )
      return fail("Add the still poster (SVG) shown before and instead of the animation.");
    posterBytes = Buffer.from(await poster.arrayBuffer());
    const ptext = posterBytes.toString("utf8");
    if (!/<svg[\s>]/i.test(ptext) || UNSAFE_SVG.test(ptext))
      return fail("The poster SVG contains scripts or links and cannot be used.");
  }

  const name = `${slot}-${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}`;
  const path = `${key}/${name}.${type.ext}`;
  const stored = await storeOccasionFile(path, bytes, file.type);
  if (stored === "not_configured") return fail("Storage is not configured (SUPABASE_SECRET_KEY).");
  if (!stored) return fail("Upload failed. Please try again.");
  if (posterBytes && !(await storeOccasionFile(`${key}/${name}.svg`, posterBytes, "image/svg+xml")))
    return fail("Upload of the poster failed. Please try again.");
  try {
    await serverApi().occasions.adminSaveAsset(
      key,
      slot,
      type.kind,
      path,
      String(form.get("alt") ?? "").slice(0, 120),
    );
  } catch (e) {
    return failed(e, "Could not save the file.");
  }
  return done("File replaced — cafés show it within a few minutes");
}

export async function deleteAssetAction(key: string, slot: string): Promise<OccasionAdminResult> {
  await requireAdmin();
  try {
    await serverApi().occasions.adminDeleteAsset(key, slot);
  } catch (e) {
    return failed(e, "Could not remove the file.");
  }
  return done("File removed — this part shows nothing now");
}
