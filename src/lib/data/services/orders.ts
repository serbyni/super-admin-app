import "server-only";
import { boardSchema, type Board, type OrderStatus } from "@/lib/orders/schema";
import { waiterCallsSchema, type WaiterCall } from "@/lib/orders/waiter";
import { unwrap } from "../errors";
import type { LazyDb } from "../types";

/**
 * Orders of the owner's café (every SQL function checks membership). Errors: DataError
 * "forbidden" | "invalid_status" (move not allowed, e.g. already served) | "invalid_input".
 */
export class OrdersService {
  constructor(private readonly db: LazyDb) {}

  /** Open orders ('active') or every order of one day ('day', yyyy-mm-dd, café time). */
  async board(slug: string, scope: "active" | "day", day?: string): Promise<Board> {
    const raw = unwrap(
      "get_my_orders",
      await (
        await this.db()
      ).rpc("get_my_orders", { p_slug: slug, p_scope: scope, p_day: day ?? null }),
    );
    return boardSchema.parse(raw);
  }

  async setStatus(slug: string, id: string, status: OrderStatus, reason = ""): Promise<void> {
    unwrap(
      "set_my_order_status",
      await (
        await this.db()
      ).rpc("set_my_order_status", { p_slug: slug, p_id: id, p_status: status, p_reason: reason }),
    );
  }

  async setPaid(slug: string, id: string, paid: boolean): Promise<void> {
    unwrap(
      "set_my_order_paid",
      await (await this.db()).rpc("set_my_order_paid", { p_slug: slug, p_id: id, p_paid: paid }),
    );
  }

  /** Staff move an open table order to another active table (busy tables allowed). */
  async moveTable(slug: string, id: string, tableId: string): Promise<void> {
    unwrap(
      "move_my_order_table",
      await (
        await this.db()
      ).rpc("move_my_order_table", { p_slug: slug, p_id: id, p_table_id: tableId }),
    );
  }

  /** Customers' waiter calls still open or accepted (orders still open), oldest first. */
  async calls(slug: string): Promise<WaiterCall[]> {
    const raw = unwrap(
      "get_my_waiter_calls",
      await (await this.db()).rpc("get_my_waiter_calls", { p_slug: slug }),
    );
    return waiterCallsSchema.parse(raw);
  }

  /** "On my way" (accepted, only while open) or done. Errors: invalid_status (already answered). */
  async answerCall(slug: string, id: string, status: "accepted" | "done"): Promise<void> {
    unwrap(
      "answer_waiter_call",
      await (
        await this.db()
      ).rpc("answer_waiter_call", { p_slug: slug, p_id: id, p_status: status }),
    );
  }

  /** How far from the café a table order may be placed (50–500 m, or 0 = any distance). */
  async setRadius(slug: string, metres: number): Promise<void> {
    unwrap(
      "set_my_order_radius",
      await (await this.db()).rpc("set_my_order_radius", { p_slug: slug, p_metres: metres }),
    );
  }

  /** This device gets a push for every new order of the café. */
  async savePush(slug: string, keys: { endpoint: string; p256dh: string; auth: string }) {
    unwrap(
      "save_my_push_subscription",
      await (
        await this.db()
      ).rpc("save_my_push_subscription", {
        p_slug: slug,
        p_endpoint: keys.endpoint,
        p_p256dh: keys.p256dh,
        p_auth: keys.auth,
      }),
    );
  }

  async deletePush(endpoint: string) {
    unwrap(
      "delete_my_push_subscription",
      await (await this.db()).rpc("delete_my_push_subscription", { p_endpoint: endpoint }),
    );
  }

  async setAccepting(slug: string, on: boolean): Promise<void> {
    unwrap(
      "set_my_accepting_orders",
      await (await this.db()).rpc("set_my_accepting_orders", { p_slug: slug, p_on: on }),
    );
  }
}
