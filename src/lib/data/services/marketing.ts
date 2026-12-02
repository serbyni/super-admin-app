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
import { myPromoCodesSchema, type MyPromoCodes } from "@/lib/marketing/promo";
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
