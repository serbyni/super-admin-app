import "server-only";
import { Resend } from "resend";
import { z } from "zod";
import { inviteRoleName, renderInvite } from "@/emails/staff-invite";
import { emailConfig } from "@/lib/email/config";
import { publicEnv } from "@/lib/env";
import { inviteUrl } from "@/lib/staff/schema";
import { createServiceClient } from "@/lib/supabase/service";

const inviteForEmail = z.object({
  id: z.string(),
  email: z.string().email(),
  token: z.string(),
  locale: z.string(),
  expiresAt: z.string(),
  cafeName: z.string(),
  roleKey: z.string().nullable(),
  roleName: z.string(),
  inviter: z.string().nullable(),
});

/** Same sender as the receipts (EMAIL_FROM, e.g. "Serbi <noreply@dev.serbi.me>"). */
function inviteFrom(): string | null {
  const from = process.env.EMAIL_FROM?.trim();
  return from && /<[^@\s]+@[^@\s>]+>$|^[^@\s]+@[^@\s]+$/.test(from) ? from : null;
}

/**
 * E-mails an open invitation. Direct send: the invitee may have no account yet, so the
 * event/automation pipeline of platform e-mails does not apply. Marked sent once Resend accepted
 * it (for that token — a newer link is not marked by an older send).
 */
export async function sendInvite(id: string): Promise<"sent" | "skipped" | "failed"> {
  const config = emailConfig();
  const from = inviteFrom();
  const db = createServiceClient();
  if (!config || !from || !db) return "skipped";
  const { data } = await db.rpc("invite_for_email", { p_id: id });
  const parsed = inviteForEmail.safeParse(data);
  if (!parsed.success) return "skipped";
  const i = parsed.data;
  const siteUrl = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const { subject, html, text } = await renderInvite({
    email: i.email,
    cafeName: i.cafeName,
    roleName: inviteRoleName(i.roleKey, i.roleName, i.locale),
    inviter: i.inviter ?? i.cafeName,
    expiresAt: i.expiresAt,
    locale: i.locale,
    joinUrl: inviteUrl(siteUrl, i.token),
    siteUrl,
  });
  const { error } = await new Resend(config.RESEND_API_KEY).emails.send({
    from,
    to: i.email,
    subject,
    html,
    text,
  });
  if (error) {
    console.error("[invite] send failed:", error.message);
    return "failed";
  }
  await db.rpc("mark_invite_sent", { p_id: i.id, p_token: i.token });
  return "sent";
}
