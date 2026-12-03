"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { triText, type OccasionDecor, type OccasionPart } from "@/lib/occasions/schema";
import { OccasionAnimation } from "./occasion-animation";

/*
 * Occasion decorations (Ramadan lanterns, Christmas snow…) for the café site and the owner's
 * preview. One provider gives the active decoration to every piece; each piece shows only when
 * its part is switched on, and nothing at all without an occasion.
 * Keep this file identical in super-admin-app and cafe-app.
 */

type Ctx = { decor: OccasionDecor | null; locale: string; eager: boolean; contained: boolean };
const OccasionContext = createContext<Ctx>({
  decor: null,
  locale: "fr",
  eager: false,
  contained: false,
});

export function OccasionProvider({
  decor,
  locale,
  eager = false,
  contained = false,
  children,
}: {
  decor: OccasionDecor | null;
  locale: string;
  /** Start animations at once (previews) instead of on the first interaction. */
  eager?: boolean;
  /** Inside a framed preview: page layers fill the frame instead of the screen. */
  contained?: boolean;
  children: ReactNode;
}) {
  return (
    <OccasionContext.Provider value={{ decor, locale, eager, contained }}>
      {children}
    </OccasionContext.Provider>
  );
}

/** The decoration when `part` is switched on, else null. */
export function useOccasionPart(part: OccasionPart): OccasionDecor | null {
  const { decor } = useContext(OccasionContext);
  return decor && decor.parts.includes(part) ? decor : null;
}

/** Wiggle for the main buttons while the "buttons" part is on ("" otherwise). */
export function useOccasionButton(): string {
  return useOccasionPart("buttons") ? "motion-safe:animate-wiggle" : "";
}

/** Wraps a main button so it wiggles now and then while the "buttons" part is on. */
export function OccasionWiggle({
  className = "inline-flex",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <span className={`${className} ${useOccasionButton()}`}>{children}</span>;
}

/** The occasion's greeting in the page language ("" without an occasion). */
export function useOccasionGreeting(): string {
  const { decor, locale } = useContext(OccasionContext);
  return decor ? triText(decor.greeting, locale) : "";
}

/** Soft repeating pattern behind the page content (part "background"). */
export function OccasionPattern() {
  const { contained } = useContext(OccasionContext);
  const decor = useOccasionPart("background");
  const tile = decor?.assets.background;
  if (!tile) return null;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${contained ? "absolute" : "fixed"} inset-0 -z-10 opacity-25`}
      style={{ backgroundImage: `url(${tile.url})`, backgroundSize: "7.5rem" }}
    />
  );
}

/**
 * Ambient animation (snow, lanterns, confetti) floating over the screen, never catching taps
 * (part "background"). Wide screens repeat the tall drawing side by side. In a framed preview,
 * place it over the frame's screen (not its scrolling content).
 */
export function OccasionAmbient() {
  const { contained, eager } = useContext(OccasionContext);
  const decor = useOccasionPart("background");
  const art = decor?.assets.ambient;
  if (!art) return null;
  // Second / third copies from tablet / desktop widths (the frame's width in a preview).
  const wide = contained ? ["@md:block", "@3xl:block"] : ["md:block", "xl:block"];
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${contained ? "absolute" : "fixed"} inset-0 z-30 flex justify-center overflow-hidden opacity-80`}
    >
      {[0, 1, 2].map((i) => (
        <OccasionAnimation
          key={i}
          asset={art}
          eager={eager}
          fit="cover"
          className={`relative aspect-tall h-full shrink-0 ${i ? `hidden ${wide[i - 1]}` : ""}`}
        />
      ))}
    </div>
  );
}

/** Garland hanging under the header. Place inside a positioned header. */
export function OccasionGarland({
  className = "absolute inset-x-0 top-full",
}: {
  className?: string;
}) {
  const decor = useOccasionPart("header");
  const strip = decor?.assets.header;
  if (!strip) return null;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none h-8 ${className}`}
      style={{
        backgroundImage: `url(${strip.url})`,
        backgroundSize: "auto 100%",
        backgroundRepeat: "repeat-x",
      }}
    />
  );
}

/** Small animated decoration in a card corner. The card must be positioned. */
export function OccasionCardBadge({
  className = "-end-2 -top-3 h-12 w-12",
}: {
  className?: string;
}) {
  const { eager } = useContext(OccasionContext);
  const decor = useOccasionPart("cards");
  const art = decor?.assets.card;
  if (!art) return null;
  return <OccasionAnimation asset={art} eager={eager} className={`absolute z-10 ${className}`} />;
}

/** The occasion's icon, for a main button. */
export function OccasionButtonIcon({ className = "h-5 w-5" }: { className?: string }) {
  const decor = useOccasionPart("buttons");
  const icon = decor?.assets.button;
  if (!icon) return null;
  // eslint-disable-next-line @next/next/no-img-element -- decoration from the public occasions bucket
  return <img src={icon.url} alt="" aria-hidden="true" className={`shrink-0 ${className}`} />;
}

const closedKey = (key: string) => `occasion-banner-closed:${key}`;
const noop = () => () => {};

/** Greeting banner (illustration + greeting). Visitors can close it for their visit. */
export function OccasionBanner({
  closeLabel,
  closable = true,
  className = "",
}: {
  closeLabel: string;
  closable?: boolean;
  className?: string;
}) {
  const decor = useOccasionPart("banner");
  const greeting = useOccasionGreeting();
  const wasClosed = useSyncExternalStore(
    noop,
    () => !!decor && sessionStorage.getItem(closedKey(decor.key)) === "1",
    () => false,
  );
  const [closed, setClosed] = useState(false);
  const art = decor?.assets.banner;
  if (!decor || !art || closed || (closable && wasClosed)) return null;
  return (
    <section
      aria-label={greeting}
      className={`relative flex items-center gap-md overflow-hidden rounded-2xl bg-surface-container-lowest p-sm shadow-sm ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- decoration from the public occasions bucket */}
      <img src={art.url} alt="" aria-hidden="true" className="h-16 w-auto shrink-0 rounded-xl" />
      <p className="min-w-0 flex-1 text-body-lg font-bold text-on-surface" dir="auto">
        {greeting}
      </p>
      {closable ? (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={() => {
            sessionStorage.setItem(closedKey(decor.key), "1");
            setClosed(true);
          }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
        >
          <Icon name="close" className="text-icon-md" />
        </button>
      ) : null}
    </section>
  );
}

/** Illustration + greeting for an empty state ("menu coming soon"); null without the part. */
export function OccasionEmptyArt({ className = "mx-auto h-24 w-auto" }: { className?: string }) {
  const { eager } = useContext(OccasionContext);
  const decor = useOccasionPart("empty");
  const art = decor?.assets.empty;
  if (!art) return null;
  if (art.kind === "lottie")
    return <OccasionAnimation asset={art} eager={eager} className={`relative ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- decoration from the public occasions bucket
  return <img src={art.url} alt="" aria-hidden="true" className={`rounded-2xl ${className}`} />;
}
