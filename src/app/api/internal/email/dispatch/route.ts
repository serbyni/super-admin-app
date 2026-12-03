import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/lib/auth/cron";
import { dispatchDueEmails } from "@/lib/data/email-dispatcher";

/**
 * GET /api/internal/email/dispatch — scheduled sweep that sends queued emails (retries and any
 * email whose immediate send was missed). Called by Vercel Cron with
 * `Authorization: Bearer <CRON_SECRET>`; anything else gets 401.
 */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const result = await dispatchDueEmails(50);
  return NextResponse.json(result, { status: result.status === "not_configured" ? 503 : 200 });
}
