import { z } from "zod";

/** Why the customer calls a waiter. */
export const WAITER_REASONS = ["question", "bill", "help", "other"] as const;
export type WaiterReason = (typeof WAITER_REASONS)[number];
export const WAITER_NOTE_MAX = 140;

/** Staff board: a call still open or accepted (oldest first). */
export const waiterCallSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  orderNumber: z.coerce.number(),
  tableLabel: z.string().nullable(),
  reason: z.enum(WAITER_REASONS),
  note: z.string(),
  status: z.enum(["open", "accepted"]),
  createdAt: z.string(),
  acceptedAt: z.string().nullable(),
  acceptedByMe: z
    .boolean()
    .nullable()
    .transform((v) => v === true),
  acceptedBy: z.string().nullable(),
});
export type WaiterCall = z.infer<typeof waiterCallSchema>;
export const waiterCallsSchema = z.array(waiterCallSchema);
