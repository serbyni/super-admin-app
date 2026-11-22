import "server-only";
import {
  myCafeSchema,
  publicInviteSchema,
  staffSchema,
  staffStatsSchema,
  type MyCafe,
  type PublicInvite,
  type Staff,
  type StaffStats,
} from "@/lib/staff/schema";
import { z } from "zod";
import { unwrap } from "../errors";
import type { LazyDb } from "../types";

/**
 * Staff of a café (owner: staff.manage) and the invitation flow. Errors: DataError "forbidden" |
 * "invalid_input" (detail: email/role/access/shifts/limit) | "already_member" | "already_invited" |
 * "is_owner" | "email_mismatch" | "invalid_state" (owner row; expired/used invitation).
 */
export class StaffService {
  constructor(private readonly db: LazyDb) {}

  async list(slug: string): Promise<Staff> {
    return staffSchema.parse(
      unwrap("get_my_staff", await (await this.db()).rpc("get_my_staff", { p_slug: slug })),
    );
  }

  async stats(slug: string, from: string, to: string): Promise<StaffStats> {
    const raw = unwrap(
      "get_my_staff_stats",
      await (await this.db()).rpc("get_my_staff_stats", { p_slug: slug, p_from: from, p_to: to }),
    );
    return staffStatsSchema.parse(raw);
  }

  async invite(
    slug: string,
    f: { email: string; roleId: string; access: string; shiftIds: string[]; locale: string },
  ): Promise<{ id: string; token: string }> {
    const raw = unwrap(
      "invite_my_staff",
      await (
        await this.db()
      ).rpc("invite_my_staff", {
        p_slug: slug,
        p_email: f.email,
        p_role_id: f.roleId,
        p_access: f.access,
        p_shift_ids: f.shiftIds,
        p_locale: f.locale,
      }),
    );
    return z.object({ id: z.string(), token: z.string() }).parse(raw);
  }

  async resend(slug: string, id: string): Promise<{ id: string; token: string }> {
    const raw = unwrap(
      "resend_my_invite",
      await (await this.db()).rpc("resend_my_invite", { p_slug: slug, p_id: id }),
    );
    return z.object({ id: z.string(), token: z.string() }).parse(raw);
  }

  async revoke(slug: string, id: string): Promise<void> {
    unwrap(
      "revoke_my_invite",
      await (await this.db()).rpc("revoke_my_invite", { p_slug: slug, p_id: id }),
    );
  }

  async setMember(
    slug: string,
    userId: string,
    f: { roleId: string; access: string; shiftIds: string[] },
  ): Promise<void> {
    unwrap(
      "set_my_member",
      await (
        await this.db()
      ).rpc("set_my_member", {
        p_slug: slug,
        p_user_id: userId,
        p_role_id: f.roleId,
        p_access: f.access,
        p_shift_ids: f.shiftIds,
      }),
    );
  }

  async pause(slug: string, userId: string, paused: boolean): Promise<void> {
    unwrap(
      "pause_my_member",
      await (
        await this.db()
      ).rpc("pause_my_member", { p_slug: slug, p_user_id: userId, p_paused: paused }),
    );
  }

  async remove(slug: string, userId: string): Promise<void> {
    unwrap(
      "remove_my_member",
      await (await this.db()).rpc("remove_my_member", { p_slug: slug, p_user_id: userId }),
    );
  }

  /** Public: what the invitation page shows (null = unknown link). */
  async invitation(token: string): Promise<PublicInvite | null> {
    const raw = unwrap("get_invite", await (await this.db()).rpc("get_invite", { p_token: token }));
    return raw ? publicInviteSchema.parse(raw) : null;
  }

  /** The signed-in user joins; returns the café slug. */
  async accept(token: string): Promise<string> {
    return unwrap(
      "accept_invite",
      await (await this.db()).rpc("accept_invite", { p_token: token }),
    );
  }

  async touch(slug: string): Promise<void> {
    await (await this.db()).rpc("touch_my_presence", { p_slug: slug });
  }

  async myCafes(): Promise<MyCafe[]> {
    const raw = unwrap("get_my_cafes", await (await this.db()).rpc("get_my_cafes"));
    return z.array(myCafeSchema).parse(raw);
  }
}
