import { describe, expect, it } from "vitest";
import {
  dayIn,
  dayOf,
  generatePromoCode,
  promoFormSchema,
  promoState,
  type PromoCode,
} from "./promo";

const base: PromoCode = {
  id: "1",
  code: "SUMMER",
  kind: "percent",
  value: 10,
  maxDiscount: null,
  itemId: null,
  itemName: null,
  minSubtotal: 0,
  startsAt: null,
  endsAt: null,
  maxUses: null,
  maxPerCustomer: null,
  uses: 0,
  isActive: true,
  note: "",
  createdAt: "2026-12-01T00:00:00Z",
  orders: 0,
  discountTotal: 0,
  salesTotal: 0,
};
const form = {
  code: " summer-26 ",
  kind: "percent" as const,
  value: "10",
  maxDiscount: "",
  itemId: "",
  minSubtotal: "",
  startsOn: "",
  endsOn: "",
  maxUses: "",
  maxPerCustomer: "",
  isActive: true,
  note: "",
};

describe("promo codes", () => {
  it("tells what customers get now", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    expect(promoState(base, now)).toBe("active");
    expect(promoState({ ...base, isActive: false }, now)).toBe("paused");
    expect(promoState({ ...base, startsAt: "2026-12-11T00:00:00Z" }, now)).toBe("scheduled");
    expect(promoState({ ...base, endsAt: "2026-12-10T00:00:00Z" }, now)).toBe("expired");
    expect(promoState({ ...base, maxUses: 5, uses: 5 }, now)).toBe("used_up");
  });

  it("validates the form like the database", () => {
    const ok = promoFormSchema.parse(form);
    expect(ok.code).toBe("SUMMER-26");
    expect(ok.value).toBe(10);
    expect(ok.maxUses).toBeNull();
    expect(promoFormSchema.safeParse({ ...form, value: "150" }).success).toBe(false);
    expect(promoFormSchema.safeParse({ ...form, code: "a!" }).success).toBe(false);
    expect(promoFormSchema.safeParse({ ...form, kind: "free_item" }).success).toBe(false);
    expect(
      promoFormSchema.safeParse({ ...form, startsOn: "2026-12-10", endsOn: "2026-12-09" }).success,
    ).toBe(false);
    expect(promoFormSchema.parse({ ...form, kind: "fixed", value: "2,5" }).value).toBe(2.5);
  });

  it("generates readable codes", () => {
    expect(generatePromoCode(8)).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });

  it("turns days into café-time instants and back", () => {
    expect(dayIn("2026-12-10", "Africa/Tunis")).toBe("2026-12-09T23:00:00.000Z");
    expect(dayIn("2026-12-10", "Africa/Tunis", true)).toBe("2026-12-10T23:00:00.000Z");
    expect(dayOf("2026-12-10T23:00:00.000Z", "Africa/Tunis", true)).toBe("2026-12-10");
    expect(dayOf("2026-12-09T23:00:00.000Z", "Africa/Tunis")).toBe("2026-12-10");
  });
});
