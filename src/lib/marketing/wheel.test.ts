import { describe, expect, it } from "vitest";
import { chances, wheelFormSchema, type SliceRow } from "./wheel";

const rows: SliceRow[] = [
  { label: "-10 %", kind: "percent", value: "10", itemId: "", weight: "10" },
  { label: "-1 TND", kind: "fixed", value: "1", itemId: "", weight: "20" },
  { label: "+5 pts", kind: "points", value: "5", itemId: "", weight: "30" },
  { label: "Retente", kind: "nothing", value: "", itemId: "", weight: "40" },
];
const form = {
  enabled: true,
  afterOrder: true,
  daily: false,
  pointsSpin: false,
  pointsCost: "",
  prizeDays: "30",
  slices: rows,
};

describe("lucky wheel", () => {
  it("computes each slice's chance", () => {
    expect(chances([{ weight: 1 }, { weight: 3 }])).toEqual([25, 75]);
    expect(chances([{ weight: 0 }, { weight: 0 }])).toEqual([0, 0]);
    expect(chances([{ weight: 1 }, { weight: 2 }])).toEqual([33.3, 66.7]);
  });

  it("validates the wheel like the database", () => {
    const v = wheelFormSchema.parse(form);
    expect(v.pointsCost).toBeNull();
    expect(v.slices[3]).toMatchObject({ kind: "nothing", value: 0, weight: 40 });
    expect(wheelFormSchema.safeParse({ ...form, slices: rows.slice(0, 3) }).success).toBe(false);
    expect(wheelFormSchema.safeParse({ ...form, afterOrder: false, daily: false }).success).toBe(
      false,
    );
    expect(
      wheelFormSchema.safeParse({ ...form, slices: rows.map((r) => ({ ...r, weight: "0" })) })
        .success,
    ).toBe(false);
    expect(
      wheelFormSchema.safeParse({
        ...form,
        slices: [{ ...rows[0], value: "150" }, ...rows.slice(1)],
      }).success,
    ).toBe(false);
    expect(wheelFormSchema.parse({ ...form, pointsSpin: true, pointsCost: "50" }).pointsCost).toBe(
      50,
    );
  });
});
