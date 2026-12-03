import "server-only";
import { z } from "zod";
import {
  adminOccasionSchema,
  cleanTri,
  myOccasionRowSchema,
  type AdminOccasion,
  type MyOccasion,
  type OccasionForm,
} from "@/lib/occasions/manage";
import { occasionUrl } from "@/lib/occasions/assets";
import { resolveAssets, type OccasionPart, type Tri } from "@/lib/occasions/schema";
import { unwrap } from "../errors";
import type { LazyDb } from "../types";

/**
 * Occasions (seasonal decorations). Owner: periods available now + the café's choice. Admin:
 * occasions, their periods and files. Errors: DataError "invalid_input" | "invalid_status"
 * (period not open to owners) | "conflict" (two periods on the same day) | "forbidden".
 */
export class OccasionsService {
  constructor(private readonly db: LazyDb) {}

  /* ── Café team (Website › Occasion) ── */

  async mine(slug: string): Promise<MyOccasion[]> {
    const raw = unwrap(
      "get_my_occasions",
      await (await this.db()).rpc("get_my_occasions", { p_slug: slug }),
    );
    return z
      .array(myOccasionRowSchema)
      .parse(raw)
      .map(({ assets, ...o }) => ({
        ...o,
        decor: {
          key: o.key,
          greeting: { ...o.defaultGreeting, ...cleanTri(o.greeting) },
          parts: o.parts,
          assets: resolveAssets(assets, occasionUrl),
        },
      }));
  }

  async save(
    slug: string,
    windowId: string,
    enabled: boolean,
    parts: OccasionPart[],
    greeting: Tri,
  ): Promise<void> {
    unwrap(
      "save_my_occasion",
      await (
        await this.db()
      ).rpc("save_my_occasion", {
        p_slug: slug,
        p_window: windowId,
        p_enabled: enabled,
        p_parts: parts,
        p_greeting: cleanTri(greeting),
      }),
    );
  }

  /* ── Admin console ── */

  async adminList(): Promise<AdminOccasion[]> {
    const raw = unwrap("admin_list_occasions", await (await this.db()).rpc("admin_list_occasions"));
    return z.array(adminOccasionSchema).parse(raw);
  }

  async adminSave(f: OccasionForm): Promise<void> {
    unwrap(
      "admin_save_occasion",
      await (
        await this.db()
      ).rpc("admin_save_occasion", {
        p_key: f.key,
        p_name: cleanTri(f.name),
        p_greeting: cleanTri(f.greeting),
        p_rule: f.rule,
        p_notice_days: f.noticeDays,
        p_priority: f.priority,
        p_is_active: f.isActive,
      }),
    );
  }

  /** Adds the computed periods that are missing; returns how many were added. */
  async sync(key: string, windows: { startsOn: string; endsOn: string }[]): Promise<number> {
    return unwrap(
      "sync_occasion_windows",
      await (await this.db()).rpc("sync_occasion_windows", { p_key: key, p_windows: windows }),
    ) as number;
  }

  async adminSetWindow(key: string, id: string | null, startsOn: string, endsOn: string) {
    unwrap(
      "admin_set_occasion_window",
      await (
        await this.db()
      ).rpc("admin_set_occasion_window", {
        p_key: key,
        p_id: id,
        p_starts_on: startsOn,
        p_ends_on: endsOn,
      }),
    );
  }

  async adminDeleteWindow(id: string) {
    unwrap(
      "admin_delete_occasion_window",
      await (await this.db()).rpc("admin_delete_occasion_window", { p_id: id }),
    );
  }

  async adminSaveAsset(
    key: string,
    slot: string,
    kind: "image" | "svg" | "lottie",
    path: string,
    alt: string,
  ) {
    unwrap(
      "admin_save_occasion_asset",
      await (
        await this.db()
      ).rpc("admin_save_occasion_asset", {
        p_key: key,
        p_slot: slot,
        p_kind: kind,
        p_path: path,
        p_alt: alt,
        p_options: {},
      }),
    );
  }

  async adminDeleteAsset(key: string, slot: string) {
    unwrap(
      "admin_delete_occasion_asset",
      await (await this.db()).rpc("admin_delete_occasion_asset", { p_key: key, p_slot: slot }),
    );
  }
}
