"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { HeroSceneLabels } from "./hero-scene";

/** three.js scene, loaded only when it will be shown (keeps the first load light). */
const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false, loading: () => null });

/*
 * Hero illustration. Everyone gets the pre-rendered picture of the 3D scene at once (light, no
 * JavaScript work). Desktop-class devices then load the live, interactive scene once the page has
 * loaded and the browser is idle, and cross-fade to it. Phones, data-saver, low-memory devices,
 * reduced motion and browsers without WebGL keep the picture (floating gently on phones).
 */

const noop = () => () => {};
let liveCache: boolean | undefined;
/** Worth running the live scene here? (big screen, memory, no data saver, motion, WebGL) */
function canRunLive(): boolean {
  if (liveCache !== undefined) return liveCache;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const c = document.createElement("canvas");
  liveCache =
    window.matchMedia("(min-width: 1024px)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !nav.connection?.saveData &&
    (nav.deviceMemory ?? 8) >= 4 &&
    !!(c.getContext("webgl2") || c.getContext("webgl"));
  return liveCache;
}

/** Resolves once the page has loaded and the browser has a quiet moment. */
function afterLoadAndIdle(cb: () => void): () => void {
  let cancelled = false;
  let idle = 0;
  // Safari has no requestIdleCallback: a short timer instead.
  const hasIdle = typeof window.requestIdleCallback === "function";
  const run = () => {
    if (cancelled) return;
    idle = hasIdle
      ? window.requestIdleCallback(cb, { timeout: 2500 })
      : window.setTimeout(cb, 1200);
  };
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", run);
    if (hasIdle) window.cancelIdleCallback(idle);
    else window.clearTimeout(idle);
  };
}

export function HeroVisual({
  labels,
  qrUrl,
  rtl,
  label,
  poster,
}: {
  labels: HeroSceneLabels;
  qrUrl: string;
  rtl: boolean;
  label: string;
  /** Pre-rendered picture of the same scene, in the visitor's language (square). */
  poster: { src: string; width: number; height: number };
}) {
  const live = useSyncExternalStore(noop, canRunLive, () => false);
  const [start, setStart] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => (live ? afterLoadAndIdle(() => setStart(true)) : undefined), [live]);

  return (
    <div className="relative aspect-square w-full">
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-0" : "opacity-100"} ${live ? "" : "motion-safe:animate-float"}`}
      >
        <Image
          src={poster.src}
          width={poster.width}
          height={poster.height}
          alt={label}
          preload
          sizes="(min-width: 1024px) 560px, 92vw"
          className="h-full w-full object-contain"
        />
      </div>
      {start ? (
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
        >
          <HeroScene labels={labels} qrUrl={qrUrl} rtl={rtl} onReady={() => setReady(true)} />
        </div>
      ) : null}
    </div>
  );
}
