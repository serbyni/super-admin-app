import { describe, expect, it } from "vitest";
import {
  bestByRole,
  formatSecs,
  inviteFormSchema,
  inviteUrl,
  joinFormSchema,
  memberFormSchema,
  type MemberStat,
} from "./schema";

const stat = (p: Partial<MemberStat>): MemberStat => ({
  userId: "u",
  name: "x",
  roleKey: "waiter",
  roleName: "Waiter",
  isOwner: false,
  removed: false,
  accepted: 0,
  served: 0,
  revenue: 0,
  avgAcceptSecs: null,
  activeDays: 0,
  ...p,
});

describe("best by role", () => {
  it("keeps the top member of each role, skipping owner, removed and inactive", () => {
    const best = bestByRole([
      stat({ userId: "a", name: "Amel", served: 10, accepted: 3 }),
      stat({ userId: "b", name: "Badr", served: 4, accepted: 20 }),
      stat({ userId: "c", name: "Chef", roleKey: null, roleName: "Barista", served: 2 }),
      stat({ userId: "o", name: "Owner", isOwner: true, served: 99 }),
      stat({ userId: "r", name: "Gone", removed: true, served: 50 }),
      stat({ userId: "z", name: "Zero", roleKey: "manager", roleName: "Manager" }),
    ]);
    expect(best.map((b) => b.name)).toEqual(["Badr", "Chef"]);
  });
});

describe("formatSecs", () => {
  it("formats seconds, minutes and hours", () => {
    expect(formatSecs(null)).toBe("—");
    expect(formatSecs(42)).toBe("42 s");
    expect(formatSecs(180)).toBe("3 min");
    expect(formatSecs(3900)).toBe("1 h 05");
  });
});

describe("forms", () => {
  const role = "6f1b8a2e-4c1d-4b8e-9a7f-2d3c4b5a6e7f";
  it("invite: e-mail lower-cased, shifts required when on shifts", () => {
    const ok = inviteFormSchema.safeParse({
      email: " Sami@Example.TEST ",
      roleId: role,
      access: "always",
      shiftIds: [],
      locale: "fr",
    });
    expect(ok.success && ok.data.email).toBe("sami@example.test");
    expect(
      inviteFormSchema.safeParse({
        email: "a@b.co",
        roleId: role,
        access: "shifts",
        shiftIds: [],
        locale: "ar",
      }).success,
    ).toBe(false);
    expect(
      inviteFormSchema.safeParse({
        email: "nope",
        roleId: role,
        access: "always",
        shiftIds: [],
        locale: "fr",
      }).success,
    ).toBe(false);
  });

  it("member edit and join form", () => {
    expect(
      memberFormSchema.safeParse({ roleId: role, access: "shifts", shiftIds: [role] }).success,
    ).toBe(true);
    expect(
      joinFormSchema.safeParse({ name: "Sami Ben Ali", password: "Strong#Pass12" }).success,
    ).toBe(true);
    expect(joinFormSchema.safeParse({ name: "S", password: "weak" }).success).toBe(false);
  });

  it("builds the invitation link", () => {
    expect(inviteUrl("https://dev.serbi.me/", "ab")).toBe("https://dev.serbi.me/join/ab");
  });
});
