import en from "../../../messages/en.json";
import { tenantDashboard, tenantSettings } from "@/lib/auth/routes";
import type { AppNotification } from "@/lib/data/services/notification-types";
import { languageLabel } from "@/lib/i18n/languages";
import { triText } from "@/lib/occasions/schema";

type Key = keyof typeof en.notifications;
/** Translator of the "notifications" namespace (useTranslations / getTranslations). */
export type NotificationT = (key: Key, values?: Record<string, string>) => string;

/** English (admin console, and anywhere no translator is given). */
const enT: NotificationT = (key, values) =>
  en.notifications[key].replace(/\{(\w+)\}/g, (_, k: string) => values?.[k] ?? `{${k}}`);

const WAITER_REASON = {
  question: "reasonQuestion",
  bill: "reasonBill",
  help: "reasonHelp",
  other: "reasonOther",
} as const;
const ADDON_NAME = { loyalty: "addonLoyalty", wheel: "addonWheel", promo: "addonPromo" } as const;
function addonName(key: string | undefined, t: NotificationT): string {
  return key && key in ADDON_NAME ? t(ADDON_NAME[key as keyof typeof ADDON_NAME]) : t("anAddon");
}

/**
 * Text, icon and link of each notification type, in the reader's language (`t` + `locale`;
 * default English).
 */
export function describeNotification(
  n: AppNotification,
  t: NotificationT = enT,
  locale = "en",
): { icon: string; title: string; body: string; href: string } {
  const business = n.data.businessName ?? t("aCafe");
  switch (n.type) {
    case "register_new_user":
      return {
        icon: "person_add",
        title: t("newApplication"),
        body: t("waitingReview", { business }),
        href: n.data.ownerUserId ? `/admin/users/${n.data.ownerUserId}` : "/admin/users",
      };
    case "admin_approve_user":
      return {
        icon: "verified",
        title: t("approvedTitle"),
        body: t("approvedBody", { business }),
        href: "/pending",
      };
    case "cafe_created":
      return {
        icon: "storefront",
        title: t("cafeCreatedTitle"),
        body: t("cafeCreatedBody", { business }),
        href: n.data.cafeSlug ? `/admin/cafes/${n.data.cafeSlug}` : "/admin/cafes",
      };
    case "language_requested": {
      const language = n.data.locale ? languageLabel(n.data.locale, locale) : t("aLanguage");
      const cafe = n.data.cafeName ?? t("aCafe");
      return {
        icon: "translate",
        title: t("languageRequestTitle"),
        body: n.data.note
          ? t("languageRequestBodyNote", { cafe, language, note: n.data.note })
          : t("languageRequestBody", { cafe, language }),
        href: "/admin/languages",
      };
    }
    case "language_request_decided": {
      const language = n.data.locale ? languageLabel(n.data.locale, locale) : t("yourLanguage");
      return {
        icon: n.data.approved ? "translate" : "do_not_disturb_on",
        title: n.data.approved
          ? t("languageAdded", { language })
          : t("languageDeclined", { language }),
        body: n.data.approved
          ? t("languageAddedBody", { language })
          : n.data.note
            ? t("languageDeclinedBodyNote", { note: n.data.note })
            : t("languageDeclinedBody"),
        href: n.data.cafeSlug ? `${tenantSettings(n.data.cafeSlug)}?tab=languages` : "/auth/home",
      };
    }
    case "addon_requested": {
      const cafe = n.data.cafeName ?? t("aCafe");
      const addon = addonName(n.data.addon, t);
      return {
        icon: "campaign",
        title: t("addonRequestTitle"),
        body: n.data.note
          ? t("addonRequestBodyNote", { cafe, addon, note: n.data.note })
          : t("addonRequestBody", { cafe, addon }),
        href: "/admin/addons",
      };
    }
    case "addon_decided": {
      const addon = addonName(n.data.addon, t);
      const [title, body] =
        n.data.status === "active"
          ? [t("addonActiveTitle", { addon }), t("addonActiveBody")]
          : n.data.status === "ended"
            ? [t("addonEndedTitle", { addon }), t("addonEndedBody")]
            : [t("addonDeclinedTitle", { addon }), t("addonDeclinedBody")];
      return {
        icon: n.data.status === "active" ? "campaign" : "do_not_disturb_on",
        title,
        body: n.data.note ? t("noteSuffix", { body, note: n.data.note }) : body,
        href: n.data.cafeSlug
          ? `${tenantDashboard(n.data.cafeSlug).replace(/\/$/, "")}/marketing`
          : "/auth/home",
      };
    }
    case "occasion_available": {
      const occasion = triText(n.data.occasionName, locale) || t("anOccasion");
      const date = n.data.startsOn
        ? new Intl.DateTimeFormat(locale, {
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          }).format(new Date(`${n.data.startsOn}T00:00:00Z`))
        : "";
      const query = n.data.windowId ? `&occasion=${n.data.windowId}` : "";
      return {
        icon: "celebration",
        title: t("occasionTitle", { occasion }),
        body: t("occasionBody", { date }),
        href: n.data.cafeSlug
          ? `${tenantDashboard(n.data.cafeSlug).replace(/\/$/, "")}/website?mode=occasion${query}`
          : "/auth/home",
      };
    }
    case "waiter_called": {
      const reason = t(WAITER_REASON[n.data.reason as keyof typeof WAITER_REASON] ?? "reasonOther");
      const values = {
        reason,
        number: String(n.data.orderNumber ?? ""),
        note: n.data.note ?? "",
      };
      return {
        icon: "room_service",
        title: t("waiterTitle", { table: n.data.tableLabel ?? t("aTable") }),
        body: n.data.note ? t("waiterBodyNote", values) : t("waiterBody", values),
        href: n.data.cafeSlug
          ? `${tenantDashboard(n.data.cafeSlug).replace(/\/$/, "")}/orders`
          : "/auth/home",
      };
    }
    default:
      return { icon: "notifications", title: t("update"), body: business, href: "/pending" };
  }
}
