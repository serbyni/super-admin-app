import { z } from "zod";

/*
 * Occasions (Ramadan, Eid, Christmas, Summer…): seasonal decorations a café switches on for a
 * period. Shared shapes — keep this file identical in super-admin-app and cafe-app.
 */

/** Parts of the café site an occasion can decorate (the owner picks them). */
export const OCCASION_PARTS = [
  "background",
  "cards",
  "buttons",
  "header",
  "banner",
  "empty",
  "book",
] as const;
export type OccasionPart = (typeof OCCASION_PARTS)[number];

/** Files of an occasion, one per slot. Lottie animations have a still poster next to them (.svg). */
export const OCCASION_SLOTS = [
  "background",
  "ambient",
  "card",
  "button",
  "header",
  "banner",
  "book",
  "empty",
] as const;
export type OccasionSlot = (typeof OCCASION_SLOTS)[number];

export const triSchema = z.object({
  fr: z.string().optional(),
  en: z.string().optional(),
  ar: z.string().optional(),
});
/** A text in French, English and Arabic (some may be missing). */
export type Tri = z.infer<typeof triSchema>;

/** The text in `locale`, else French, English, Arabic. */
export function triText(t: Tri | null | undefined, locale: string): string {
  if (!t) return "";
  const own = t[locale as keyof Tri]?.trim();
  return own || t.fr?.trim() || t.en?.trim() || t.ar?.trim() || "";
}

export const assetRowSchema = z.object({
  slot: z.enum(OCCASION_SLOTS),
  kind: z.enum(["image", "svg", "lottie"]),
  path: z.string(),
  alt: z.string().default(""),
});
export type AssetRow = z.infer<typeof assetRowSchema>;

/** A file ready to show: its URL and, for animations, the still poster. */
export type OccasionAsset = {
  kind: "image" | "svg" | "lottie";
  url: string;
  poster: string | null;
  alt: string;
};

/** What the decorations need: the files, the parts to show and the greeting. */
export type OccasionDecor = {
  key: string;
  greeting: Tri;
  parts: OccasionPart[];
  assets: Partial<Record<OccasionSlot, OccasionAsset>>;
};

/** Resolves stored paths to URLs (`url(path)` = public URL in the "occasions" bucket). */
export function resolveAssets(
  rows: AssetRow[],
  url: (path: string) => string,
): OccasionDecor["assets"] {
  const out: OccasionDecor["assets"] = {};
  for (const r of rows)
    out[r.slot] = {
      kind: r.kind,
      url: url(r.path),
      poster: r.kind === "lottie" ? url(r.path.replace(/\.json$/, ".svg")) : null,
      alt: r.alt,
    };
  return out;
}

/** The café's occasion today, as get_public_occasion returns it (null: none). */
export const publicOccasionSchema = z
  .object({
    key: z.string(),
    name: triSchema,
    greeting: triSchema,
    parts: z.array(z.enum(OCCASION_PARTS)),
    endsOn: z.string(),
    assets: z.array(assetRowSchema),
  })
  .nullable();
export type PublicOccasion = NonNullable<z.infer<typeof publicOccasionSchema>>;
