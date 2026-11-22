"use server";

import { redirect } from "next/navigation";
import { msg } from "@/i18n/msg";
import { tenantDashboard } from "@/lib/auth/routes";
import { isDataError } from "@/lib/data/errors";
import { serverApi } from "@/lib/data/server-api";
import { createStaffAccount } from "@/lib/data/staff-accounts";
import { joinFormSchema } from "@/lib/staff/schema";

export type JoinState = { error?: string; errors?: Record<string, string>; at?: number };

const TOKEN = /^[a-f0-9]{64}$/;

function acceptError(e: unknown): JoinState {
  if (isDataError(e, "invalid_state")) return { error: msg("joinInvalid"), at: Date.now() };
  if (isDataError(e, "email_mismatch")) return { error: msg("joinEmailMismatch"), at: Date.now() };
  if (isDataError(e, "is_owner")) return { error: msg("inviteIsOwner"), at: Date.now() };
  if (isDataError(e, "already_member")) return { error: msg("alreadyMember"), at: Date.now() };
  if (isDataError(e)) return { error: msg("joinFailed"), at: Date.now() };
  throw e;
}

/**
 * New member: creates the account for the invited e-mail (confirmed — the invitation link proves
 * the address; marked "staff" so no owner account is created), signs in and joins the café.
 */
export async function joinWithNewAccount(
  token: string,
  _prev: JoinState,
  formData: FormData,
): Promise<JoinState> {
  if (!TOKEN.test(token)) return { error: msg("joinInvalid"), at: Date.now() };
  const parsed = joinFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, error: msg("fieldsNeedAttention"), at: Date.now() };
  }
  const api = serverApi();
  const invite = await api.staff.invitation(token);
  if (!invite || invite.state !== "open") return { error: msg("joinInvalid"), at: Date.now() };
  const created = await createStaffAccount({
    email: invite.email,
    password: parsed.data.password,
    name: parsed.data.name,
    locale: invite.locale,
  });
  if (created === "exists") return { error: msg("joinAccountExists"), at: Date.now() };
  if (created === "failed") return { error: msg("joinFailed"), at: Date.now() };
  const signedIn = await api.auth.signInWithPassword(invite.email, parsed.data.password);
  if (!signedIn.ok) return { error: msg("joinFailed"), at: Date.now() };
  let slug: string;
  try {
    slug = await api.staff.accept(token);
  } catch (e) {
    return acceptError(e);
  }
  redirect(tenantDashboard(slug));
}

/** Signed-in user with the invited e-mail: join. */
export async function acceptInvitation(token: string): Promise<JoinState> {
  if (!TOKEN.test(token)) return { error: msg("joinInvalid"), at: Date.now() };
  let slug: string;
  try {
    slug = await serverApi().staff.accept(token);
  } catch (e) {
    return acceptError(e);
  }
  redirect(tenantDashboard(slug));
}

/** Signed in with another account: sign out and come back to the invitation. */
export async function signOutAndContinue(token: string): Promise<void> {
  await serverApi().auth.signOut();
  redirect(TOKEN.test(token) ? `/join/${token}` : "/login");
}
