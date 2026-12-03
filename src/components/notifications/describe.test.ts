import { describe, expect, it } from "vitest";
import { toAppNotification } from "@/lib/data/services/notification-types";
import { describeNotification } from "./describe";

const n = (type: string, data: object) =>
  describeNotification(
    toAppNotification({ id: "1", type, data, created_at: "2026-11-20T10:00:00Z" }),
  );

describe("language notifications", () => {
  it("tells admins about a request, with the note", () => {
    const d = n("language_requested", { cafe_name: "Lune Bleue", locale: "it", note: "Tourists" });
    expect(d.body).toBe("Lune Bleue asks for Italian (Italiano) — “Tourists”");
    expect(d.href).toBe("/admin/languages");
  });

  it("tells the owner the decision and links to Settings → Languages", () => {
    const ok = n("language_request_decided", { cafe_slug: "lune", locale: "it", approved: true });
    expect(ok.title).toBe("Italian (Italiano) added");
    expect(ok.href).toBe("/lune/dashboard/settings?tab=languages");
    const no = n("language_request_decided", {
      cafe_slug: "lune",
      locale: "de",
      approved: false,
      note: "Not yet",
    });
    expect(no.title).toBe("German (Deutsch) request declined");
    expect(no.body).toContain("Not yet");
  });
});

describe("add-on notifications", () => {
  it("tells admins about a request and links to Add-ons", () => {
    const d = n("addon_requested", {
      cafe_name: "Lune Bleue",
      addon: "wheel",
      note: "For Ramadan",
    });
    expect(d.body).toBe("Lune Bleue would like Lucky wheel: “For Ramadan”");
    expect(d.href).toBe("/admin/addons");
  });

  it("tells the owner the decision and links to Marketing", () => {
    const on = n("addon_decided", { cafe_slug: "lune", addon: "loyalty", status: "active" });
    expect(on.title).toBe("Loyalty points is active");
    expect(on.href).toBe("/lune/dashboard/marketing");
    const no = n("addon_decided", {
      cafe_slug: "lune",
      addon: "promo",
      status: "declined",
      note: "Later",
    });
    expect(no.title).toBe("Promo codes was not activated");
    expect(no.body).toContain("Later");
  });

  it("tells the owner an occasion is available and opens the Occasion mode", () => {
    const d = n("occasion_available", {
      cafe_slug: "lune",
      occasion: "ramadan",
      occasion_name: { fr: "Ramadan", en: "Ramadan", ar: "رمضان" },
      starts_on: "2027-02-08",
      window_id: "w1",
    });
    expect(d.title).toBe("Ramadan decorations are available");
    expect(d.body).toContain("February 8");
    expect(d.href).toBe("/lune/dashboard/website?mode=occasion&occasion=w1");
  });

  it("tells the staff which table calls a waiter and why, and opens the orders board", () => {
    const d = n("waiter_called", {
      cafe_slug: "lune",
      table_label: "T4",
      order_number: 12,
      reason: "bill",
      note: "Card please",
    });
    expect(d.title).toBe("Table T4 calls a waiter");
    expect(d.body).toBe("Wants the bill · order #12 · “Card please”");
    expect(d.href).toBe("/lune/dashboard/orders");
  });
});
