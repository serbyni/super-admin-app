import { z } from "zod";
import { msg } from "@/i18n/msg";
import { passwordSchema } from "@/lib/auth/register-schema";

const num = z.coerce.number();
const roleKey = z.enum(["owner", "manager", "waiter"]).nullable().catch(null);

/** get_my_staff: members (owner first) and open invitations. */
export const memberSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  isOwner: z.boolean(),
  roleId: z.string().nullable(),
  roleKey,
  roleName: z.string().nullable(),
  access: z.enum(["always", "shifts"]).catch("always"),
  shiftIds: z.array(z.string()),
  onShift: z.boolean(),
  paused: z.boolean(),
  pausedAt: z.string().nullable(),
  addedAt: z.string(),
  lastSeenAt: z.string().nullable(),
});
export type Member = z.infer<typeof memberSchema>;

export const inviteSchema = z.object({
  id: z.string(),
  email: z.string(),
  roleId: z.string(),
  roleKey,
  roleName: z.string(),
  access: z.enum(["always", "shifts"]).catch("always"),
  shiftIds: z.array(z.string()),
  locale: z.string(),
  token: z.string(),
  createdAt: z.string(),
  expiresAt: z.string(),
  emailSentAt: z.string().nullable(),
  expired: z.boolean(),
});
export type Invite = z.infer<typeof inviteSchema>;

export const staffSchema = z.object({
  members: z.array(memberSchema),
  invites: z.array(inviteSchema),
});
export type Staff = z.infer<typeof staffSchema>;

/** get_my_staff_stats: per member who handled orders in the period. */
export const memberStatSchema = z.object({
  userId: z.string(),
  name: z.string(),
  roleKey,
  roleName: z.string().nullable(),
  isOwner: z.boolean(),
  removed: z.boolean(),
  accepted: num,
  served: num,
  revenue: num,
  avgAcceptSecs: num.nullable(),
  activeDays: num,
});
export type MemberStat = z.infer<typeof memberStatSchema>;

export const staffStatsSchema = z.object({
  members: z.array(memberStatSchema),
  previous: z.object({ accepted: num, served: num, avgAcceptSecs: num.nullable() }),
});
export type StaffStats = z.infer<typeof staffStatsSchema>;

/** Public invitation page (get_invite). */
export const publicInviteSchema = z.object({
  cafeName: z.string(),
  cafeSlug: z.string(),
  roleKey,
  roleName: z.string(),
  email: z.string(),
  locale: z.string(),
  inviter: z.string().nullable(),
  state: z.enum(["open", "used", "revoked", "expired"]),
});
export type PublicInvite = z.infer<typeof publicInviteSchema>;

/** Café switcher (get_my_cafes). */
export const myCafeSchema = z.object({
  slug: z.string(),
  name: z.string(),
  seed: z.string().nullable().catch(null),
  isOwner: z.boolean(),
  roleKey,
  roleName: z.string().nullable(),
  paused: z.boolean(),
});
export type MyCafe = z.infer<typeof myCafeSchema>;

/** Invite / edit member dialog (checked again in SQL). */
export const memberFormSchema = z
  .object({
    roleId: z.uuid(),
    access: z.enum(["always", "shifts"]),
    shiftIds: z.array(z.uuid()).max(30),
  })
  .refine((f) => f.access === "always" || f.shiftIds.length > 0, {
    path: ["shiftIds"],
    message: "Pick at least one shift",
  });

export const inviteFormSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    roleId: z.uuid(),
    access: z.enum(["always", "shifts"]),
    shiftIds: z.array(z.uuid()).max(30),
    locale: z.enum(["en", "fr", "ar"]),
  })
  .refine((f) => f.access === "always" || f.shiftIds.length > 0, {
    path: ["shiftIds"],
    message: "Pick at least one shift",
  });

/** Join form: the invitee's name and password (same password rule as owner sign-up). */
export const joinFormSchema = z.object({
  name: z.string().trim().min(2, msg("fullNameLength")).max(80, msg("fullNameLength")),
  password: passwordSchema,
});

/** Score used to rank members: orders served count most, then accepted. */
export const memberScore = (m: Pick<MemberStat, "served" | "accepted">) =>
  m.served * 2 + m.accepted;

/** Best member of each role in the period (staff only, ignoring members without activity). */
export function bestByRole(stats: readonly MemberStat[]): MemberStat[] {
  const best = new Map<string, MemberStat>();
  for (const m of stats) {
    if (m.isOwner || m.removed || memberScore(m) === 0) continue;
    const key = m.roleKey ?? m.roleName ?? "";
    const cur = best.get(key);
    if (!cur || memberScore(m) > memberScore(cur)) best.set(key, m);
  }
  return [...best.values()].sort((a, b) => memberScore(b) - memberScore(a));
}

/** Seconds → "45 s", "3 min", "1 h 05". */
export function formatSecs(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s)) return "—";
  if (s < 60) return `${Math.round(s)} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  const h = Math.floor(s / 3600);
  return `${h} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`;
}

/** Link of an invitation (absolute). */
export const inviteUrl = (siteUrl: string, token: string) =>
  `${siteUrl.replace(/\/$/, "")}/join/${token}`;
