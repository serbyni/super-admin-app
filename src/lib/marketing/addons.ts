import { z } from "zod";

/*
 * Marketing add-ons (same keys as platform.addon_keys() in SQL): sold per café, activated by
 * Serbi admins after the owner's request. Prices come from the database (null = "Contact us").
 */

export const ADDON_KEYS = ["loyalty", "wheel", "promo"] as const;
export type AddonKey = (typeof ADDON_KEYS)[number];
export const isAddonKey = (v: unknown): v is AddonKey =>
  typeof v === "string" && (ADDON_KEYS as readonly string[]).includes(v);

/** Icon of each add-on (Material Symbols). */
export const ADDON_ICON: Record<AddonKey, string> = {
  loyalty: "loyalty",
  wheel: "casino",
  promo: "confirmation_number",
};

/** Feature lines shown on the add-on cards (texts: marketing.addons.<key>.points.<n>). */
export const ADDON_POINTS: Record<AddonKey, readonly string[]> = {
  loyalty: ["earn", "rewards", "members"],
  wheel: ["spins", "prizes", "odds"],
  promo: ["codes", "limits", "stats"],
};

const price = z
  .union([z.number(), z.string()])
  .nullable()
  .transform((v) => (v === null ? null : Number(v)));

export const addonPriceSchema = z.object({
  key: z.enum(ADDON_KEYS),
  price,
  currency: z.string().nullable(),
});
export type AddonPrice = z.infer<typeof addonPriceSchema>;

export const cafeAddonSchema = addonPriceSchema.extend({
  available: z.boolean(),
  status: z.enum(["requested", "active"]).nullable(),
  note: z.string(),
  requestedAt: z.string().nullable(),
  activatedAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  last: z
    .object({
      status: z.enum(["declined", "ended"]),
      note: z.string(),
      at: z.string().nullable(),
    })
    .nullable(),
});
export type CafeAddon = z.infer<typeof cafeAddonSchema>;

export const adminAddonSchema = addonPriceSchema.extend({
  available: z.boolean(),
  active: z.number(),
  requested: z.number(),
});
export type AdminAddon = z.infer<typeof adminAddonSchema>;

export type AddonRowStatus = "requested" | "active" | "declined" | "ended";
export type AdminAddonRequest = {
  id: string;
  cafeSlug: string;
  cafeName: string;
  addon: AddonKey;
  status: AddonRowStatus;
  note: string;
  decisionNote: string;
  ownerEmail: string | null;
  requestedAt: string | null;
  activatedAt: string | null;
  endsAt: string | null;
  decidedAt: string | null;
  createdAt: string;
};

/** Admin form: price (empty = "Contact us") with a 3-letter currency. */
export const addonPriceFormSchema = z
  .object({
    price: z
      .string()
      .trim()
      .regex(/^(\d{1,6}([.,]\d{1,3})?)?$/, "price"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^([A-Z]{3})?$/, "currency"),
    available: z.boolean(),
  })
  .refine((v) => (v.price === "") === (v.currency === ""), {
    message: "currency",
    path: ["currency"],
  })
  .transform((v) => ({
    price: v.price === "" ? null : Number(v.price.replace(",", ".")),
    currency: v.currency === "" ? null : v.currency,
    available: v.available,
  }));
