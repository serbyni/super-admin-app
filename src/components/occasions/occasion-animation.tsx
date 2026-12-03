"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { OccasionAsset } from "@/lib/occasions/schema";

/*
 * One occasion decoration file. Images and SVGs show as they are. Lottie animations show their
 * still poster first; the player (lottie-web light, downloaded only then) starts when the visitor
 * first interacts with the page (or at once with `eager`, e.g. the owner's preview), only while
 * the decoration is on screen, and never when reduced motion is asked for.
 * Keep this file identical in super-admin-app and cafe-app.
 */

const noop = () => () => {};
const motionOk = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let interacted = false;
const waiting = new Set<() => void>();
/** Calls `cb` once the visitor has touched, scrolled, typed or moved the mouse (at once if so). */
function afterFirstInteraction(cb: () => void): () => void {
  if (interacted) {
    cb();
    return () => {};
  }
  if (waiting.size === 0) {
    const events = ["pointerdown", "pointermove", "touchstart", "scroll", "keydown", "wheel"];
    const go = () => {
      interacted = true;
      events.forEach((e) => window.removeEventListener(e, go));
      const all = [...waiting];
      waiting.clear();
      all.forEach((f) => f());
    };
    events.forEach((e) => window.addEventListener(e, go, { passive: true }));
  }
  waiting.add(cb);
  return () => waiting.delete(cb);
}

/** Animation files, fetched once per URL. */
const files = new Map<string, Promise<unknown>>();
const load = (url: string) => {
  let p = files.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    p.catch(() => files.delete(url));
    files.set(url, p);
  }
  return p;
};

export function OccasionAnimation({
  asset,
  className = "",
  fit = "contain",
  eager = false,
}: {
  asset: OccasionAsset;
  /** Size and position of the box (must be positioned: relative, absolute or fixed). */
  className?: string;
  /** contain: whole drawing visible; cover: fills the box (cropped). */
  fit?: "contain" | "cover";
  /** Start without waiting for an interaction (previews). */
  eager?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const motion = useSyncExternalStore(noop, motionOk, () => false);
  const animated = asset.kind === "lottie" && motion;

  useEffect(() => {
    const el = host.current;
    if (!animated || !el) return;
    let anim: { play: () => void; pause: () => void; destroy: () => void } | null = null;
    let visible = false;
    let gone = false;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (anim) (visible ? anim.play : anim.pause).call(anim);
    });
    io.observe(el);
    const start = async () => {
      try {
        const [{ default: lottie }, data] = await Promise.all([
          import("lottie-web/build/player/lottie_light"),
          load(asset.url),
        ]);
        if (gone) return;
        anim = lottie.loadAnimation({
          container: el,
          renderer: "svg",
          loop: true,
          autoplay: visible,
          animationData: data,
          rendererSettings: {
            preserveAspectRatio: fit === "cover" ? "xMidYMid slice" : "xMidYMid meet",
          },
        });
        setPlaying(true);
      } catch {
        // Keep the still poster.
      }
    };
    const cancel = eager ? (void start(), () => {}) : afterFirstInteraction(() => void start());
    return () => {
      gone = true;
      cancel();
      io.disconnect();
      anim?.destroy();
    };
  }, [animated, asset.url, eager, fit]);

  const still = asset.kind === "lottie" ? asset.poster : asset.url;
  return (
    <div aria-hidden="true" className={`pointer-events-none ${className}`}>
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element -- decoration from the public occasions bucket
        <img
          src={still}
          alt=""
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${fit === "cover" ? "object-cover" : "object-contain"} ${playing ? "opacity-0" : "opacity-100"}`}
        />
      ) : null}
      <div ref={host} className="absolute inset-0" />
    </div>
  );
}
