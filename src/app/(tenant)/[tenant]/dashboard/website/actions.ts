"use server";

import { z } from "zod";
import { ensureCan } from "@/lib/access/server";
import { msg } from "@/i18n/msg";
import { inputField, isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import { greetingSchema } from "@/lib/occasions/manage";
import { OCCASION_PARTS } from "@/lib/occasions/schema";
import { websiteErrors, websiteSchema, type Website } from "@/lib/website/schema";

export type WebsiteResult =
  | { ok: true; draftUpdatedAt: string; publishedAt?: string; draft?: Website | null }
  | { ok: false; message: string; errors?: Record<string, string> };

const failed = (message: string, errors?: Record<string, string>): WebsiteResult => ({
  ok: false,
  message,
  errors,
});

async function save(slug: string, input: unknown): Promise<WebsiteResult> {
  const parsed = websiteSchema.safeParse(input);
  if (!parsed.success) return failed(msg("fieldsNeedAttention"), websiteErrors(parsed.error));
  try {
    const at = await serverApi().website.saveDraft(slug, parsed.data);
    return { ok: true, draftUpdatedAt: at };
  } catch (e) {
    if (inputField(e) === "image") return failed(msg("photoUnusable"));
    if (isDataError(e)) return failed(msg("saveFailed"));
    throw e;
  }
}

/** Saves the draft (customers don't see it). Owner only (checked here and in SQL). */
export async function saveWebsiteAction(slug: string, doc: unknown): Promise<WebsiteResult> {
  const gate = await ensureCan(slug, "website.edit");
  if (!gate.ok) return failed(gate.message);
  return save(slug, doc);
}

/** Saves what is on screen, then publishes it. */
export async function publishWebsiteAction(slug: string, doc: unknown): Promise<WebsiteResult> {
  const gate = await ensureCan(slug, "website.publish");
  if (!gate.ok) return failed(gate.message);
  const saved = await save(slug, doc);
  if (!saved.ok) return saved;
  try {
    const publishedAt = await serverApi().website.publish(slug);
    return { ok: true, draftUpdatedAt: saved.draftUpdatedAt, publishedAt };
  } catch (e) {
    if (isDataError(e)) return failed(msg("publishFailed"));
    throw e;
  }
}

/** Drops unpublished changes; returns the restored draft (null = back to defaults). */
export async function discardWebsiteAction(slug: string): Promise<WebsiteResult> {
  const gate = await ensureCan(slug, "website.edit");
  if (!gate.ok) return failed(gate.message);
  try {
    const api = serverApi().website;
    await api.discardDraft(slug);
    const state = await api.get(slug);
    return { ok: true, draftUpdatedAt: state.draftUpdatedAt ?? "", draft: state.draft };
  } catch (e) {
    if (isDataError(e)) return failed(msg("discardFailed"));
    throw e;
  }
}

/** Done, or why not: an "occasions" message key, or a translatable access message. */
export type OccasionResult =
  | { ok: true }
  | { ok: false; code: "tooLong" | "saveFailed" | "over" }
  | { ok: false; message: string };

/**
 * Switches an occasion on/off for the café, with the parts to decorate and the greeting. Saved
 * at once (no draft): it only shows between the occasion's dates.
 */
export async function saveOccasionAction(
  slug: string,
  windowId: string,
  input: { enabled: boolean; parts: string[]; greeting: Record<string, string> },
): Promise<OccasionResult> {
  const gate = await ensureCan(slug, "website.edit");
  if (!gate.ok) return { ok: false, message: gate.message };
  const parts = z.array(z.enum(OCCASION_PARTS)).safeParse(input.parts);
  const greeting = greetingSchema.safeParse(input.greeting);
  if (!greeting.success) return { ok: false, code: "tooLong" };
  if (!parts.success || typeof input.enabled !== "boolean")
    return { ok: false, code: "saveFailed" };
  try {
    await serverApi().occasions.save(slug, windowId, input.enabled, parts.data, greeting.data);
  } catch (e) {
    if (isDataError(e, "invalid_status")) return { ok: false, code: "over" };
    if (isDataError(e)) return { ok: false, code: "saveFailed" };
    throw e;
  }
  return { ok: true };
}
