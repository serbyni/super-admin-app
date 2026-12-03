import { z } from "zod";

/*
 * Lucky wheel (add-on "wheel"). Same rules as platform.check_wheel_slices / save_my_wheel in SQL:
 * 4–12 slices; each a % / amount / free item (a voucher valid N days), bonus points, or nothing;
 * a weight 0–1000 (chance = weight / total). Customers spin after a served order, once a day or
 * for points; the draw is made by the database.
 */

export const SLICE_KINDS = ["percent", "fixed", "free_item", "points", "nothing"] as const;
export type SliceKind = (typeof SLICE_KINDS)[number];
export const WHEEL_MIN = 4;
export const WHEEL_MAX = 12;

const i18n = z.record(z.string(), z.object({ label: z.string().optional() })).catch({});

export const sliceSchema = z.object({
  label: z.string(),
  i18n: i18n.default({}),
  kind: z.enum(SLICE_KINDS),
  value: z.coerce.number().default(0),
  maxDiscount: z.coerce.number().nullable().optional(),
  itemId: z.string().nullable().optional(),
  weight: z.coerce.number(),
});
export type Slice = z.infer<typeof sliceSchema>;

export const myWheelSchema = z.object({
  active: z.boolean(),
  loyalty: z.boolean(),
  config: z.object({
    enabled: z.boolean(),
    afterOrder: z.boolean(),
    daily: z.boolean(),
    pointsCost: z.number().nullable(),
    prizeDays: z.number(),
    slices: z.array(sliceSchema).catch([]),
  }),
  stats: z.object({
    spins: z.coerce.number(),
    week: z.coerce.number(),
    bySource: z.record(z.string(), z.coerce.number()).catch({}),
    prizesWon: z.coerce.number(),
    vouchersUsed: z.coerce.number(),
    discountGiven: z.coerce.number(),
  }),
});
export type MyWheel = z.infer<typeof myWheelSchema>;

/** Chance of each slice in % (one decimal); all 0 when no weight. */
export function chances(slices: { weight: number }[]): number[] {
  const total = slices.reduce((n, s) => n + Math.max(0, s.weight || 0), 0);
  return slices.map((s) =>
    total ? Math.round((Math.max(0, s.weight || 0) / total) * 1000) / 10 : 0,
  );
}

/** Editor row (strings from inputs). */
export type SliceRow = {
  label: string;
  kind: SliceKind;
  value: string;
  itemId: string;
  weight: string;
};

const rowSchema = z
  .object({
    label: z.string().trim().min(1).max(30),
    kind: z.enum(SLICE_KINDS),
    value: z.string().trim(),
    itemId: z.string(),
    weight: z
      .string()
      .trim()
      .regex(/^\d{1,4}$/),
  })
  .superRefine((r, ctx) => {
    const v = Number(r.value.replace(",", "."));
    const bad =
      (r.kind === "percent" && !(Number.isInteger(v) && v >= 1 && v <= 100)) ||
      (r.kind === "fixed" && !(Number.isFinite(v) && v > 0 && v <= 100000)) ||
      (r.kind === "points" && !(Number.isInteger(v) && v >= 1 && v <= 100000)) ||
      (r.kind === "free_item" && !/^[0-9a-f-]{36}$/.test(r.itemId));
    if (bad) ctx.addIssue({ code: "custom", path: ["value"], message: "value" });
    if (Number(r.weight) > 1000)
      ctx.addIssue({ code: "custom", path: ["weight"], message: "weight" });
  })
  .transform((r): Slice => ({
    label: r.label,
    i18n: {},
    kind: r.kind,
    value: r.kind === "nothing" || r.kind === "free_item" ? 0 : Number(r.value.replace(",", ".")),
    maxDiscount: null,
    itemId: r.kind === "free_item" ? r.itemId : null,
    weight: Number(r.weight),
  }));

export const wheelFormSchema = z
  .object({
    enabled: z.boolean(),
    afterOrder: z.boolean(),
    daily: z.boolean(),
    pointsSpin: z.boolean(),
    pointsCost: z.string().trim(),
    prizeDays: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/),
    slices: z.array(rowSchema).min(WHEEL_MIN).max(WHEEL_MAX),
  })
  .superRefine((v, ctx) => {
    if (v.pointsSpin && !/^\d{1,7}$/.test(v.pointsCost))
      ctx.addIssue({ code: "custom", path: ["pointsCost"], message: "pointsCost" });
    const days = Number(v.prizeDays);
    if (!(days >= 1 && days <= 365))
      ctx.addIssue({ code: "custom", path: ["prizeDays"], message: "prizeDays" });
    if (v.enabled && !v.afterOrder && !v.daily && !v.pointsSpin)
      ctx.addIssue({ code: "custom", path: ["rules"], message: "rules" });
    if (v.slices.every((s) => s.weight === 0))
      ctx.addIssue({ code: "custom", path: ["slices"], message: "weights" });
  })
  .transform((v) => ({
    enabled: v.enabled,
    afterOrder: v.afterOrder,
    daily: v.daily,
    pointsCost: v.pointsSpin ? Number(v.pointsCost) : null,
    prizeDays: Number(v.prizeDays),
    slices: v.slices,
  }));
export type WheelForm = z.input<typeof wheelFormSchema>;
export type WheelValues = z.output<typeof wheelFormSchema>;

export const toRow = (s: Slice): SliceRow => ({
  label: s.label,
  kind: s.kind,
  value: s.kind === "nothing" || s.kind === "free_item" ? "" : String(s.value),
  itemId: s.itemId ?? "",
  weight: String(s.weight),
});
