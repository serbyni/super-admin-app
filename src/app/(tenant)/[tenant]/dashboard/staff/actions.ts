"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { msg } from "@/i18n/msg";
import { ensureCan } from "@/lib/access/server";
import { tenantDashboard } from "@/lib/auth/routes";
import { inputField, isDataError } from "@/lib/data/errors";
import { sendInvite } from "@/lib/data/invite-sender";
import { serverApi } from "@/lib/data/server-api";
import { inviteFormSchema, memberFormSchema } from "@/lib/staff/schema";

/*
 * Staff page (owner only: staff.manage, checked here and again in SQL): invitations and members.
 */

export type StaffResult =
  | { ok: true; message?: string; token?: string; emailed?: boolean }
  | { ok: false; message: string; errors?: Record<string, string> };

const isId = (v: unknown) => z.uuid().safeParse(v).success;
const refresh = (slug: string) => revalidatePath(tenantDashboard(slug), "layout");

function failure(e: unknown): StaffResult {
  if (isDataError(e, "already_member"))
    return { ok: false, message: msg("alreadyMember"), errors: { email: msg("alreadyMember") } };
  if (isDataError(e, "already_invited"))
    return { ok: false, message: msg("alreadyInvited"), errors: { email: msg("alreadyInvited") } };
  if (isDataError(e, "is_owner"))
    return { ok: false, message: msg("inviteIsOwner"), errors: { email: msg("inviteIsOwner") } };
  if (isDataError(e, "invalid_state")) return { ok: false, message: msg("ownerLocked") };
  if (isDataError(e, "invalid_input")) {
    const f = inputField(e);
    if (f === "limit") return { ok: false, message: msg("limitReached") };
    if (f === "email")
      return { ok: false, message: msg("emailInvalid"), errors: { email: msg("emailInvalid") } };
    if (f === "shifts")
      return { ok: false, message: msg("pickShift"), errors: { shiftIds: msg("pickShift") } };
    return { ok: false, message: msg("checkForm") };
  }
  if (isDataError(e)) return { ok: false, message: msg("somethingWrong") };
  throw e;
}

function formErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??=
      k === "email" ? msg("emailInvalid") : k === "shiftIds" ? msg("pickShift") : msg("checkValue");
  }
  return out;
}

/** Invite by e-mail; the link is returned too (shown to the owner, copy fallback). */
export async function inviteAction(slug: string, input: unknown): Promise<StaffResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  const parsed = inviteFormSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: msg("fieldsNeedAttention"), errors: formErrors(parsed.error) };
  try {
    const { id, token } = await serverApi().staff.invite(slug, parsed.data);
    const sent = await sendInvite(id);
    refresh(slug);
    return {
      ok: true,
      token,
      emailed: sent === "sent",
      message:
        sent === "sent" ? msg("inviteSent", { email: parsed.data.email }) : msg("inviteCreated"),
    };
  } catch (e) {
    return failure(e);
  }
}

export async function resendInviteAction(slug: string, id: string): Promise<StaffResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isId(id)) return { ok: false, message: msg("checkForm") };
  try {
    const { token } = await serverApi().staff.resend(slug, id);
    const sent = await sendInvite(id);
    refresh(slug);
    return {
      ok: true,
      token,
      emailed: sent === "sent",
      message: sent === "sent" ? msg("inviteResent") : msg("inviteCreated"),
    };
  } catch (e) {
    return failure(e);
  }
}

export async function revokeInviteAction(slug: string, id: string): Promise<StaffResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isId(id)) return { ok: false, message: msg("checkForm") };
  try {
    await serverApi().staff.revoke(slug, id);
    refresh(slug);
    return { ok: true, message: msg("inviteRevoked") };
  } catch (e) {
    return failure(e);
  }
}

export async function saveMemberAction(
  slug: string,
  userId: string,
  input: unknown,
): Promise<StaffResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isId(userId)) return { ok: false, message: msg("checkForm") };
  const parsed = memberFormSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: msg("fieldsNeedAttention"), errors: formErrors(parsed.error) };
  try {
    await serverApi().staff.setMember(slug, userId, parsed.data);
    refresh(slug);
    return { ok: true, message: msg("memberSaved") };
  } catch (e) {
    return failure(e);
  }
}

export async function pauseMemberAction(
  slug: string,
  userId: string,
  paused: boolean,
): Promise<StaffResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isId(userId)) return { ok: false, message: msg("checkForm") };
  try {
    await serverApi().staff.pause(slug, userId, paused === true);
    refresh(slug);
    return { ok: true, message: paused ? msg("memberPaused") : msg("memberResumed") };
  } catch (e) {
    return failure(e);
  }
}

export async function removeMemberAction(slug: string, userId: string): Promise<StaffResult> {
  const gate = await ensureCan(slug, "staff.manage");
  if (!gate.ok) return { ok: false, message: gate.message };
  if (!isId(userId)) return { ok: false, message: msg("checkForm") };
  try {
    await serverApi().staff.remove(slug, userId);
    refresh(slug);
    return { ok: true, message: msg("memberRemoved") };
  } catch (e) {
    return failure(e);
  }
}
