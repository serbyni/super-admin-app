"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import type { HeroSceneLabels } from "./hero-scene";

/** three.js scene loaded only in the browser, after the page (keeps the first load light). */
const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false, loading: () => null });

const noop = () => () => {};
let webglCache: boolean | undefined;
function hasWebgl(): boolean {
  if (webglCache === undefined) {
    const c = document.createElement("canvas");
    webglCache = !!(c.getContext("webgl2") || c.getContext("webgl"));
  }
  return webglCache;
}

/** Hero illustration: 3D scene when WebGL is available, else the static fallback (children). */
export function HeroVisual({
  labels,
  qrUrl,
  rtl,
  label,
  children,
}: {
  labels: HeroSceneLabels;
  qrUrl: string;
  rtl: boolean;
  label: string;
  children: React.ReactNode;
}) {
  // null on the server and before hydration; then whether the browser can draw WebGL.
  const webgl = useSyncExternalStore(noop, hasWebgl, () => null);
  return (
    <div className="relative aspect-square w-full">
      {webgl ? (
        <HeroScene labels={labels} qrUrl={qrUrl} rtl={rtl} label={label} />
      ) : webgl === false ? (
        children
      ) : null}
    </div>
  );
}
