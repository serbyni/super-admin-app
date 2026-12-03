import "server-only";
import { windowsInYear } from "@/lib/occasions/dates";
import { OCCASIONS_BUCKET } from "@/lib/occasions/assets";
import { ruleSchema } from "@/lib/occasions/manage";
import { createServiceClient } from "@/lib/supabase/service";
import { unwrap } from "./errors";
import { OccasionsService } from "./services/occasions";

/*
 * Service-role work for occasions: the daily job and the admin's file uploads (the "occasions"
 * bucket is public to read, writable only with the service key).
 */

export type AnnounceResult =
  { status: "not_configured" } | { status: "done"; added: number; notified: number };

/**
 * Adds this year's and next year's periods of every active occasion (admin-adjusted periods are
 * kept), then tells owners about periods whose notice starts — once per period.
 */
export async function announceOccasions(now = new Date()): Promise<AnnounceResult> {
  const db = createServiceClient();
  if (!db) return { status: "not_configured" };
  const occasions = new OccasionsService(async () => db);
  const rules = unwrap("occasion_rules", await db.rpc("occasion_rules")) ?? [];
  const year = now.getUTCFullYear();
  let added = 0;
  for (const { key, rule } of rules) {
    const parsed = ruleSchema.safeParse(rule);
    if (!parsed.success) continue;
    added += await occasions.sync(
      key,
      [year, year + 1].flatMap((y) => windowsInYear(parsed.data, y)),
    );
  }
  const notified = unwrap("announce_occasions", await db.rpc("announce_occasions")) as number;
  return { status: "done", added, notified };
}

/** Stores a decoration file (replacing one of the same path). False when it failed. */
export async function storeOccasionFile(
  path: string,
  bytes: Buffer,
  contentType: string,
): Promise<boolean | "not_configured"> {
  const db = createServiceClient();
  if (!db) return "not_configured";
  const { error } = await db.storage
    .from(OCCASIONS_BUCKET)
    .upload(path, bytes, { contentType, upsert: true, cacheControl: "86400" });
  return !error;
}
