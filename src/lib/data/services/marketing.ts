import "server-only";
import { cacheLife, cacheTag, updateTag } from "next/cache";
import { z } from "zod";
import {
  addonPriceSchema,
  adminAddonSchema,
  cafeAddonSchema,
  type AddonKey,
  type AddonPrice,
  type AddonRowStatus,
  type AdminAddon,
  type AdminAddonRequest,
  type CafeAddon,
} from "@/lib/marketing/addons";
import {
  memberSchema,
  myLoyaltySchema,
  type Member,
  type MyLoyalty,
  type RewardValues,
} from "@/lib/marketing/loyalty";
import { myPromoCodesSchema, type MyPromoCodes } from "@/lib/marketing/promo";
import { myWheelSchema, type MyWheel, type WheelValues } from "@/lib/marketing/wheel";
import { createPublicClient } from "@/lib/supabase/public";
import { unwrap } from "../errors";
import type { LazyDb } from "../types";

/** Cache tag of the public prices (pricing page); admin price changes refresh it. */
export const ADDON_PRICES_TAG = "addon-prices";

async function cachedAddonPrices(): Promise<AddonPrice[]> {
  "use cache";
  cacheTag(ADDON_PRICES_TAG);
  cacheLife("hours");
  const raw = unwrap("get_addon_prices", await createPublicClient().rpc("get_addon_prices"));
  return z.array(addonPriceSchema).parse(raw);
}

/**
 * Marketing add-ons (loyalty, wheel, promo). Errors: DataError "invalid_input" | "conflict"
 * (already requested or active) | "invalid_status" (nothing to decline / end / cancel).
 */
export class MarketingService {
  constructor(private readonly db: LazyDb) {}

  /* ── Public ── */

  /** Prices for the pricing page (cached; null price = "Contact us"). */
  prices(): Promise<AddonPrice[]> {
    return cachedAddonPrices();
  }

  /* ── Café team ── */

  /** The café's add-ons with their state (marketing.read). */
  async mine(slug: string): Promise<CafeAddon[]> {
    const raw = unwrap(
      "get_my_addons",
      await (await this.db()).rpc("get_my_addons", { p_slug: slug }),
    );
    return z.array(cafeAddonSchema).parse(raw);
  }

  /** Owner only: asks Serbi to activate an add-on; the admins are notified. */
  async request(slug: string, addon: AddonKey, note: string): Promise<void> {
    unwrap(
      "request_my_addon",
      await (
        await this.db()
      ).rpc("request_my_addon", { p_slug: slug, p_addon: addon, p_note: note }),
    );
  }

  /** Owner only: withdraws a pending request. */
  async cancelRequest(slug: string, addon: AddonKey): Promise<void> {
    unwrap(
      "cancel_my_addon_request",
      await (await this.db()).rpc("cancel_my_addon_request", { p_slug: slug, p_addon: addon }),
    );
  }

  /* ── Promo codes (marketing.read / marketing.edit; saving needs the add-on) ── */

  async promoCodes(slug: string): Promise<MyPromoCodes> {
    const raw = unwrap(
      "get_my_promo_codes",
      await (await this.db()).rpc("get_my_promo_codes", { p_slug: slug }),
    );
    return myPromoCodesSchema.parse(raw);
  }

  /** Creates (id null) or updates; returns the id. Errors: addon_inactive | invalid_input | conflict. */
  async savePromoCode(
    slug: string,
    id: string | null,
    v: {
      code: string;
      kind: string;
      value: number | null;
      maxDiscount: number | null;
      itemId: string | null;
      minSubtotal: number | null;
      startsAt: string | null;
      endsAt: string | null;
      maxUses: number | null;
      maxPerCustomer: number | null;
      isActive: boolean;
      note: string;
    },
  ): Promise<string> {
    // The SQL function accepts nulls; the generated argument types cannot express that.
    const n = <T>(x: T | null) => x as T;
    return unwrap(
      "save_my_promo_code",
      await (
        await this.db()
      ).rpc("save_my_promo_code", {
        p_slug: slug,
        p_id: n(id),
        p_code: v.code,
        p_kind: v.kind,
        p_value: n(v.value),
        p_max_discount: n(v.maxDiscount),
        p_item_id: n(v.itemId),
        p_min_subtotal: n(v.minSubtotal),
        p_starts_at: n(v.startsAt),
        p_ends_at: n(v.endsAt),
        p_max_uses: n(v.maxUses),
        p_max_per_customer: n(v.maxPerCustomer),
        p_is_active: v.isActive,
        p_note: v.note,
      }),
    );
  }

  async deletePromoCode(slug: string, id: string): Promise<void> {
    unwrap(
      "delete_my_promo_code",
      await (await this.db()).rpc("delete_my_promo_code", { p_slug: slug, p_id: id }),
    );
  }

  /* ── Loyalty (marketing.read / marketing.edit; saving needs the add-on) ── */

  async loyalty(slug: string): Promise<MyLoyalty> {
    const raw = unwrap(
      "get_my_loyalty",
      await (await this.db()).rpc("get_my_loyalty", { p_slug: slug }),
    );
    return myLoyaltySchema.parse(raw);
  }

