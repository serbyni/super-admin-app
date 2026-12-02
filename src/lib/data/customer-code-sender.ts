import "server-only";
import { Resend } from "resend";
import { z } from "zod";
import { renderCustomerCode } from "@/emails/customer-code";
import { emailConfig } from "@/lib/email/config";
import { publicEnv } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/service";
import { toDataErrorCode } from "./errors";

const issued = z.object({
  code: z.string().regex(/^\d{6}$/),
  email: z.string(),
  cafeName: z.string(),
  locale: z.string(),
});

export type CustomerCodeResult = "sent" | "too_many" | "invalid" | "unavailable";

/** Same sender as receipts (EMAIL_FROM), or null when not configured. */
function from(): string | null {
  const f = process.env.EMAIL_FROM?.trim();
  return f && /<[^@\s]+@[^@\s>]+>$|^[^@\s]+@[^@\s]+$/.test(f) ? f : null;
}

/**
 * Creates a sign-in code for a café's customer and e-mails it at once (the code is never stored
 * in clear: only this request sees it). Direct send, like receipts: customers have no account.
 */
export async function sendCustomerCode(
  slug: string,
  email: string,
  locale: string,
): Promise<CustomerCodeResult> {
  const config = emailConfig();
  const sender = from();
  const db = createServiceClient();
  if (!config || !sender || !db) return "unavailable";
  const { data, error } = await db.rpc("issue_customer_code", {
    p_slug: slug,
    p_email: email,
    p_locale: locale,
  });
  if (error) {
    if (error.message?.includes("too_many_requests")) return "too_many";
    if (toDataErrorCode(error) === "invalid_input") return "invalid";
    return "unavailable";
  }
  const c = issued.safeParse(data);
  if (!c.success) return "unavailable";
  const { subject, html, text } = await renderCustomerCode({
    code: c.data.code,
    cafeName: c.data.cafeName,
    locale: c.data.locale,
    siteUrl: publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, ""),
  });
  const sent = await new Resend(config.RESEND_API_KEY).emails.send({
    from: sender,
    to: c.data.email,
    subject,
    html,
    text,
  });
  if (sent.error) {
    console.error("[customer-code] send failed:", sent.error.message);
    return "unavailable";
  }
  return "sent";
}
