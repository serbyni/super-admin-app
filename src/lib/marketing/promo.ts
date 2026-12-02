import { z } from "zod";

/*
 * Promo codes (add-on "promo"). Same rules as platform.promo_codes / save_my_promo_code in SQL:
 * code A–Z 0–9 "-" (3–20), percent 1–100 (optional cap), fixed amount, or one free menu item;
 * optional dates, minimum order, total uses and uses per customer (needs sign-in).
 */

export const PROMO_KINDS = ["percent", "fixed", "free_item"] as const;
export type PromoKind = (typeof PROMO_KINDS)[number];

const num = z.coerce.number();
const numOrNull = z
  .union([z.number(), z.string()])
  .nullable()
  .transform((v) => (v === null ? null : Number(v)));

export const promoCodeSchema = z.object({
  id: z.string(),
  code: z.string(),
  kind: z.enum(PROMO_KINDS),
  value: num,
  maxDiscount: numOrNull,
  itemId: z.string().nullable(),
  itemName: z.string().nullable(),
  minSubtotal: num,
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  maxUses: z.number().nullable(),
  maxPerCustomer: z.number().nullable(),
  uses: z.number(),
  isActive: z.boolean(),
  note: z.string(),
  createdAt: z.string(),
  orders: num,
  discountTotal: num,
  salesTotal: num,
});
export type PromoCode = z.infer<typeof promoCodeSchema>;

export const myPromoCodesSchema = z.object({
  active: z.boolean(),
  codes: z.array(promoCodeSchema),
});
export type MyPromoCodes = z.infer<typeof myPromoCodesSchema>;

export type PromoState = "active" | "paused" | "scheduled" | "expired" | "used_up";

/** What customers get now: paused by the owner, not started, over, all uses taken, or active. */
export function promoState(p: PromoCode, now = Date.now()): PromoState {
  if (!p.isActive) return "paused";
  if (p.startsAt && Date.parse(p.startsAt) > now) return "scheduled";
  if (p.endsAt && Date.parse(p.endsAt) <= now) return "expired";
  if (p.maxUses !== null && p.uses >= p.maxUses) return "used_up";
  return "active";
}

/** A random, easy-to-read code (no 0/O, 1/I). */
export function generatePromoCode(length = 8, random: () => number = Math.random): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
}

const optionalNumber = (max: number, min = 0) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine(
      (v) => v === "" || (/^\d+(\.\d{1,3})?$/.test(v) && Number(v) >= min && Number(v) <= max),
    )
    .transform((v) => (v === "" ? null : Number(v)));
const optionalInt = (max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max))
    .transform((v) => (v === "" ? null : Number(v)));
const date = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v))
  .transform((v) => v || null);

/** Owner form (strings from inputs) → values for save_my_promo_code. Messages = field names. */
export const promoFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,20}$/),
    kind: z.enum(PROMO_KINDS),
    value: optionalNumber(100000),
    maxDiscount: optionalNumber(100000),
    itemId: z.string(),
    minSubtotal: optionalNumber(100000),
    startsOn: date,
    endsOn: date,
    maxUses: optionalInt(1000000),
    maxPerCustomer: optionalInt(1000),
    isActive: z.boolean(),
    note: z.string().trim().max(200),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "percent" && (v.value === null || v.value < 1 || v.value > 100))
      ctx.addIssue({ code: "custom", path: ["value"], message: "value" });
    if (v.kind === "fixed" && (v.value === null || v.value <= 0))
      ctx.addIssue({ code: "custom", path: ["value"], message: "value" });
    if (v.kind === "free_item" && !/^[0-9a-f-]{36}$/.test(v.itemId))
      ctx.addIssue({ code: "custom", path: ["itemId"], message: "itemId" });
    if (v.kind === "percent" && v.maxDiscount === 0)
      ctx.addIssue({ code: "custom", path: ["maxDiscount"], message: "maxDiscount" });
    if (v.startsOn && v.endsOn && v.endsOn < v.startsOn)
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "endsOn" });
  });
export type PromoForm = z.input<typeof promoFormSchema>;
export type PromoValues = z.output<typeof promoFormSchema>;

/**
 * Midnight of `day` (yyyy-mm-dd) in time zone `tz`, as an ISO string. `endOfDay` gives the next
 * midnight (the code works the whole last day).
 */
export function dayIn(day: string, tz: string, endOfDay = false): string {
  const [y, m, d] = day.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d + (endOfDay ? 1 : 0));
  // Offset of the zone at that moment: format the UTC instant in the zone and compare.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utc));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asZone = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return new Date(utc - (asZone - utc)).toISOString();
}

/** ISO instant → yyyy-mm-dd in time zone `tz` (for the date inputs); endOfDay: the day before. */
export function dayOf(iso: string | null, tz: string, endOfDay = false): string {
  if (!iso) return "";
  const t = Date.parse(iso) - (endOfDay ? 1 : 0);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(t));
}
