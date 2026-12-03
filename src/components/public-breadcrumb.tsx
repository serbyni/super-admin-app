import { Breadcrumb } from "@/components/ui/breadcrumb";
import { breadcrumbJsonLd, publicCrumbs } from "@/lib/navigation/breadcrumbs";

/** Site URL baked in at build time (same rule as the root layout's metadataBase). */
const SITE = URL.canParse(process.env.NEXT_PUBLIC_SITE_URL ?? "")
  ? (process.env.NEXT_PUBLIC_SITE_URL as string)
  : null;

/**
 * "Serbi › <page>" on public pages, plus its schema.org BreadcrumbList for search engines
 * (only when the site URL is known: the list needs absolute links).
 */
export function PublicBreadcrumb({ title, route }: { title: string; route: string }) {
  const items = publicCrumbs({ label: title });
  return (
    <>
      <Breadcrumb items={items} label="Breadcrumb" />
      {SITE ? (
        <script
          type="application/ld+json"
          // JSON from our own constants; "<" escaped so it can't close the script tag.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(breadcrumbJsonLd(items, SITE, route)).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
    </>
  );
}
