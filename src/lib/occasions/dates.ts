/*
 * Occasion dates. Islamic occasions follow the Hijri calendar (Umm al-Qura, from the platform's
 * Intl data: no library), so they move every Gregorian year — and some years have two (e.g.
 * Ramadan 2030: 5 Jan and 26 Dec). Seasonal / civil occasions use fixed dates, possibly across
 * the new year (Winter: 1 Dec → 28 Feb). Dates are plain "yyyy-mm-dd" days (café local time).
 */

export type OccasionRule =
  | { type: "hijri"; month: number; day: number; days: number }
  | { type: "fixed"; from: string; to: string };

export type OccasionWindow = { startsOn: string; endsOn: string };

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

const hijriFormat = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

/** Hijri {year, month, day} of a UTC day. */
export function toHijri(t: number): { year: number; month: number; day: number } {
  const parts = Object.fromEntries(
    hijriFormat
      .formatToParts(new Date(t))
      .filter((p) => p.type === "year" || p.type === "month" || p.type === "day")
      .map((p) => [p.type, Number(p.value.replace(/\D/g, ""))]),
  );
  return { year: parts.year, month: parts.month, day: parts.day };
}

/** Periods of an occasion that START in Gregorian year `year`. */
export function windowsInYear(rule: OccasionRule, year: number): OccasionWindow[] {
  if (rule.type === "fixed") {
    const [fm, fd] = rule.from.split("-").map(Number);
    const [tm, td] = rule.to.split("-").map(Number);
    const start = Date.UTC(year, fm - 1, fd);
    // A period ending "before" it starts runs into the next year.
    const crosses = tm < fm || (tm === fm && td < fd);
    const end = Date.UTC(crosses ? year + 1 : year, tm - 1, td);
    return [{ startsOn: iso(start), endsOn: iso(end) }];
  }
  const out: OccasionWindow[] = [];
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) {
    const h = toHijri(t);
    if (h.month === rule.month && h.day === rule.day) {
      out.push({ startsOn: iso(t), endsOn: iso(t + (rule.days - 1) * DAY) });
    }
  }
  return out;
}

/** The day `days` before `on` (when owners are told an occasion is coming). */
export function daysBefore(on: string, days: number): string {
  return iso(Date.parse(`${on}T00:00:00Z`) - days * DAY);
}

/** Is `today` within the period (inclusive)? */
export const within = (today: string, w: OccasionWindow) =>
  today >= w.startsOn && today <= w.endsOn;

/** The default occasions (rows of platform.occasions). */
export const DEFAULT_RULES: Record<string, OccasionRule> = {
  ramadan: { type: "hijri", month: 9, day: 1, days: 30 },
  eid_fitr: { type: "hijri", month: 10, day: 1, days: 3 },
  eid_adha: { type: "hijri", month: 12, day: 10, days: 4 },
  christmas: { type: "fixed", from: "12-15", to: "12-31" },
  summer: { type: "fixed", from: "06-21", to: "09-15" },
  winter: { type: "fixed", from: "12-01", to: "02-28" },
};
