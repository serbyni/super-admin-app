export type NotificationType =
  | "register_new_user"
  | "admin_approve_user"
  | "admin_declined_user"
  | "cafe_created"
  | "language_requested"
  | "language_request_decided"
  | "addon_requested"
  | "addon_decided"
  | "occasion_available"
  | "waiter_called";

export type AppNotification = {
  id: string;
  type: NotificationType;
  data: {
    businessName?: string;
    ownerUserId?: string;
    cafeSlug?: string;
    cafeName?: string;
    /** Language requests: the requested language, the decision and the note. */
    locale?: string;
    approved?: boolean;
    note?: string;
    /** Marketing add-ons: which add-on and the decision (active / declined / ended). */
    addon?: string;
    status?: string;
    /** Occasions: which one (key + names), its period and the period id. */
    occasion?: string;
    occasionName?: { fr?: string; en?: string; ar?: string };
    startsOn?: string;
    endsOn?: string;
    windowId?: string;
    /** Waiter calls: the table, the order number, why and the call id. */
    tableLabel?: string;
    orderNumber?: number;
    reason?: string;
    callId?: string;
  };
  createdAt: string;
  readAt: string | null;
};

/** Map a raw row / realtime payload (snake_case data) to AppNotification. */
export function toAppNotification(r: {
  id: string;
  type: string;
  data: unknown;
  created_at: string;
  read_at?: string | null;
}): AppNotification {
  const d = (r.data ?? {}) as Record<string, unknown>;
  return {
    id: r.id,
    type: r.type as NotificationType,
    data: {
      businessName: typeof d.business_name === "string" ? d.business_name : undefined,
      ownerUserId: typeof d.owner_user_id === "string" ? d.owner_user_id : undefined,
      cafeSlug: typeof d.cafe_slug === "string" ? d.cafe_slug : undefined,
      cafeName: typeof d.cafe_name === "string" ? d.cafe_name : undefined,
      locale: typeof d.locale === "string" ? d.locale : undefined,
      approved: typeof d.approved === "boolean" ? d.approved : undefined,
      note: typeof d.note === "string" && d.note ? d.note : undefined,
      addon: typeof d.addon === "string" ? d.addon : undefined,
      status: typeof d.status === "string" ? d.status : undefined,
      occasion: typeof d.occasion === "string" ? d.occasion : undefined,
      occasionName:
        d.occasion_name && typeof d.occasion_name === "object"
          ? (d.occasion_name as { fr?: string; en?: string; ar?: string })
          : undefined,
      startsOn: typeof d.starts_on === "string" ? d.starts_on : undefined,
      endsOn: typeof d.ends_on === "string" ? d.ends_on : undefined,
      windowId: typeof d.window_id === "string" ? d.window_id : undefined,
      tableLabel: typeof d.table_label === "string" ? d.table_label : undefined,
      orderNumber: typeof d.order_number === "number" ? d.order_number : undefined,
      reason: typeof d.reason === "string" ? d.reason : undefined,
      callId: typeof d.call_id === "string" ? d.call_id : undefined,
    },
    createdAt: r.created_at,
    readAt: r.read_at ?? null,
  };
}
