import { z } from "zod";
import type { OccasionRule } from "./dates";
import {
  OCCASION_PARTS,
  OCCASION_SLOTS,
  assetRowSchema,
  triSchema,
  type OccasionDecor,
  type Tri,
} from "./schema";

/* Owner (Website › Occasion) and admin console shapes. */

/** An occasion period the owner can set up now (from its notice day until it ends). */
export const myOccasionRowSchema = z.object({
  windowId: z.string(),
  key: z.string(),
  name: triSchema,
  defaultGreeting: triSchema,
  startsOn: z.string(),
  endsOn: z.string(),
  live: z.boolean(),
  enabled: z.boolean(),
  parts: z.array(z.enum(OCCASION_PARTS)),
  greeting: triSchema,
  assets: z.array(assetRowSchema),
});
export type MyOccasion = Omit<z.infer<typeof myOccasionRowSchema>, "assets"> & {
  decor: OccasionDecor;
};

/** Owner's greeting: each language at most 60 characters; empty ones fall back to the default. */
export const greetingSchema = triSchema.refine(
  (g) => Object.values(g).every((v) => (v ?? "").length <= 60),
  "greeting",
);

/** Drops empty languages so the default greeting shows for them. */
export function cleanTri(t: Tri): Tri {
  return Object.fromEntries(
    Object.entries(t)
      .map(([k, v]) => [k, (v ?? "").trim()])
      .filter(([, v]) => v),
  );
}

export const ruleSchema: z.ZodType<OccasionRule> = z.union([
  z.object({
    type: z.literal("hijri"),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(30),
    days: z.number().int().min(1).max(60),
  }),
  z.object({
    type: z.literal("fixed"),
    from: z.string().regex(/^\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{2}-\d{2}$/),
  }),
]);

export const adminOccasionSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: triSchema,
  greeting: triSchema,
  rule: ruleSchema,
  noticeDays: z.number(),
  priority: z.number(),
  isActive: z.boolean(),
  assets: z.array(assetRowSchema.extend({ options: z.unknown().optional() })),
  windows: z.array(
    z.object({
      id: z.string(),
      startsOn: z.string(),
      endsOn: z.string(),
      adjusted: z.boolean(),
      announced: z.boolean(),
      cafes: z.number(),
    }),
  ),
});
export type AdminOccasion = z.infer<typeof adminOccasionSchema>;

/** Admin edit form of an occasion. */
export const occasionFormSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/),
  name: triSchema.refine((n) => !!(n.fr?.trim() || n.en?.trim()), "name"),
  greeting: greetingSchema,
  rule: ruleSchema,
  noticeDays: z.number().int().min(0).max(60),
  priority: z.number().int().min(0).max(100),
  isActive: z.boolean(),
});
export type OccasionForm = z.infer<typeof occasionFormSchema>;

/** Which file types each slot takes (uploads). Animations: Lottie JSON. */
export const SLOT_KINDS: Record<(typeof OCCASION_SLOTS)[number], ("image" | "svg" | "lottie")[]> = {
  background: ["svg", "image"],
  ambient: ["lottie", "svg", "image"],
  card: ["lottie", "svg", "image"],
  button: ["svg", "image"],
  header: ["svg", "image"],
  banner: ["svg", "image"],
  book: ["svg", "image"],
  empty: ["svg", "image", "lottie"],
};

export const UPLOAD_TYPES: Record<string, { kind: "image" | "svg" | "lottie"; ext: string }> = {
  "image/svg+xml": { kind: "svg", ext: "svg" },
  "application/json": { kind: "lottie", ext: "json" },
  "image/webp": { kind: "image", ext: "webp" },
  "image/png": { kind: "image", ext: "png" },
};
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
