"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { OccasionProvider } from "@/components/occasions/occasion-decor";
import { OccasionPreview } from "@/components/occasions/occasion-preview";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { MenuPreview, type PreviewMenu } from "@/components/website/menu-preview";
import {
  WebsitePreview,
  type FeaturedItem,
  type PreviewLabels,
} from "@/components/website/website-preview";
import { useMsg } from "@/i18n/use-msg";
import type { CafePalette } from "@/lib/cafes/theme";
import { languageLabel } from "@/lib/i18n/languages";
import { cleanTri, type MyOccasion } from "@/lib/occasions/manage";
import { OCCASION_PARTS, triText, type OccasionPart, type Tri } from "@/lib/occasions/schema";
import type { OpeningDay, Website } from "@/lib/website/schema";
import { saveOccasionAction } from "./actions";

const PART_ICON: Record<OccasionPart, string> = {
  background: "wallpaper",
  cards: "style",
  buttons: "smart_button",
  header: "celebration",
  banner: "featured_video",
  empty: "hourglass_empty",
  book: "menu_book",
};
const LANGS = ["fr", "en", "ar"] as const;

/**
 * Website › Occasion: the occasions open to the café now (from about a week before they start),
 * each switched on/off with the parts to decorate and the greeting, saved at once. The preview
 * (home or menu, phone / tablet / computer, full screen) shows the decorations live.
 */
