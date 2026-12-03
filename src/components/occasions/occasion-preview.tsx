"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { OccasionAmbient } from "./occasion-decor";

/*
 * Device preview of the café site with an occasion: Home | Menu, phone / tablet / computer width,
 * and a full-screen view. The page scrolls inside the "screen"; the ambient animation stays over
 * the screen like on a real device. Wrap in an OccasionProvider (contained, eager).
 */

type Device = "phone" | "tablet" | "desktop";
const WIDTH: Record<Device, string> = {
  phone: "max-w-96",
  tablet: "max-w-3xl",
  desktop: "max-w-6xl",
};
const DEVICE_ICON: Record<Device, string> = {
  phone: "smartphone",
  tablet: "tablet_mac",
  desktop: "desktop_windows",
};

export type OccasionPreviewLabels = {
  home: string;
  menu: string;
  phone: string;
  tablet: string;
  desktop: string;
  fullscreen: string;
  close: string;
};

function Screen({
  device,
  full,
  children,
}: {
  device: Device;
  full: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`@container relative mx-auto w-full overflow-hidden rounded-2xl border border-surface-container-high bg-surface shadow-card-warm ${WIDTH[device]} ${full ? "h-full" : "h-160"}`}
    >
      <div className="absolute inset-0 overflow-y-auto">{children}</div>
      <OccasionAmbient />
    </div>
  );
}

const CHIP =
  "inline-flex items-center gap-xs rounded-full px-sm py-xs text-body-sm font-semibold transition-colors";
const chip = (on: boolean) =>
  `${CHIP} ${on ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"}`;

export function OccasionPreview({
  home,
  menu,
  labels,
}: {
  home: ReactNode;
  menu: ReactNode;
  labels: OccasionPreviewLabels;
}) {
  const [view, setView] = useState<"home" | "menu">("home");
  const [device, setDevice] = useState<Device>("phone");
  const [full, setFull] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (full && !d.open) d.showModal();
    if (!full && d.open) d.close();
  }, [full]);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-xs">
      <div role="group" aria-label={`${labels.home} / ${labels.menu}`} className="flex gap-xs">
        {(["home", "menu"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={chip(view === v)}
          >
            <Icon name={v === "home" ? "home" : "restaurant_menu"} className="text-icon-md" />
            {labels[v]}
          </button>
        ))}
      </div>
      <span className="mx-xs h-6 w-px bg-outline-variant" aria-hidden="true" />
      <div role="group" aria-label={labels.phone} className="flex gap-xs">
        {(["phone", "tablet", "desktop"] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={device === d}
            aria-label={labels[d]}
            title={labels[d]}
            onClick={() => setDevice(d)}
            className={chip(device === d)}
          >
            <Icon name={DEVICE_ICON[d]} className="text-icon-md" />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setFull(!full)}
        className={`${CHIP} ms-auto border border-outline-variant text-on-surface hover:bg-surface-container`}
      >
        <Icon name={full ? "close_fullscreen" : "open_in_full"} className="text-icon-md" />
        {full ? labels.close : labels.fullscreen}
      </button>
    </div>
  );
  const page = view === "home" ? home : menu;

  return (
    <div className="flex flex-col gap-sm">
      {full ? null : toolbar}
      {full ? null : (
        <Screen device={device} full={false}>
          {page}
        </Screen>
      )}
      <dialog
        ref={dialog}
        onClose={() => setFull(false)}
        aria-label={labels.fullscreen}
        className="m-0 h-full max-h-none w-full max-w-none bg-surface-container p-md backdrop:bg-inverse-surface/50"
      >
        {full ? (
          <div className="flex h-full flex-col gap-sm">
            {toolbar}
            <div className="min-h-0 flex-1">
              <Screen device={device} full>
                {page}
              </Screen>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
