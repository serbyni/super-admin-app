"use client";

import { Bagel_Fat_One, Lalezar } from "next/font/google";
import type { CSSProperties } from "react";
import {
  OccasionBanner,
  OccasionButtonIcon,
  OccasionCardBadge,
  OccasionGarland,
  OccasionPattern,
  useOccasionButton,
} from "@/components/occasions/occasion-decor";
import { Icon } from "@/components/ui/icon";
import type { CafePalette } from "@/lib/cafes/theme";
import { mediaUrl } from "@/lib/media/config";
import { accentWords } from "@/lib/website/accent";
import {
  WEEKDAYS,
  groupHours,
  type OpeningDay,
  type Website,
  type WebsiteImage,
  type WebsiteSection,
} from "@/lib/website/schema";

/*
 * Phone-sized preview of the café home, in the café's colours: a close sketch of what cafe-app
 * renders (Kiln-style): the hero over the cup with the chunky display font and the coloured word,
 * "Today's pour", the dark highlights band, "How ordering works" as numbered photo cards, the
 * story + gallery in a dark block, the menu in big type. Colours are per-café runtime values
 * (inline styles), not design tokens. Inside an OccasionProvider it also shows the occasion's
 * decorations where the café site shows them (pattern, garland, banner, buttons, card corners).
 */

// Same faces as the café site; loaded only where the preview is shown.
const bagel = Bagel_Fat_One({ subsets: ["latin"], weight: "400", preload: false });
const lalezar = Lalezar({ subsets: ["arabic", "latin"], weight: "400", preload: false });

function Photo({ image, className }: { image: WebsiteImage; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- user photo from Supabase Storage
    <img src={mediaUrl(image.path)} alt={image.alt} className={`object-cover ${className}`} />
  );
}

/** A featured menu item as the website shows it (price already formatted). */
export type FeaturedItem = { id: string; name: string; price: string; image: WebsiteImage | null };

export type PreviewLabels = {
  headline: string;
  viewMenu: string;
  /** The 3 "How ordering works" steps. */
  steps: string[];
  /** Monday first. */
  days: string[];
  closed: string;
  hours?: string;
  /** "Today's pour" caption and the "Popular" menu tab. */
  today?: string;
  popular?: string;
};
const PREVIEW_EN: PreviewLabels = {
  headline: "Your headline",
  viewMenu: "View menu",
  steps: ["Scan the table QR code", "Choose from the menu", "We bring your order"],
  days: [...WEEKDAYS],
  closed: "Closed",
  today: "Today's pour",
  popular: "Popular",
};

type Section<T extends WebsiteSection["type"]> = Extract<WebsiteSection, { type: T }>;

