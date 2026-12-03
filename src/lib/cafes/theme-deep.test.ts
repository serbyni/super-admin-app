import { describe, expect, it } from "vitest";
import { cafePalette } from "./theme";

/** WCAG relative luminance contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe("café palette: dark tones", () => {
  it.each(["#7a4a2a", "#c1121f", "#1d4ed8", "#16a34a", "#facc15"])(
    "text on the dark tone is readable (%s)",
    (seed) => {
      const c = cafePalette(seed);
      expect(contrast(c.deep, c.onDeep)).toBeGreaterThan(7);
      expect(contrast(c.deep, c.deepAccent)).toBeGreaterThan(4.5);
    },
  );
});
