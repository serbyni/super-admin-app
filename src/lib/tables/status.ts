import { z } from "zod";

/**
 * Live status of a table (Tables page): a waiter call still open wins, then an order waiting to
 * be accepted, then an order being handled; otherwise the table is free.
 */
export const TABLE_STATUSES = ["calling", "ordered", "in_progress", "free"] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

/** Table id → status, for busy tables only (the database leaves free tables out). */
export const tableStatusSchema = z.record(
  z.string(),
  z.enum(["calling", "ordered", "in_progress"]),
);
export type TableStatusMap = z.infer<typeof tableStatusSchema>;

export const statusOf = (map: TableStatusMap | null, id: string): TableStatus =>
  map?.[id] ?? "free";

/** Theme classes per status: list badge, plan table (SVG) and the colour token for 3D. */
export const STATUS_STYLE: Record<
  TableStatus,
  { icon: string; badge: string; plan: string; token: string }
> = {
  calling: {
    icon: "room_service",
    badge: "bg-error text-on-error",
    plan: "fill-error-container stroke-error",
    token: "--color-error",
  },
  ordered: {
    icon: "receipt_long",
    badge: "bg-info-container text-info",
    plan: "fill-info-container stroke-info",
    token: "--color-info",
  },
  in_progress: {
    icon: "local_cafe",
    badge: "bg-secondary-container text-on-secondary-container",
    plan: "fill-secondary-container stroke-primary",
    token: "--color-secondary-container",
  },
  free: {
    icon: "event_seat",
    badge: "bg-success-container text-success",
    plan: "fill-success-container stroke-success",
    token: "--color-success-container",
  },
};
