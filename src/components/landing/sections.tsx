import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { isRtl } from "@/i18n/config";
import { demoCafeUrl, publicEnv } from "@/lib/env";
import { AddonPricing } from "./addon-pricing";
import { CountUp } from "./count-up";
import type { HeroSceneLabels } from "./hero-scene";
import { HeroVisual } from "./hero-visual";
import {
  FAQ,
  FEATURES,
  FEATURE_SHOT,
  HERO_POSTER,
  PHOTOS,
  PLAN_INCLUDES,
  PROBLEMS,
  SPOTLIGHTS,
  STEPS,
} from "@/config/landing";
import {
  BTN_PRIMARY,
  BTN_PRIMARY_LG,
  BTN_SECONDARY,
  BTN_SECONDARY_LG,
  LINK_FOCUS,
  SECTION,
} from "./styles";

/*
 * Home page sections, in funnel order (ui-ux-pro-max "3-step conversion"): hero → problem →
 * solution (features + close-ups) → how it works → pricing → FAQ → final call to action.
 */

function Heading({
  id,
  eyebrow,
  title,
  intro,
  center = true,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  center?: boolean;
}) {
  return (
    <div
      className={`mb-xl flex max-w-card-md reveal flex-col gap-sm ${center ? "mx-auto text-center" : ""}`}
    >
      <p className="font-label-sm text-label-sm tracking-wider text-tertiary uppercase">
        {eyebrow}
      </p>
      <h2 id={id} className="text-display-lg text-on-surface">
        {title}
      </h2>
      {intro ? <p className="text-body-lg text-on-surface-variant">{intro}</p> : null}
    </div>
  );
}

/** Rounded device frame around a screenshot (phone or browser window). */
function Frame({
  src,
  alt,
  width,
  height,
  phone,
  preload = false,
  className = "",
  sizes,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  phone: boolean;
  preload?: boolean;
  className?: string;
  sizes: string;
}) {
  return phone ? (
    <div
      className={`overflow-hidden rounded-3xl border-8 border-inverse-surface bg-inverse-surface shadow-card-warm ${className}`}
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        preload={preload}
        sizes={sizes}
        className="h-auto w-full"
      />
    </div>
  ) : (
    <div
      className={`overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-card-warm ${className}`}
    >
      <div
        aria-hidden="true"
        className="flex items-center gap-xs border-b border-surface-container-high bg-surface-container-low px-sm py-xs"
      >
        <span className="h-2 w-2 rounded-full bg-outline-variant" />
        <span className="h-2 w-2 rounded-full bg-outline-variant" />
        <span className="h-2 w-2 rounded-full bg-outline-variant" />
      </div>
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        preload={preload}
        sizes={sizes}
        className="h-auto w-full"
      />
    </div>
  );
}

