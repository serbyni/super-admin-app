"use client";

import {
  OccasionBanner,
  OccasionButtonIcon,
  OccasionCardBadge,
  OccasionEmptyArt,
  OccasionGarland,
  OccasionPattern,
  useOccasionButton,
  useOccasionGreeting,
} from "@/components/occasions/occasion-decor";
import { Icon } from "@/components/ui/icon";
import type { CafePalette } from "@/lib/cafes/theme";
import { mediaUrl } from "@/lib/media/config";
import type { WebsiteImage } from "@/lib/website/schema";

/*
 * Sketch of the café's menu page (list view) for the owner's occasion preview: search, category
 * chips, item cards with their "+" buttons, or the "menu coming soon" card — with the occasion's
 * decorations where the café site shows them.
 */

export type PreviewMenu = {
  categories: {
    id: string;
    name: string;
    icon: string | null;
    items: {
      id: string;
      name: string;
      price: string;
      description: string;
      image: WebsiteImage | null;
    }[];
  }[];
};

export type MenuPreviewLabels = {
  search: string;
  comingSoonTitle: string;
  comingSoonBody: string;
};

export function MenuPreview({
  menu,
  palette: p,
  cafeName,
  labels,
  locale,
}: {
  menu: PreviewMenu;
  palette: CafePalette;
  cafeName: string;
  labels: MenuPreviewLabels;
  locale: string;
}) {
  const festive = useOccasionButton();
  const greeting = useOccasionGreeting();
  const cats = menu.categories.filter((c) => c.items.length).slice(0, 3);
  return (
    <div
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className="relative isolate min-h-full w-full"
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
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-md px-md pt-lg pb-xl">
        <OccasionBanner closable={false} closeLabel="" />
        {cats.length ? (
          <>
            <div className="flex items-center gap-sm rounded-full bg-surface-container-lowest px-md py-sm text-body-sm text-on-surface-variant shadow-sm">
              <Icon name="search" className="text-icon-lg" /> {labels.search}
            </div>
            <div className="flex gap-xs overflow-hidden">
              {cats.map((c, i) => (
                <span
                  key={c.id}
                  className="flex shrink-0 items-center gap-xs rounded-full px-md py-xs text-body-sm font-semibold"
                  style={
                    i === 0
                      ? { backgroundColor: p.primary, color: p.onPrimary }
                      : { backgroundColor: p.container, color: p.onContainer }
                  }
                >
                  {c.icon ? <Icon name={c.icon} className="text-icon-md" /> : null}
                  {c.name}
                </span>
              ))}
            </div>
            {cats.map((c) => (
              <section key={c.id} className="flex flex-col gap-sm">
                <h2 className="flex items-center gap-xs text-headline-md font-bold" dir="auto">
                  {c.icon ? <Icon name={c.icon} className="text-icon-xl" /> : null}
                  {c.name}
                </h2>
                <ul className="grid gap-sm @3xl:grid-cols-2">
                  {c.items.slice(0, 4).map((it) => (
                    <li
                      key={it.id}
                      className="relative flex gap-sm rounded-2xl bg-surface-container-lowest p-sm shadow-sm"
                    >
                      <OccasionCardBadge />
                      {it.image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- menu photo from Supabase Storage
                        <img
                          src={mediaUrl(it.image.path)}
                          alt=""
                          className="h-20 w-20 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <span
                          className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: p.container, color: p.onContainer }}
                        >
                          <Icon name="restaurant" className="text-icon-xl" />
                        </span>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-xs">
                        <span className="truncate text-body-md font-bold" dir="auto">
                          {it.name}
                        </span>
                        {it.description ? (
                          <span
                            className="line-clamp-2 text-caption text-on-surface-variant"
                            dir="auto"
                          >
                            {it.description}
                          </span>
                        ) : null}
                        <span className="mt-auto flex items-center justify-between gap-sm">
                          <span className="text-body-sm font-bold" dir="ltr">
                            {it.price}
                          </span>
                          <span
                            className={`flex h-9 items-center gap-xs rounded-full px-sm ${festive}`}
                            style={{ backgroundColor: p.primary, color: p.onPrimary }}
                          >
                            <OccasionButtonIcon className="h-4 w-4" />
                            <Icon name="add" className="text-icon-md" />
                          </span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        ) : (
          <section className="rounded-2xl bg-surface-container-lowest p-lg text-center shadow-card-warm">
            <OccasionEmptyArt className="mx-auto mb-sm h-24 w-auto" />
            <h1 className="text-headline-md text-on-surface">{labels.comingSoonTitle}</h1>
            <p className="mt-xs text-body-sm text-on-surface-variant">{labels.comingSoonBody}</p>
            {greeting ? (
              <p className="mt-sm text-body-md font-bold" style={{ color: p.primary }} dir="auto">
                {greeting}
              </p>
            ) : null}
          </section>
        )}
      </div>
    </div>
  );
}