  async saveLoyaltyProgram(
    slug: string,
    p: { enabled: boolean; pointsPerUnit: number; welcomePoints: number },
  ): Promise<void> {
    unwrap(
      "save_my_loyalty_program",
      await (
        await this.db()
      ).rpc("save_my_loyalty_program", {
        p_slug: slug,
        p_enabled: p.enabled,
        p_points_per_unit: p.pointsPerUnit,
        p_welcome_points: p.welcomePoints,
      }),
    );
  }

  async saveReward(slug: string, id: string | null, r: RewardValues): Promise<string> {
    const n = <T>(x: T | null) => x as T;
    return unwrap(
      "save_my_loyalty_reward",
      await (
        await this.db()
      ).rpc("save_my_loyalty_reward", {
        p_slug: slug,
        p_id: n(id),
        p_name: r.name,
        p_i18n: r.i18n,
        p_cost: r.costPoints,
        p_kind: r.kind,
        p_value: r.value,
        p_max_discount: n(r.maxDiscount),
        p_item_id: n(r.itemId),
        p_is_active: r.isActive,
      }),
    );
  }

  async deleteReward(slug: string, id: string): Promise<void> {
    unwrap(
      "delete_my_loyalty_reward",
      await (await this.db()).rpc("delete_my_loyalty_reward", { p_slug: slug, p_id: id }),
    );
  }

  /** Members, most recently seen first (optional e-mail search). */
  async members(slug: string, search = ""): Promise<Member[]> {
    const raw = unwrap(
      "get_my_customers",
      await (
        await this.db()
      ).rpc("get_my_customers", { p_slug: slug, p_search: search, p_limit: 200 }),
    );
    return z.array(memberSchema).parse(raw);
  }

  async adjustPoints(slug: string, customerId: string, delta: number, note: string): Promise<void> {
    unwrap(
      "adjust_my_customer_points",
      await (
        await this.db()
      ).rpc("adjust_my_customer_points", {
        p_slug: slug,
        p_customer: customerId,
        p_delta: delta,
        p_note: note,
      }),
    );
  }

  /* ── Lucky wheel (marketing.read / marketing.edit; saving needs the add-on) ── */

  async wheel(slug: string): Promise<MyWheel> {
    const raw = unwrap(
      "get_my_wheel",
      await (await this.db()).rpc("get_my_wheel", { p_slug: slug }),
    );
    return myWheelSchema.parse(raw);
  }

  async saveWheel(slug: string, w: WheelValues): Promise<void> {
    unwrap(
      "save_my_wheel",
      await (
        await this.db()
      ).rpc("save_my_wheel", {
        p_slug: slug,
        p_enabled: w.enabled,
        p_after_order: w.afterOrder,
        p_daily: w.daily,
        // The SQL function accepts null (= no points spins).
        p_points_cost: w.pointsCost as number,
        p_prize_days: w.prizeDays,
        p_slices: w.slices,
      }),
    );
  }

  /* ── Super admin ── */

  async adminRequests(status: AddonRowStatus | null): Promise<AdminAddonRequest[]> {
    const rows = unwrap(
      "admin_list_addon_requests",
      await (await this.db()).rpc("admin_list_addon_requests", { p_status: status as string }),
    );
    return rows.map((r) => ({
      id: r.id,
      cafeSlug: r.cafe_slug,
      cafeName: r.cafe_name,
      addon: r.addon as AddonKey,
      status: r.status as AddonRowStatus,
      note: r.note,
      decisionNote: r.decision_note,
      ownerEmail: r.owner_email,
      requestedAt: r.requested_at,
      activatedAt: r.activated_at,
      endsAt: r.ends_at,
      decidedAt: r.decided_at,
      createdAt: r.created_at,
    }));
  }

  async adminCafe(slug: string): Promise<CafeAddon[] | null> {
    const raw = unwrap(
      "admin_get_cafe_addons",
      await (await this.db()).rpc("admin_get_cafe_addons", { p_slug: slug }),
    );
    return raw ? z.array(cafeAddonSchema).parse(raw) : null;
  }

  /** activate (optionally until endsAt; on an active add-on: new end date) | decline | end. */
  async adminSet(
    slug: string,
    addon: AddonKey,
    action: "activate" | "decline" | "end",
    endsAt: string | null,
    note: string,
  ): Promise<void> {
    unwrap(
      "admin_set_cafe_addon",
      await (
        await this.db()
      ).rpc("admin_set_cafe_addon", {
        p_slug: slug,
        p_addon: addon,
        p_action: action,
        // The SQL function accepts null (= no end date); generated arg types cannot express that.
        p_ends_at: endsAt as string,
        p_note: note,
      }),
    );
  }

  async adminCatalogue(): Promise<AdminAddon[]> {
    const raw = unwrap("admin_list_addons", await (await this.db()).rpc("admin_list_addons"));
    return z.array(adminAddonSchema).parse(raw);
  }

  async adminSetAddon(
    key: AddonKey,
    price: number | null,
    currency: string | null,
    available: boolean,
  ): Promise<void> {
    unwrap(
      "admin_set_addon",
      await (
        await this.db()
      ).rpc("admin_set_addon", {
        p_key: key,
        p_price: price as number,
        p_currency: currency as string,
        p_available: available,
      }),
    );
    updateTag(ADDON_PRICES_TAG);
  }
}
