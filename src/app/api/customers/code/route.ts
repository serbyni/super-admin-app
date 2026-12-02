import { z } from "zod";
import { sendCustomerCode } from "@/lib/data/customer-code-sender";

const body = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,40}$/),
  email: z.string().trim().toLowerCase().email().max(254),
  locale: z.string().regex(/^[a-z]{2}$/),
});

/**
 * Called by the café site (server action): e-mails a 6-digit sign-in code to a customer. The
 * database limits how many codes an address and a café can get. Never says whether the address
 * is known. 204 sent · 400 invalid · 429 too many · 503 not available (no add-on / no e-mail).
 */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const r = await sendCustomerCode(parsed.data.slug, parsed.data.email, parsed.data.locale);
  const status = { sent: 204, invalid: 400, too_many: 429, unavailable: 503 }[r];
  return new Response(null, { status });
}
