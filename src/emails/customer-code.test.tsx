import { describe, expect, it } from "vitest";
import { renderCustomerCode } from "./customer-code";

const data = {
  code: "042917",
  cafeName: "Lune Bleue",
  locale: "fr",
  siteUrl: "https://dev.serbi.me",
};

describe("customer sign-in code e-mail", () => {
  it("shows the code in the customer's language", async () => {
    const r = await renderCustomerCode(data);
    expect(r.subject).toBe("042917 est votre code pour Lune Bleue");
    expect(r.text).toContain("042917");
    expect(r.text).toContain("10 minutes");
  });

  it("is right-to-left in Arabic, English for other languages", async () => {
    expect((await renderCustomerCode({ ...data, locale: "ar" })).html).toContain('dir="rtl"');
    expect((await renderCustomerCode({ ...data, locale: "de" })).subject).toBe(
      "042917 is your code for Lune Bleue",
    );
  });
});
