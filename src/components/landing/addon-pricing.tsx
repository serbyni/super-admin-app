import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { Icon } from "@/components/ui/icon";
import { formatLocale } from "@/config/locale";
import { serverApi } from "@/lib/data/server-api";
import { ADDON_ICON, ADDON_KEYS, type AddonKey } from "@/lib/marketing/addons";
import { BTN_SECONDARY, LINK_FOCUS } from "./styles";

/** Monthly price from the database (request time: no env or DB access while prerendering). */
async function AddonPrice({ addon }: { addon: AddonKey }) {
  await connection();
  const [t, locale] = await Promise.all([getTranslations("landing.pricing.addons"), getLocale()]);
  const p = await serverApi()
    .marketing.prices()
    .then((list) => list.find((x) => x.key === addon))
    .catch(() => undefined);
  if (!p || p.price === null || !p.currency) return <>{t("onRequest")}</>;
  const price = new Intl.NumberFormat(formatLocale(locale), {
    style: "currency",
    currency: p.currency,
    maximumFractionDigits: 3,
  }).format(p.price);
  return (
    <>
      {price}{" "}
      <span className="text-body-sm font-normal text-on-surface-variant">{t("perMonth")}</span>
    </>
  );
}

/** Pricing page: the marketing add-ons (loyalty, lucky wheel, promo codes) under the plan. */
export async function AddonPricing() {
  const [t, tm] = await Promise.all([
    getTranslations("landing.pricing.addons"),
    getTranslations("marketing.addons"),
  ]);
  return (
    <div className="mx-auto mt-xl flex max-w-5xl flex-col gap-lg">
      <div className="flex reveal flex-col items-center gap-xs text-center">
        <h3 className="text-headline-md text-on-surface">{t("title")}</h3>
        <p className="max-w-card-md text-on-surface-variant">{t("intro")}</p>
      </div>
      <ul className="grid grid-cols-1 gap-md md:grid-cols-3">
        {ADDON_KEYS.map((k) => (
          <li
            key={k}
            className="flex reveal flex-col gap-sm rounded-xl bg-surface-container-lowest p-lg shadow-sm"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
              <Icon name={ADDON_ICON[k]} className="text-icon-xl" />
            </span>
            <h4 className="text-body-lg font-semibold text-on-surface">{tm(`${k}.name`)}</h4>
            <p className="flex-1 text-body-sm text-on-surface-variant">{tm(`${k}.pitch`)}</p>
            <p className="text-body-lg font-bold text-primary">
              <Suspense fallback={<span aria-hidden="true">…</span>}>
                <AddonPrice addon={k} />
              </Suspense>
            </p>
          </li>
        ))}
      </ul>
      <Link href="/contact" className={`${BTN_SECONDARY} self-center ${LINK_FOCUS}`}>
        {t("cta")}
      </Link>
    </div>
  );
}
