import { describe, expect, it } from "vitest";
import { adjustFormSchema, pointsFor, programFormSchema, rewardFormSchema } from "./loyalty";

const reward = {
  name: "Café offert",
  nameEn: "Free coffee",
  nameFr: "",
  nameAr: "",
  costPoints: "50",
  kind: "free_item" as const,
  value: "",
  maxDiscount: "",
  itemId: "6f1c2b3a-1111-4222-8333-944455566677",
  isActive: true,
};

describe("loyalty", () => {
  it("earns whole points on the amount paid", () => {
    expect(pointsFor(13.5, 2)).toBe(27);
    expect(pointsFor(9.99, 1)).toBe(9);
    expect(pointsFor(4.5, 0.5)).toBe(2);
  });

  it("validates the program", () => {
    expect(
      programFormSchema.parse({ enabled: true, pointsPerUnit: "1,5", welcomePoints: "20" }),
    ).toEqual({ enabled: true, pointsPerUnit: 1.5, welcomePoints: 20 });
    expect(
      programFormSchema.safeParse({ enabled: true, pointsPerUnit: "0", welcomePoints: "0" })
        .success,
    ).toBe(false);
  });

  it("builds rewards with translated names", () => {
    const r = rewardFormSchema.parse(reward);
    expect(r.i18n).toEqual({ en: { name: "Free coffee" } });
    expect(r.value).toBe(0);
    expect(rewardFormSchema.safeParse({ ...reward, itemId: "" }).success).toBe(false);
    expect(
      rewardFormSchema.parse({ ...reward, kind: "percent", value: "20", maxDiscount: "3" }),
    ).toMatchObject({ value: 20, maxDiscount: 3, itemId: null });
    expect(rewardFormSchema.safeParse({ ...reward, kind: "percent", value: "120" }).success).toBe(
      false,
    );
  });

  it("adjusts by a non-zero whole number", () => {
    expect(adjustFormSchema.parse({ delta: "-10", note: "" }).delta).toBe(-10);
    expect(adjustFormSchema.safeParse({ delta: "0", note: "" }).success).toBe(false);
  });
});
