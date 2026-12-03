import { describe, expect, it } from "vitest";
import { accentWords } from "./accent";

describe("headline accent word", () => {
  it("colours the last word, or the one between stars", () => {
    expect(accentWords("Welcome to Lune").map((w) => w.accent)).toEqual([false, false, true]);
    expect(accentWords("Le café *du* coin").map((w) => w.word)).toEqual([
      "Le",
      "café",
      "du",
      "coin",
    ]);
    expect(accentWords("Le café *du* coin").map((w) => w.accent)).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });
});
