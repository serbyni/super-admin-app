import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MarketingShell } from "@/components/landing/marketing-shell";
import {
  Faq,
  FinalCta,
  HowItWorks,
  Hero,
  Numbers,
  Pricing,
  Problem,
  Solution,
} from "@/components/landing/sections";
import { FAQ } from "@/config/landing";
import { OwnerIntl } from "@/i18n/owner-intl";
import { applyOwnerLocale } from "@/i18n/owner-locale";
import { publicEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await applyOwnerLocale();
  const t = await getTranslations("landing.meta");
  const site = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    // Absolute base for the generated social image (/opengraph-image).
    metadataBase: new URL(`${site}/`),
    title: { absolute: t("title") },
    description: t("description"),
    alternates: { canonical: `${site}/` },
    openGraph: {
      type: "website",
      url: `${site}/`,
      siteName: "Serbi",
      title: t("title"),
      description: t("description"),
      locale: locale === "ar" ? "ar_TN" : locale === "fr" ? "fr_FR" : "en_US",
    },
    twitter: { card: "summary_large_image", title: t("title"), description: t("description") },
  };
}

/** schema.org data: the product (free offer) and the FAQ, in the visitor's language. */
async function StructuredData() {
  const [t, tf] = await Promise.all([
    getTranslations("landing.meta"),
    getTranslations("landing.faq"),
  ]);
  const site = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Serbi",
      url: `${site}/`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: t("description"),
      offers: { "@type": "Offer", price: "0", priceCurrency: "TND" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((k) => ({
        "@type": "Question",
        name: tf(`items.${k}.q`),
        acceptedAnswer: { "@type": "Answer", text: tf(`items.${k}.a`) },
      })),
    },
  ];
  return (
    <script
      type="application/ld+json"
      // JSON of our own texts; "<" escaped so a message can never close the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/**
 * Serbi home: marketing landing for café owners (FR / AR / EN). Nothing here may read the
 * environment before OwnerIntl reads the language cookie: CI builds without env vars, and code
 * that runs during prerendering would fail there.
 */
async function Home() {
  return (
    <OwnerIntl>
      <MarketingShell>
        <Hero />
        <Numbers />
        <Problem />
        <Solution />
        <HowItWorks />
        <Pricing />
        <Faq />
        <FinalCta />
      </MarketingShell>
      <StructuredData />
    </OwnerIntl>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <Home />
    </Suspense>
  );
}
