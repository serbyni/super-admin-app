import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { LanguagePicker } from "@/components/auth/language-picker";
import { BrandMark } from "@/components/ui/brand-mark";
import { Icon } from "@/components/ui/icon";
import { LANDING_SECTIONS } from "@/config/landing";
import { ROUTES } from "@/lib/auth/routes";
import { serverApi } from "@/lib/data/server-api";
import { demoCafeUrl } from "@/lib/env";
import { BTN_PRIMARY, LINK_FOCUS } from "./styles";

// Evaluated once when the module loads (Cache Components forbid new Date() during prerender).
const YEAR = new Date().getFullYear();

const NAV_KEY = { features: "features", how: "how", pricing: "pricing", faq: "faq" } as const;

/** "Sign in · Create my café", or "My dashboard" for a signed-in visitor (streams in). */
async function AccountLinks({ compact = false }: { compact?: boolean }) {
  const t = await getTranslations("landing.nav");
  const user = await serverApi()
    .auth.currentUser()
    .catch(() => null);
  if (user) {
    return (
      <Link href={ROUTES.home} className={BTN_PRIMARY}>
        <Icon name="dashboard" className="text-icon-md" /> {t("dashboard")}
      </Link>
    );
  }
  return <GuestLinks signIn={t("signIn")} start={t("start")} compact={compact} />;
}

function GuestLinks({
  signIn,
  start,
  compact = false,
}: {
  signIn: string;
  start: string;
  compact?: boolean;
}) {
  return (
    <>
      <Link
        href={ROUTES.login}
        className={`rounded-full px-md py-sm text-body-sm font-semibold text-on-surface transition-colors hover:bg-surface-container ${LINK_FOCUS} ${compact ? "text-center" : ""}`}
      >
        {signIn}
      </Link>
      <Link href="/register" className={BTN_PRIMARY}>
        {start}
      </Link>
    </>
  );
}

async function AccountFallback({ compact = false }: { compact?: boolean }) {
  const t = await getTranslations("landing.nav");
  return <GuestLinks signIn={t("signIn")} start={t("start")} compact={compact} />;
}

/**
 * Public marketing frame (home, later About/Contact): sticky glass header with section anchors,
 * language picker and account links; phone menu as a native <details>; footer with links.
 */
export async function MarketingShell({ children }: { children: ReactNode }) {
  const [t, tf] = await Promise.all([
    getTranslations("landing.nav"),
    getTranslations("landing.footer"),
  ]);
  const demo = demoCafeUrl();
  const anchors = LANDING_SECTIONS.map((s) => ({ href: `/#${s}`, label: t(NAV_KEY[s]) }));

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-md focus:top-md focus:z-50 focus:rounded-lg focus:bg-surface-container-lowest focus:px-md focus:py-sm focus:shadow-card-warm"
      >
        {t("skip")}
      </a>
      <header className="sticky top-0 z-40 w-full bg-surface/80 shadow-header backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-md px-gutter lg:px-container-margin-desktop">
          <Link
            href="/"
            className="group flex items-center gap-sm rounded-lg focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <BrandMark className="h-9 w-9 transition-transform group-hover:scale-105" priority />
            <span className="font-headline-md text-headline-md tracking-tight text-primary">
              Serbi
            </span>
          </Link>
          <nav aria-label={t("menu")} className="hidden items-center gap-xs lg:flex">
            {anchors.map((a) => (
              <a
                key={a.href}
                href={a.href}
                className="rounded-full px-md py-sm text-body-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                {a.label}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-xs md:flex">
            <LanguagePicker />
            <Suspense fallback={<AccountFallback />}>
              <AccountLinks />
            </Suspense>
          </div>
          {/* Phone / tablet: native disclosure, no JavaScript. */}
          <details className="group md:hidden">
            <summary
              aria-label={t("menu")}
              className="no-marker flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-on-surface hover:bg-surface-container"
            >
              <span className="flex group-open:hidden">
                <Icon name="menu" className="text-icon-xl" />
              </span>
              <span className="hidden group-open:flex">
                <Icon name="close" className="text-icon-xl" />
              </span>
            </summary>
            <div className="absolute inset-x-0 top-16 flex flex-col gap-xs border-t border-surface-container-high bg-surface-container-lowest px-gutter py-md shadow-card-warm">
              {anchors.map((a) => (
                <a
                  key={a.href}
                  href={a.href}
                  className="rounded-lg px-sm py-sm font-semibold text-on-surface hover:bg-surface-container"
                >
                  {a.label}
                </a>
              ))}
              <div className="flex items-center justify-between border-t border-surface-container-high pt-sm">
                <LanguagePicker />
              </div>
              <div className="flex flex-col gap-xs">
                <Suspense fallback={<AccountFallback compact />}>
                  <AccountLinks compact />
                </Suspense>
              </div>
            </div>
          </details>
        </div>
      </header>

      <main id="main" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-surface-container-high bg-surface-container-low">
        <div className="mx-auto grid w-full max-w-7xl gap-xl px-gutter py-xl sm:grid-cols-2 lg:grid-cols-4 lg:px-container-margin-desktop">
          <div className="flex flex-col gap-sm">
            <span className="flex items-center gap-sm">
              <BrandMark className="h-8 w-8" />
              <span className="font-headline-md text-headline-md text-primary">Serbi</span>
            </span>
            <p className="text-body-sm text-on-surface-variant">{tf("tagline")}</p>
          </div>
          <FooterColumn
            title={tf("product")}
            links={[...anchors, ...(demo ? [{ href: demo, label: tf("demo") }] : [])]}
          />
          <FooterColumn
            title={tf("company")}
            links={[
              { href: "/about", label: tf("about") },
              { href: "/contact", label: tf("contact") },
            ]}
          />
          <FooterColumn
            title={tf("legal")}
            links={[
              { href: "/privacy", label: tf("privacy") },
              { href: "/terms", label: tf("terms") },
              { href: "/dpa", label: tf("dpa") },
            ]}
          />
        </div>
        <div className="border-t border-surface-container-high">
          <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-sm px-gutter py-md sm:flex-row lg:px-container-margin-desktop">
            <p className="text-caption text-on-surface-variant">{tf("rights", { year: YEAR })}</p>
            <LanguagePicker />
          </div>
        </div>
      </footer>
    </div>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <nav aria-label={title} className="flex flex-col gap-xs">
      <p className="font-label-sm text-label-sm tracking-wider text-on-surface uppercase">
        {title}
      </p>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="w-fit rounded text-body-sm text-on-surface-variant transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
