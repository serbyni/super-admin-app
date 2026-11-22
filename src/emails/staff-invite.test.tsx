import { describe, expect, it } from "vitest";
import { inviteRoleName, renderInvite, type InviteEmailData } from "./staff-invite";

const data: InviteEmailData = {
  email: "sami@example.test",
  cafeName: "Lune <Bleue>",
  roleName: "Serveur",
  inviter: "Amel",
  expiresAt: "2026-11-29T20:00:00Z",
  locale: "fr",
  joinUrl: "https://dev.serbi.me/join/abc",
  siteUrl: "https://dev.serbi.me",
};

describe("staff invitation e-mail", () => {
  it("renders in the chosen language with the join link", async () => {
    const r = await renderInvite(data);
    expect(r.subject).toBe("Amel vous invite à rejoindre Lune <Bleue> sur Serbi");
    expect(r.text).toContain("en tant que Serveur");
    expect(r.text).toContain("sami@example.test");
    expect(r.html).toContain("https://dev.serbi.me/join/abc");
    expect(r.html).not.toContain("Lune <Bleue>"); // café name escaped in HTML
  });

  it("renders Arabic right-to-left and English", async () => {
    const a = await renderInvite({ ...data, locale: "ar" });
    expect(a.html).toContain('dir="rtl"');
    expect(a.subject).toContain("يدعوك");
    const e = await renderInvite({ ...data, locale: "en" });
    expect(e.subject).toBe("Amel invites you to join Lune <Bleue> on Serbi");
  });

  it("translates built-in role names only", () => {
    expect(inviteRoleName("waiter", "Waiter", "fr")).toBe("Serveur");
    expect(inviteRoleName("waiter", "Barman", "fr")).toBe("Barman");
    expect(inviteRoleName(null, "Barista", "ar")).toBe("Barista");
  });
});
