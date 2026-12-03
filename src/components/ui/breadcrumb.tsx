import Link from "next/link";
import { Fragment } from "react";
import type { BreadcrumbItem } from "@/lib/navigation/breadcrumbs";
import { Icon } from "./icon";

/**
 * Breadcrumb above a page title: links to the parent pages, the current page last
 * (aria-current). On phones, trails longer than 3 hide their middle steps behind "…".
 * Renders nothing for a single item (top-level pages).
 */
export function Breadcrumb({ items, label }: { items: BreadcrumbItem[]; label: string }) {
  if (items.length < 2) return null;
  const long = items.length > 3;
  return (
    <nav aria-label={label} className="mb-sm">
      <ol className="flex min-w-0 flex-wrap items-center gap-xs text-body-sm text-on-surface-variant">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          // Phones: first, "…", then the last two steps.
          const middle = long && i > 0 && i < items.length - 2;
          return (
            <Fragment key={`${i}-${it.label}`}>
              {long && i === 1 ? (
                <li aria-hidden="true" className="flex items-center gap-xs sm:hidden">
                  <span>…</span>
                  <Icon name="chevron_right" className="text-icon-sm" flipRtl />
                </li>
              ) : null}
              <li className={`flex min-w-0 items-center gap-xs ${middle ? "hidden sm:flex" : ""}`}>
                {last || !it.href ? (
                  <span
                    aria-current={last ? "page" : undefined}
                    className={`flex min-w-0 items-center gap-xs ${last ? "font-semibold text-on-surface" : ""}`}
                  >
                    {it.icon ? <Icon name={it.icon} className="text-icon-sm" /> : null}
                    <span className="max-w-60 truncate" dir="auto">
                      {it.label}
                    </span>
                  </span>
                ) : (
                  <Link
                    href={it.href}
                    className="flex min-w-0 items-center gap-xs rounded hover:text-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    {it.icon ? <Icon name={it.icon} className="text-icon-sm" /> : null}
                    <span className="max-w-60 truncate" dir="auto">
                      {it.label}
                    </span>
                  </Link>
                )}
                {!last ? (
                  <Icon name="chevron_right" className="text-icon-sm text-outline" flipRtl />
                ) : null}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
