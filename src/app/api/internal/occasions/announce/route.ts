import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/lib/auth/cron";
import { announceOccasions } from "@/lib/data/occasion-jobs";

/**
 * GET /api/internal/occasions/announce — daily (Vercel Cron, `Authorization: Bearer
 * <CRON_SECRET>`): adds the coming periods of each occasion (Hijri ones move every year) and
 * tells café owners about the periods whose notice starts.
 */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await announceOccasions();
  return NextResponse.json(result, { status: result.status === "not_configured" ? 503 : 200 });
}