/** Headline with its coloured word. */
function Accent({ text, color }: { text: string; color: string }) {
  const words = accentWords(text);
  return (
    <>
      {words.map((w, i) => (
        <span key={i} style={w.accent ? { color } : undefined}>
          {w.word}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

/** Still cup (the café site shows it live in 3D). */
function Cup({ p }: { p: CafePalette }) {
  return (
    <svg viewBox="0 0 200 150" className="mx-auto h-28 w-auto" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="82" ry="18" fill="#e9dfd3" />
      <path d="M48 40 L60 112 Q100 128 140 112 L152 40 Z" fill="#fbf6f0" />
      <path d="M56 92 L60 112 Q100 128 140 112 L144 92 Q100 104 56 92 Z" fill={p.primary} />
      <path d="M150 55 C 182 52, 182 96, 145 95" fill="none" stroke="#efe6dc" strokeWidth="9" />
      <ellipse cx="100" cy="40" rx="52" ry="14" fill="#fffaf4" />
      <ellipse cx="100" cy="41" rx="46" ry="11" fill="#b07a48" />
      <path
        d="M100 50 C 86 46 84 38 93 36 C 97 35 99 37 100 39 C 101 37 103 35 107 36 C 116 38 114 46 100 50 Z"
        fill="#faf4ea"
      />
    </svg>
  );
}

export function WebsitePreview({
  website,
  palette,
  cafeName,
  contact,
  featured = [],
  labels = PREVIEW_EN,
  locale = "en",
  framed = true,
}: {
  website: Website;
  palette: CafePalette;
  cafeName: string;
  /** Footer: address, phone and opening hours (Settings), as the café site shows them. */
  contact: { address: string | null; phone: string | null; hours?: OpeningDay[] | null };
  featured?: FeaturedItem[];
  /** Fixed texts of the page (the editor passes them in the owner's language). */
  labels?: PreviewLabels;
  /** Language of the previewed texts (Arabic uses the Arabic display face). */
  locale?: string;
  /** Own rounded frame (editor) or fill the parent's screen (occasion device preview). */
  framed?: boolean;
}) {
  const p = palette;
  const festive = useOccasionButton();
  const display: CSSProperties = {
    fontFamily: `${(locale === "ar" ? lalezar : bagel).style.fontFamily}, sans-serif`,
  };
  const { hero } = website;
  const enabled = website.sections.filter((s) => s.enabled);
  const story = enabled.find((s): s is Section<"story"> => s.type === "story") ?? null;
  const gallery = enabled.find((s): s is Section<"gallery"> => s.type === "gallery") ?? null;
  const photos = [hero.image, story?.image ?? null, ...(gallery?.images ?? [])].filter(
    (x): x is WebsiteImage => !!x,
  );
  // Story and gallery share one block, where the first of them sits.
  const storyAt = enabled.findIndex((s) => s.type === "story" || s.type === "gallery");

  return (
    <div
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`relative isolate w-full ${framed ? "mx-auto max-w-card-sm overflow-hidden rounded-2xl border border-surface-container-high shadow-card-warm" : "min-h-full"}`}
      style={{ backgroundColor: p.surface, color: p.onSurface }}
    >
      <OccasionPattern />
      <div
        className="relative z-20 flex items-center gap-xs px-md py-sm text-body-md font-bold"
        style={{ color: p.primary, backgroundColor: p.surface }}
      >
        <Icon name="local_cafe" className="text-icon-lg" />
        <span className="truncate">{cafeName}</span>
        <OccasionGarland />
      </div>
      <OccasionBanner closable={false} closeLabel="" className="mx-sm mt-lg" />

      {/* Hero over the cup */}
      <section
        className="flex flex-col gap-sm px-md pt-sm pb-lg"
        style={{
          backgroundImage: `radial-gradient(ellipse at 60% 20%, ${p.container}, ${p.surface} 70%)`,
        }}
      >
        <Cup p={p} />
        {hero.badge ? (
          <span
            className="w-fit rounded-full px-sm py-xs text-caption font-semibold uppercase"
            style={{ backgroundColor: p.container, color: p.onContainer }}
          >
            {hero.badge}
          </span>
        ) : null}
        <h1 className="text-headline-md leading-tight" style={display} dir="auto">
          <Accent text={hero.title || labels.headline} color={p.primary} />
        </h1>
        {hero.subtitle ? (
          <p className="text-body-sm opacity-80" dir="auto">
            {hero.subtitle}
          </p>
        ) : null}
        <span
          className={`flex w-fit items-center gap-xs rounded-xl px-md py-sm text-body-sm font-semibold ${festive}`}
          style={{ backgroundColor: p.deep, color: p.onDeep }}
        >
          <Icon name="menu_book" className="text-icon-md" /> {labels.viewMenu}
          <OccasionButtonIcon />
        </span>
        {featured[0] ? (
          <div
            className="relative mt-sm flex flex-col gap-xs border-t pt-sm"
            style={{ borderColor: p.variant }}
          >
            <OccasionCardBadge className="end-0 top-xs h-12 w-12" />
            <span className="text-caption tracking-widest uppercase" style={{ color: p.primary }}>
              {labels.today ?? PREVIEW_EN.today}
            </span>
            <span className="text-body-lg" style={display} dir="auto">
              {featured[0].name}
            </span>
            <span
              className="w-fit rounded-full px-sm text-caption font-bold"
              style={{ backgroundColor: p.deep, color: p.onDeep }}
              dir="ltr"
            >
              {featured[0].price}
            </span>
          </div>
        ) : null}
      </section>

      {/* Highlights band */}
      {hero.highlights.length ? (
        <div
          className="flex gap-md overflow-hidden px-md py-sm whitespace-nowrap"
          style={{ backgroundColor: p.deep, color: p.onDeep }}
        >
          {hero.highlights.map((h, i) => (
            <span key={i} className="inline-flex items-center gap-xs text-body-sm" style={display}>
              <Icon name={h.icon} className="text-icon-sm" />
              {h.label || "…"}
              <span
                aria-hidden="true"
                className="h-1 w-1 rounded-full"
                style={{ backgroundColor: p.deepAccent }}
              />
            </span>
          ))}
        </div>
      ) : null}

      {enabled.map((s, i) => {
        if (s.type === "how_it_works")
          return (
            <section key={s.type} className="flex flex-col gap-sm px-md py-lg">
              <h2 className="text-body-lg" style={display} dir="auto">
                <Accent text={s.title} color={p.primary} />
              </h2>
              {s.text ? <p className="text-caption opacity-80">{s.text}</p> : null}
              <ol className="relative flex flex-col">
                <OccasionCardBadge />
                {labels.steps.slice(0, 3).map((label, n) => {
                  const tone = [
                    [p.container, p.onContainer, p.primary],
                    [p.variant, p.onVariant, p.primary],
                    [p.deep, p.onDeep, p.deepAccent],
                  ][n];
                  return (
                    <li
                      key={n}
                      className={`flex items-center gap-sm overflow-hidden rounded-xl shadow-sm ${n ? "-mt-xs" : ""}`}
                      style={{ backgroundColor: tone[0], color: tone[1] }}
                    >
                      <span className="flex flex-1 items-center gap-xs p-sm">
                        <span className="text-headline-md" style={{ ...display, color: tone[2] }}>
                          {String(n + 1).padStart(2, "0")}
                        </span>
                        <span className="text-caption font-semibold">{label}</span>
                      </span>
                      {photos[n] ? (
                        <Photo image={photos[n]} className="h-14 w-20 shrink-0" />
                      ) : (
                        <span className="h-14 w-20 shrink-0" style={{ backgroundColor: tone[2] }} />
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        if (s.type === "story" || s.type === "gallery") {
          if (i !== storyAt) return null;
          return (
            <section key="story" className="px-xs py-xs">
              <div
                className="flex flex-col gap-sm rounded-2xl p-md"
                style={{ backgroundColor: p.deep, color: p.onDeep }}
              >
                {story ? (
                  <>
                    <h2 className="text-body-lg" style={display} dir="auto">
                      <Accent text={story.title} color={p.deepAccent} />
                    </h2>
                    {story.text ? (
                      <p
                        className="line-clamp-4 text-caption whitespace-pre-line opacity-85"
                        dir="auto"
                      >
                        {story.text}
                      </p>
                    ) : null}
                    {story.points.length ? (
                      <div className="flex flex-wrap gap-xs">
                        {story.points.map((pt, i) => (
                          <span
                            key={i}
                            className="rounded-lg border px-sm py-xs text-caption"
                            style={{ borderColor: `${p.onDeep}33` }}
                          >
                            {pt.title}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </>
                ) : null}
                {[...(story?.image ? [story.image] : []), ...(gallery?.images ?? [])].length ? (
                  <div className="flex gap-xs overflow-hidden">
                    {[...(story?.image ? [story.image] : []), ...(gallery?.images ?? [])]
                      .slice(0, 4)
                      .map((img) => (
                        <Photo
                          key={img.path}
                          image={img}
                          className="aspect-portrait w-1/3 shrink-0 rounded-lg"
                        />
                      ))}
                  </div>
                ) : null}
                {story?.quote ? (
                  <p className="text-center text-body-sm" style={display} dir="auto">
                    “{story.quote}”
                  </p>
                ) : null}
              </div>
            </section>
          );
        }
        return (
          <section key={s.type} className="flex flex-col gap-sm px-md py-lg">
            <h2 className="text-body-lg" style={display} dir="auto">
              <Accent text={s.title} color={p.primary} />
            </h2>
            {featured.length ? (
              <span
                className="w-fit rounded-full px-sm py-xs text-caption font-semibold"
                style={{ backgroundColor: p.primary, color: p.onPrimary }}
              >
                {labels.popular ?? PREVIEW_EN.popular}
              </span>
            ) : null}
            <ul className="relative flex flex-col">
              <OccasionCardBadge className="end-0 -top-10 h-12 w-12" />
              {(featured.length
                ? featured
                : [
                    { id: "a", name: "—", price: "" },
                    { id: "b", name: "—", price: "" },
                  ]
              ).map((f) => (
                <li
                  key={f.id}
                  className="flex items-baseline justify-between gap-sm border-b py-xs"
                  style={{ borderColor: p.variant }}
                >
                  <span className="truncate text-body-md" style={display} dir="auto">
                    {f.name}
                  </span>
                  <span className="shrink-0 text-body-sm" style={display} dir="ltr">
                    {f.price}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <footer
        className="flex flex-col gap-xs px-md py-lg text-body-sm"
        style={{ backgroundColor: p.variant, color: p.onVariant }}
      >
        {contact.hours ? (
          <>
            <p
              className="flex items-center gap-xs font-semibold uppercase"
              style={{ color: p.primary }}
            >
              <Icon name="schedule" className="text-icon-md" /> {labels.hours ?? "Opening hours"}
            </p>
            {groupHours(contact.hours, { days: labels.days, closed: labels.closed }).map((g) => (
              <p key={g.days} className="flex justify-between gap-sm">
                <span>{g.days}</span>
                <span>{g.hours}</span>
              </p>
            ))}
          </>
        ) : null}
        {contact.address ? <p className="pt-xs">{contact.address}</p> : null}
        {contact.phone ? <p>{contact.phone}</p> : null}
      </footer>
    </div>
  );
}