export function OccasionMode({
  slug,
  cafeName,
  palette,
  contact,
  website,
  featured,
  menu,
  occasions,
  initialId,
  previewLabels,
}: {
  slug: string;
  cafeName: string;
  palette: CafePalette;
  contact: { address: string | null; phone: string | null; hours: OpeningDay[] | null };
  /** The published site (else the draft), drawn under the decorations. */
  website: Website;
  featured: FeaturedItem[];
  menu: PreviewMenu;
  occasions: MyOccasion[];
  /** Period to open first (from the notification link). */
  initialId: string | null;
  previewLabels: PreviewLabels;
}) {
  const t = useTranslations("occasions");
  const m = useMsg();
  const locale = useLocale();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState(
    occasions.find((o) => o.windowId === initialId)?.windowId ?? occasions[0]?.windowId ?? null,
  );
  // Saved state per period (the list chips), and the form of the open one.
  const [saved, setSaved] = useState(() => new Map(occasions.map((o) => [o.windowId, o])));
  const current = selected ? (saved.get(selected) ?? null) : null;
  const [form, setForm] = useState(() => formOf(current));
  const [lang, setLang] = useState<(typeof LANGS)[number]>(
    LANGS.includes(locale as never) ? (locale as (typeof LANGS)[number]) : "fr",
  );

  const day = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format,
    [locale],
  );
  const fmt = (d: string) => day(new Date(`${d}T00:00:00Z`));

  const open = (id: string) => {
    setSelected(id);
    setForm(formOf(saved.get(id) ?? null));
  };

  if (!current || !form)
    return (
      <section className="flex flex-col items-center gap-sm rounded-2xl bg-surface-container-lowest p-xl text-center shadow-sm">
        <Icon name="celebration" className="text-icon-xl text-primary" />
        <h2 className="text-headline-md text-on-surface">{t("title")}</h2>
        <p className="max-w-card-sm text-body-md text-on-surface-variant">{t("none")}</p>
      </section>
    );

  const decor = {
    ...current.decor,
    parts: form.parts,
    greeting: { ...current.defaultGreeting, ...cleanTri(form.greeting) },
  };
  const dirty =
    form.enabled !== current.enabled ||
    form.parts.join() !== current.parts.join() ||
    JSON.stringify(cleanTri(form.greeting)) !== JSON.stringify(cleanTri(current.greeting));

  const save = () =>
    start(async () => {
      const r = await saveOccasionAction(slug, current.windowId, {
        enabled: form.enabled,
        parts: form.parts,
        greeting: cleanTri(form.greeting) as Record<string, string>,
      });
      if (r.ok) {
        const next = new Map(saved);
        next.set(current.windowId, {
          ...current,
          enabled: form.enabled,
          parts: form.parts,
          greeting: cleanTri(form.greeting),
        });
        setSaved(next);
        toast.show({ variant: "success", title: t("saved") });
      } else toast.show({ variant: "error", title: "code" in r ? t(r.code) : m(r.message) });
    });

  const togglePart = (p: OccasionPart) =>
    setForm({
      ...form,
      parts: form.parts.includes(p)
        ? form.parts.filter((x) => x !== p)
        : OCCASION_PARTS.filter((x) => x === p || form.parts.includes(x)),
    });

  return (
    <div className="grid gap-lg lg:grid-cols-2">
      <div className="flex flex-col gap-lg">
        <p className="text-body-md text-on-surface-variant">{t("intro")}</p>

        {/* Occasions open now */}
        <ul className="grid gap-sm sm:grid-cols-2">
          {occasions.map((o) => {
            const s = saved.get(o.windowId) ?? o;
            const on = o.windowId === selected;
            return (
              <li key={o.windowId}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => open(o.windowId)}
                  className={`flex w-full items-center gap-sm rounded-2xl p-md text-start shadow-sm transition-colors ${on ? "bg-primary-container text-on-primary-container ring-2 ring-primary" : "bg-surface-container-lowest text-on-surface hover:bg-surface-container"}`}
                >
                  {o.decor.assets.button ? (
                    // eslint-disable-next-line @next/next/no-img-element -- occasion icon (public bucket)
                    <img src={o.decor.assets.button.url} alt="" className="h-10 w-10 shrink-0" />
                  ) : (
                    <Icon name="celebration" className="text-icon-xl" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-lg font-bold">
                      {triText(o.name, locale)}
                    </span>
                    <span className="text-caption opacity-80">
                      {t("dates", { from: fmt(o.startsOn), to: fmt(o.endsOn) })}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-xs">
                    <span
                      className={`rounded-full px-sm py-xs text-caption font-semibold ${o.live ? "bg-success-container text-success" : "bg-tertiary-container text-on-tertiary-container"}`}
                    >
                      {o.live ? t("live") : t("from", { date: fmt(o.startsOn) })}
                    </span>
                    {s.enabled ? (
                      <span className="flex items-center gap-xs text-caption font-semibold">
                        <Icon name="check_circle" className="text-icon-sm" /> {t("onSite")}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Settings of the open occasion */}
        <section className="flex flex-col gap-md rounded-2xl bg-surface-container-lowest p-lg shadow-sm">
          <div className="flex items-start justify-between gap-md">
            <div>
              <h2 className="text-headline-md text-on-surface">{triText(current.name, locale)}</h2>
              <p className="text-body-sm text-on-surface-variant">
                {!form.enabled
                  ? t("off")
                  : current.live
                    ? t("showLive", { to: fmt(current.endsOn) })
                    : t("showSoon", { from: fmt(current.startsOn), to: fmt(current.endsOn) })}
              </p>
            </div>
            <label className="flex shrink-0 items-center gap-sm text-body-md font-semibold text-on-surface">
              {t("show")}
              <button
                type="button"
                role="switch"
                aria-checked={form.enabled}
                aria-label={t("show")}
                onClick={() => setForm({ ...form, enabled: !form.enabled })}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${form.enabled ? "bg-primary" : "bg-surface-container-highest"}`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-surface-container-lowest shadow-sm transition-transform ${form.enabled ? "translate-x-6 rtl:-translate-x-6" : "translate-x-1 rtl:-translate-x-1"}`}
                />
              </button>
            </label>
          </div>

          <fieldset className="flex flex-col gap-sm">
            <legend className="mb-sm text-body-md font-semibold text-on-surface">
              {t("partsTitle")}
            </legend>
            <div className="grid gap-xs sm:grid-cols-2">
              {OCCASION_PARTS.map((p) => (
                <label
                  key={p}
                  className="flex cursor-pointer items-center gap-sm rounded-xl border border-outline-variant px-sm py-sm text-body-sm text-on-surface has-checked:border-primary has-checked:bg-surface-container"
                >
                  <input
                    type="checkbox"
                    checked={form.parts.includes(p)}
                    onChange={() => togglePart(p)}
                    className="h-4 w-4 accent-primary"
                  />
                  <Icon name={PART_ICON[p]} className="text-icon-md text-primary" />
                  {t(`parts.${p}`)}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-sm">
            <legend className="mb-xs text-body-md font-semibold text-on-surface">
              {t("greeting")}
            </legend>
            <p className="text-caption text-on-surface-variant">{t("greetingHint")}</p>
            <div className="flex gap-xs">
              {LANGS.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={lang === l}
                  onClick={() => setLang(l)}
                  className={`rounded-full px-sm py-xs text-caption font-semibold ${lang === l ? "bg-primary text-on-primary" : "bg-surface-container text-on-surface-variant"}`}
                >
                  {languageLabel(l, locale)}
                </button>
              ))}
            </div>
            <input
              key={lang}
              value={form.greeting[lang] ?? ""}
              maxLength={60}
              dir={lang === "ar" ? "rtl" : "ltr"}
              placeholder={current.defaultGreeting[lang] ?? ""}
              aria-label={`${t("greeting")} · ${languageLabel(lang, locale)}`}
              onChange={(e) =>
                setForm({ ...form, greeting: { ...form.greeting, [lang]: e.target.value } })
              }
              className="rounded-xl border border-outline-variant bg-surface-container-lowest px-md py-sm text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </fieldset>

          <button
            type="button"
            onClick={save}
            disabled={pending || !dirty}
            className="inline-flex w-fit items-center gap-xs rounded-xl bg-primary px-lg py-sm text-body-md font-semibold text-on-primary hover:bg-primary-container hover:text-on-primary-container disabled:opacity-60"
          >
            <Icon name={pending ? "progress_activity" : "save"} className="text-icon-md" />
            {t("save")}
          </button>
        </section>
      </div>

      <aside className="flex flex-col gap-sm lg:sticky lg:top-20 lg:self-start">
        <p className="flex items-center gap-xs text-body-sm font-semibold text-on-surface-variant">
          <Icon name="visibility" className="text-icon-md" /> {t("preview")}
        </p>
        <OccasionProvider decor={decor} locale={lang} eager contained>
          <OccasionPreview
            labels={{
              home: t("previewHome"),
              menu: t("previewMenu"),
              phone: t("phone"),
              tablet: t("tablet"),
              desktop: t("desktop"),
              fullscreen: t("fullscreen"),
              close: t("closeFullscreen"),
            }}
            home={
              <WebsitePreview
                website={website}
                palette={palette}
                cafeName={cafeName}
                contact={contact}
                featured={featured}
                labels={previewLabels}
                locale={lang}
                framed={false}
              />
            }
            menu={
              <MenuPreview
                menu={menu}
                palette={palette}
                cafeName={cafeName}
                locale={lang}
                labels={{
                  search: t("search"),
                  comingSoonTitle: t("comingSoonTitle"),
                  comingSoonBody: t("comingSoonBody"),
                }}
              />
            }
          />
        </OccasionProvider>
        <p className="text-caption text-on-surface-variant">{t("previewNote")}</p>
      </aside>
    </div>
  );
}

type Form = { enabled: boolean; parts: OccasionPart[]; greeting: Tri };
function formOf(o: MyOccasion | null): Form | null {
  return o ? { enabled: o.enabled, parts: [...o.parts], greeting: { ...o.greeting } } : null;
}
