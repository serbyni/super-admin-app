import { z } from "zod";
import { PROMO_KINDS } from "./promo";

/*
 * Loyalty points (add-on "loyalty"). Same rules as the loyalty functions in SQL: points per
 * currency unit paid (when the order is served), welcome points, rewards bought with points
 * (% with optional cap, amount, or one free item) that become single-use vouchers.
 */

const num = z.coerce.number();
const numOrNull = z
  .union([z.number(), z.string()])
  .nullable()
  .transform((v) => (v === null ? null : Number(v)));
const i18nSchema = z.record(z.string(), z.object({ name: z.string().optional() })).catch({});

export const rewardSchema = z.object({
  id: z.string(),
  name: z.string(),
  i18n: i18nSchema,
  costPoints: num,
  kind: z.enum(PROMO_KINDS),
  value: num,
  maxDiscount: numOrNull,
  itemId: z.string().nullable(),
  itemName: z.string().nullable(),
  isActive: z.boolean(),
  redeemed: num,
  used: num,
});
export type Reward = z.infer<typeof rewardSchema>;

export const myLoyaltySchema = z.object({
  active: z.boolean(),
  program: z.object({ enabled: z.boolean(), pointsPerUnit: num, welcomePoints: num }),
  rewards: z.array(rewardSchema),
  stats: z.object({
    members: num,
    earned: num,
    redeemed: num,
    outstanding: num,
    vouchersUsed: num,
  }),
});
export type MyLoyalty = z.infer<typeof myLoyaltySchema>;

export const memberSchema = z.object({
  customerId: z.string(),
  email: z.string(),
  points: num,
  lifetime: num,
  joinedAt: z.string(),
  lastSeenAt: z.string(),
  orders: num,
  spent: num,
});
export type Member = z.infer<typeof memberSchema>;

const decimal = (max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine((v) => /^\d+(\.\d{1,3})?$/.test(v) && Number(v) > 0 && Number(v) <= max)
    .transform(Number);
const int = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => /^-?\d+$/.test(v) && Number(v) >= min && Number(v) <= max)
    .transform(Number);

export const programFormSchema = z.object({
  enabled: z.boolean(),
  pointsPerUnit: decimal(1000),
  welcomePoints: int(0, 100000),
});
export type ProgramForm = z.input<typeof programFormSchema>;

export const rewardFormSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    nameEn: z.string().trim().max(60),
    nameFr: z.string().trim().max(60),
    nameAr: z.string().trim().max(60),
    costPoints: int(1, 1000000),
    kind: z.enum(PROMO_KINDS),
    value: z.string().trim(),
    maxDiscount: z.string().trim(),
    itemId: z.string(),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const n = Number(v.value.replace(",", "."));
    if (v.kind === "percent" && !(Number.isFinite(n) && n >= 1 && n <= 100))
      ctx.addIssue({ code: "custom", path: ["value"], message: "value" });
    if (v.kind === "fixed" && !(Number.isFinite(n) && n > 0 && n <= 100000))
      ctx.addIssue({ code: "custom", path: ["value"], message: "value" });
    if (v.kind === "free_item" && !/^[0-9a-f-]{36}$/.test(v.itemId))
      ctx.addIssue({ code: "custom", path: ["itemId"], message: "itemId" });
    const m = Number(v.maxDiscount.replace(",", "."));
    if (v.kind === "percent" && v.maxDiscount !== "" && !(Number.isFinite(m) && m > 0))
      ctx.addIssue({ code: "custom", path: ["maxDiscount"], message: "maxDiscount" });
  })
  .transform((v) => ({
    name: v.name,
    i18n: Object.fromEntries(
      (
        [
          ["en", v.nameEn],
          ["fr", v.nameFr],
          ["ar", v.nameAr],
        ] as const
      )
        .filter(([, s]) => s !== "")
        .map(([l, s]) => [l, { name: s }]),
    ),
    costPoints: v.costPoints,
    kind: v.kind,
    value: v.kind === "free_item" ? 0 : Number(v.value.replace(",", ".")),
    maxDiscount:
      v.kind === "percent" && v.maxDiscount !== "" ? Number(v.maxDiscount.replace(",", ".")) : null,
    itemId: v.kind === "free_item" ? v.itemId : null,
    isActive: v.isActive,
  }));
export type RewardForm = z.input<typeof rewardFormSchema>;
export type RewardValues = z.output<typeof rewardFormSchema>;

export const adjustFormSchema = z.object({
  delta: int(-1000000, 1000000).refine((n) => n !== 0),
  note: z.string().trim().max(200),
});

/** Points a customer earns for an amount paid (same rounding as SQL: down to a whole point). */
export const pointsFor = (amount: number, perUnit: number) => Math.floor(amount * perUnit + 1e-9);