export async function Hero() {
  const demo = demoCafeUrl();
  const [t, ts, locale] = await Promise.all([
    getTranslations("landing.hero"),
    getTranslations("landing.scene"),
    getLocale(),
  ]);
  const scene: HeroSceneLabels = {
    cafe: ts("cafe"),
    categories: ts.raw("categories") as string[],
    items: ts.raw("items") as HeroSceneLabels["items"],
    qr: ts("qr"),
    orderTitle: ts("orderTitle"),
    orders: ts.raw("orders") as string[],
  };
  const rise = (i: number) => ({ animationDelay: `${i * 90}ms` });
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-20 -z-10 h-96 w-96 rounded-full bg-secondary-fixed/40 blur-3xl motion-safe:animate-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 -right-16 -z-10 h-96 w-96 rounded-full bg-tertiary-fixed/40 blur-3xl motion-safe:animate-drift"
        style={{ animationDelay: "-7s" }}
      />
      <div className={`${SECTION} grid items-center gap-xl lg:grid-cols-2`}>
        <div className="flex flex-col items-start gap-lg">
          <p
            style={rise(0)}
            className="inline-flex items-center gap-xs rounded-full bg-secondary-container px-md py-xs text-body-sm font-semibold text-on-secondary-container motion-safe:animate-rise"
          >
            <Icon name="celebration" className="text-icon-md" />
            {t("badge")}
          </p>
          {/* No entrance on the headline and intro: they are the largest paint (LCP). */}
          <h1 id="hero-title" className="text-display-lg text-on-surface lg:text-hero">
            {t("title")} <span className="text-primary">{t("titleAccent")}</span>
          </h1>
          <p className="max-w-card-md text-body-lg text-on-surface-variant">{t("subtitle")}</p>
          <div
            style={rise(3)}
            className="flex w-full flex-col gap-sm motion-safe:animate-rise sm:w-auto sm:flex-row"
          >
            <Link href="/register" className={BTN_PRIMARY_LG}>
              {t("ctaStart")}
              <Icon name="arrow_forward" className="text-icon-lg" flipRtl />
            </Link>
            {demo ? (
              <a href={demo} target="_blank" rel="noopener" className={BTN_SECONDARY_LG}>
                <Icon name="play_circle" className="text-icon-lg" />
                {t("ctaDemo")}
              </a>
            ) : null}
          </div>
          <ul
            style={rise(4)}
            className="flex flex-wrap gap-x-lg gap-y-xs text-body-sm text-on-surface-variant motion-safe:animate-rise"
          >
            {(["trustFree", "trustTime", "trustLanguages"] as const).map((k) => (
              <li key={k} className="inline-flex items-center gap-xs">
                <Icon name="check_circle" className="text-icon-md text-success" />
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <HeroVisual
            labels={scene}
            qrUrl={publicEnv().NEXT_PUBLIC_SITE_URL}
            rtl={isRtl(locale)}
            label={ts("alt")}
            poster={{ ...HERO_POSTER, src: HERO_POSTER.src(locale) }}
          />
        </div>
      </div>
    </section>
  );
}

export async function Problem() {
  const [t, tp] = await Promise.all([
    getTranslations("landing.problem"),
    getTranslations("landing.photos"),
  ]);
  return (
    <section aria-labelledby="problem-title" className="bg-surface-container-low">
      <div className={SECTION}>
        <Heading id="problem-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ul className="grid gap-md md:grid-cols-3">
          {PROBLEMS.map((p) => (
            <li
              key={p.key}
              className="group flex reveal flex-col gap-sm overflow-hidden rounded-xl bg-surface-container-lowest p-lg shadow-sm transition-transform duration-300 motion-safe:hover:-translate-y-1"
            >
              <div className="relative -mx-lg -mt-lg mb-sm aspect-video overflow-hidden rounded-t-xl">
                <Image
                  {...PHOTOS[p.key]}
                  alt={tp(p.key)}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none"
                />
              </div>
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-error-container text-on-error-container">
                <Icon name={p.icon} className="text-icon-xl" />
              </span>
              <h3 className="text-headline-md text-on-surface">{t(`items.${p.key}.title`)}</h3>
              <p className="text-on-surface-variant">{t(`items.${p.key}.body`)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-lg text-center">
          <a
            href="#features"
            className={`inline-flex items-center gap-xs rounded font-semibold text-primary hover:underline ${LINK_FOCUS}`}
          >
            {t("cta")}
            <Icon name="arrow_downward" className="text-icon-md" />
          </a>
        </p>
      </div>
    </section>
  );
}

export async function Solution() {
  const t = await getTranslations("landing.solution");
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-16">
      <div className={SECTION}>
        <Heading id="features-title" eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
        <p className="mb-md flex items-center justify-center gap-xs text-body-sm text-on-surface-variant">
          <Icon name="touch_app" className="text-icon-md" />
          {t("flipHint")}
        </p>
        <ul className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li key={f.key} className="reveal">
              <FlipCard
                icon={f.icon}
                title={t(`features.${f.key}.title`)}
                body={t(`features.${f.key}.body`)}
                shot={f.ready ? { src: f.shot, ...FEATURE_SHOT } : null}
              />
            </li>
          ))}
        </ul>

        <div className="mt-section flex flex-col gap-section">
          {SPOTLIGHTS.map((s, i) => {
            const points = t.raw(`spotlight.${s.key}.points`) as string[];
            return (
              <div key={s.key} className="grid items-center gap-xl lg:grid-cols-2">
                <div className={`flex reveal flex-col gap-md ${i % 2 ? "lg:order-2" : ""}`}>
                  <h3 className="text-display-lg text-on-surface">
                    {t(`spotlight.${s.key}.title`)}
                  </h3>
                  <p className="text-body-lg text-on-surface-variant">
                    {t(`spotlight.${s.key}.body`)}
                  </p>
                  <ul className="flex flex-col gap-sm">
                    {points.map((p) => (
                      <li key={p} className="flex items-start gap-sm">
                        <Icon name="check_circle" className="mt-xs text-icon-lg text-success" />
                        <span className="text-on-surface">{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {s.ready ? (
                  <Frame
                    src={s.image}
                    width={s.width}
                    height={s.height}
                    phone={s.phone}
                    alt={t(`spotlight.${s.key}.alt`)}
                    sizes={
                      s.phone
                        ? "(min-width: 1024px) 280px, 60vw"
                        : "(min-width: 1024px) 560px, 90vw"
                    }
                    className={`parallax ${s.phone ? "mx-auto w-3/5 max-w-72" : ""}`}
                  />
                ) : (
                  <Illustration icon={s.icon} extras={s.extras} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export async function HowItWorks() {
  const t = await getTranslations("landing.how");
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-16 bg-surface-container-low">
      <div className={SECTION}>
        <Heading id="how-title" eyebrow={t("eyebrow")} title={t("title")} />
        <ol className="grid gap-md md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.key}
              className="relative flex reveal flex-col gap-sm rounded-xl bg-surface-container-lowest p-lg shadow-sm transition-transform duration-300 motion-safe:hover:-translate-y-1"
            >
              <span className="flex items-center gap-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-bold text-on-primary">
                  {i + 1}
                </span>
                <Icon name={s.icon} className="text-icon-xl text-primary" />
              </span>
              <h3 className="text-headline-md text-on-surface">{t(`steps.${s.key}.title`)}</h3>
              <p className="text-on-surface-variant">{t(`steps.${s.key}.body`)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-xl flex flex-col items-center gap-sm text-center">
          <Link href="/register" className={BTN_PRIMARY_LG}>
            {t("cta")}
            <Icon name="arrow_forward" className="text-icon-lg" flipRtl />
          </Link>
          <p className="text-body-sm text-on-surface-variant">{t("note")}</p>
        </div>
      </div>
    </section>
  );
}

export async function Pricing() {
  const [t, tp] = await Promise.all([
    getTranslations("landing.pricing"),
    getTranslations("landing.photos"),
  ]);
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-16">
      <div className={SECTION}>
        <Heading id="pricing-title" eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
        <div className="mx-auto grid max-w-5xl items-center justify-items-center gap-xl lg:grid-cols-2">
          <div className="flex w-full max-w-card-md reveal flex-col gap-lg rounded-xl border-2 border-primary bg-surface-container-lowest p-lg shadow-card-warm sm:p-xl">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <h3 className="text-headline-md text-on-surface">{t("plan.name")}</h3>
              <span className="rounded-full bg-primary px-md py-xs text-body-sm font-semibold text-on-primary">
                {t("plan.badge")}
              </span>
            </div>
            <p className="flex items-baseline gap-sm">
              <span className="text-hero text-primary">{t("plan.price")}</span>
              <span className="text-on-surface-variant">{t("plan.period")}</span>
            </p>
            <ul className="flex flex-col gap-sm">
              {PLAN_INCLUDES.map((k) => (
                <li key={k} className="flex items-start gap-sm">
                  <Icon name="check" className="mt-xs text-icon-lg text-success" />
                  <span className="text-on-surface">{t(`plan.includes.${k}`)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-sm sm:flex-row">
              <Link href="/register" className={`${BTN_PRIMARY} flex-1`}>
                {t("ctaStart")}
              </Link>
              <Link href="/contact" className={`${BTN_SECONDARY} flex-1`}>
                {t("ctaContact")}
              </Link>
            </div>
            <p className="text-body-sm text-on-surface-variant">{t("later")}</p>
          </div>
          <div className="hidden w-full max-w-96 parallax overflow-hidden rounded-full shadow-card-warm lg:block">
            <Image
              {...PHOTOS.latte}
              alt={tp("latte")}
              sizes="384px"
              className="aspect-square h-full w-full object-cover"
            />
          </div>
        </div>
        <AddonPricing />
      </div>
    </section>
  );
}

export async function Faq() {
  const t = await getTranslations("landing.faq");
  const tf = await getTranslations("landing.footer");
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-16 bg-surface-container-low">
      <div className={SECTION}>
        <Heading id="faq-title" eyebrow={t("eyebrow")} title={t("title")} />
        <div className="mx-auto flex max-w-card-md flex-col gap-sm">
          {FAQ.map((k) => (
            <details
              key={k}
              className="group reveal rounded-xl bg-surface-container-lowest shadow-sm"
            >
              <summary
                className={`no-marker flex cursor-pointer items-center justify-between gap-md rounded-xl p-md font-semibold text-on-surface ${LINK_FOCUS}`}
              >
                {t(`items.${k}.q`)}
                <Icon
                  name="expand_more"
                  className="text-icon-lg text-on-surface-variant transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <div className="px-md pb-md text-on-surface-variant">
                <p>{t(`items.${k}.a`)}</p>
                {k === "data" ? (
                  <p className="mt-sm flex gap-md text-body-sm">
                    <Link
                      href="/privacy"
                      className={`rounded font-semibold text-primary hover:underline ${LINK_FOCUS}`}
                    >
                      {tf("privacy")}
                    </Link>
                    <Link
                      href="/dpa"
                      className={`rounded font-semibold text-primary hover:underline ${LINK_FOCUS}`}
                    >
                      {tf("dpa")}
                    </Link>
                  </p>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function FinalCta() {
  const demo = demoCafeUrl();
  const t = await getTranslations("landing.final");
  return (
    <section aria-labelledby="final-title" className={SECTION}>
      <div className="relative isolate flex reveal flex-col items-center gap-md overflow-hidden rounded-xl bg-primary px-lg py-section text-center text-on-primary shadow-card-warm sm:px-xl">
        <Image
          {...PHOTOS.interior}
          alt=""
          sizes="(min-width: 1280px) 1152px, 100vw"
          className="absolute inset-0 -z-20 h-full w-full parallax object-cover"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-primary/85" />
        <h2 id="final-title" className="text-display-lg">
          {t("title")}
        </h2>
        <p className="max-w-card-md text-body-lg opacity-90">{t("body")}</p>
        <div className="flex w-full flex-col justify-center gap-sm sm:w-auto sm:flex-row">
          <InverseLink href="/register">{t("cta")}</InverseLink>
          {demo ? (
            <a
              href={demo}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center justify-center gap-xs rounded-full border border-on-primary px-xl py-md font-semibold text-on-primary transition-colors duration-200 hover:bg-on-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-on-primary focus-visible:ring-offset-2 focus-visible:ring-offset-primary focus-visible:outline-none"
            >
              {t("demo")}
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function InverseLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center gap-xs rounded-full bg-on-primary px-xl py-md font-semibold text-primary transition-colors duration-200 hover:bg-secondary-container focus-visible:ring-2 focus-visible:ring-on-primary focus-visible:ring-offset-2 focus-visible:ring-offset-primary focus-visible:outline-none"
    >
      {children}
      <Icon name="arrow_forward" className="text-icon-lg" flipRtl />
    </Link>
  );
}

const NUMBERS = ["languages", "minutes", "price", "install"] as const;

/** Key figures under the hero, counting up when they come into view. */
export async function Numbers() {
  const t = await getTranslations("landing.numbers");
  return (
    <section aria-label={t("languages.label")} className="border-y border-surface-container-high">
      <dl className="mx-auto grid w-full max-w-7xl grid-cols-2 gap-lg px-gutter py-xl lg:grid-cols-4 lg:px-container-margin-desktop">
        {NUMBERS.map((k) => (
          <div key={k} className="flex reveal flex-col items-center gap-xs text-center">
            <dt className="order-2 text-body-sm text-on-surface-variant">{t(`${k}.label`)}</dt>
            <dd className="order-1 text-hero text-primary">
              <CountUp value={Number(t(`${k}.value`))} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Stand-in for a missing screenshot: big feature icon with three floating companions. */
function Illustration({ icon, extras }: { icon: string; extras: readonly string[] }) {
  const spots = ["-top-md start-lg", "top-1/3 -end-md", "-bottom-md start-1/3"];
  return (
    <div aria-hidden="true" className="relative mx-auto aspect-square w-4/5 max-w-96 parallax">
      <div className="absolute inset-0 rounded-full bg-secondary-container/70 motion-safe:animate-drift" />
      <div className="absolute inset-lg rounded-full bg-surface-container-lowest shadow-card-warm" />
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-32 w-32 items-center justify-center rounded-3xl bg-primary text-on-primary shadow-button-warm">
          <Icon name={icon} className="text-icon-3xl" />
        </span>
      </div>
      {extras.map((e, i) => (
        <span
          key={e}
          style={{ animationDelay: `${-i * 4}s` }}
          className={`absolute ${spots[i]} flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-container-lowest text-primary shadow-card-warm motion-safe:animate-drift`}
        >
          <Icon name={e} className="text-icon-xl" />
        </span>
      ))}
    </div>
  );
}

/**
 * Solution card that turns over (3D, CSS only) on hover, keyboard focus or tap, showing a capture
 * of the feature. The front sets the card's height; the back covers it. Reduced motion: the back
 * swaps in without the rotation.
 */
function FlipCard({
  icon,
  title,
  body,
  shot,
}: {
  icon: string;
  title: string;
  body: string;
  shot: { src: string; width: number; height: number } | null;
}) {
  return (
    <div
      tabIndex={0}
      className={`group block h-full cursor-pointer rounded-xl perspective-distant ${LINK_FOCUS}`}
    >
      <div className="relative h-full transition-transform duration-700 transform-3d group-hover:rotate-y-180 group-focus:rotate-y-180 motion-reduce:transition-none">
        {/* Front */}
        <div className="flex h-full flex-col gap-sm rounded-xl border border-surface-container-high bg-surface-container-lowest p-lg backface-hidden">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary-container text-primary">
            <Icon name={icon} className="text-icon-xl" />
          </span>
          <h3 className="text-body-lg font-bold text-on-surface">{title}</h3>
          <p className="text-body-sm text-on-surface-variant">{body}</p>
          <span
            aria-hidden="true"
            className="mt-auto inline-flex items-center gap-xs pt-xs text-caption font-semibold text-primary"
          >
            <Icon name="flip" className="text-icon-sm" />
          </span>
        </div>
        {/* Back */}
        <div className="absolute inset-0 rotate-y-180 overflow-hidden rounded-xl bg-primary text-on-primary shadow-card-warm backface-hidden">
          {shot ? (
            <>
              <Image
                src={shot.src}
                width={shot.width}
                height={shot.height}
                alt={title}
                sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
                className="h-full w-full object-cover object-top"
              />
              <p className="absolute inset-x-0 bottom-0 bg-primary/90 px-md py-sm text-body-sm font-semibold">
                {title}
              </p>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-sm p-lg text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-on-primary/15">
                <Icon name={icon} className="text-icon-2xl" />
              </span>
              <p className="text-body-lg font-bold">{title}</p>
              <p className="text-body-sm opacity-90">{body}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
