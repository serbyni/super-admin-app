import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, daysBefore, windowsInYear, within } from "./dates";

describe("occasion dates", () => {
  it("follows the Hijri calendar for Islamic occasions", () => {
    expect(windowsInYear(DEFAULT_RULES.ramadan, 2026)).toEqual([
      { startsOn: "2026-02-18", endsOn: "2026-03-19" },
    ]);
    expect(windowsInYear(DEFAULT_RULES.eid_fitr, 2026)[0].startsOn).toBe("2026-03-20");
    expect(windowsInYear(DEFAULT_RULES.eid_adha, 2026)[0]).toEqual({
      startsOn: "2026-05-27",
      endsOn: "2026-05-30",
    });
    expect(windowsInYear(DEFAULT_RULES.ramadan, 2027)[0].startsOn).toBe("2027-02-08");
  });

  it("finds both Ramadans of 2030", () => {
    expect(windowsInYear(DEFAULT_RULES.ramadan, 2030).map((w) => w.startsOn)).toEqual([
      "2030-01-05",
      "2030-12-26",
    ]);
  });

  it("uses fixed dates, across the new year when needed", () => {
    expect(windowsInYear(DEFAULT_RULES.christmas, 2026)).toEqual([
      { startsOn: "2026-12-15", endsOn: "2026-12-31" },
    ]);
    expect(windowsInYear(DEFAULT_RULES.winter, 2026)).toEqual([
      { startsOn: "2026-12-01", endsOn: "2027-02-28" },
    ]);
  });

  it("computes notice days and today's check", () => {
    expect(daysBefore("2026-03-01", 7)).toBe("2026-02-22");
    const w = { startsOn: "2026-12-15", endsOn: "2026-12-31" };
    expect(within("2026-12-15", w)).toBe(true);
    expect(within("2027-01-01", w)).toBe(false);
  });
});
