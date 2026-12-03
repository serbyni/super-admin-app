import { after } from "next/server";
import { z } from "zod";
import { notifyWaiterCall } from "@/lib/data/push-dispatcher";

const body = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,40}$/),
  token: z.string().regex(/^[0-9a-f]{32}$/),
});

/**
 * Called by cafe-app's server after a customer called a waiter: pushes it to the devices of the
 * café members who handle orders now. Same rules as /api/push/table-moved — the order token is
 * the secret and the database sends at most one push per call, only for a recent one. Always 204.
 */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (parsed.success) after(() => notifyWaiterCall(parsed.data.slug, parsed.data.token));
  return new Response(null, { status: 204 });
}
