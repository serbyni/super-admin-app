import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { tenantDashboard } from "@/lib/auth/routes";
import { cafePalette } from "@/lib/cafes/theme";

export type SwitcherCafe = {
  slug: string;
  name: string;
  seed: string | null;
  role: string;
  paused: boolean;
};

/**
 * Staff working in several cafés: the list of their cafés (native <details>, no JavaScript).
 * Shown only with two or more cafés.
 */
export function CafeSwitcher({
  current,
  cafes,
  label,
}: {
  current: string;
  cafes: SwitcherCafe[];
  label: string;
}) {
  if (cafes.length < 2) return null;
  return (
    <details className="group rounded-lg border border-surface-container-high">
      <summary className="no-marker flex cursor-pointer items-center gap-xs px-sm py-xs text-body-sm font-semibold text-on-surface-variant hover:bg-surface-container-low">
        <Icon name="swap_horiz" className="text-icon-md" />
        <span className="flex-1">{label}</span>
        <Icon
          name="expand_more"
          className="text-icon-md transition-transform group-open:rotate-180"
        />
      </summary>
      <ul className="flex flex-col gap-xs p-xs">
        {cafes.map((c) => {
          const p = cafePalette(c.seed ?? "");
          const here = c.slug === current;
          return (
            <li key={c.slug}>
              <Link
                href={tenantDashboard(c.slug)}
                aria-current={here ? "page" : undefined}
                className={`flex items-center gap-sm rounded-md px-xs py-xs ${here ? "bg-surface-container" : "hover:bg-surface-container-low"}`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-caption font-bold"
                  style={{ backgroundColor: p.primary, color: p.onPrimary }}
                >
                  {c.name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-sm font-semibold text-on-surface">
                    {c.name}
                  </span>
                  <span className="block truncate text-caption text-on-surface-variant">
                    {c.role}
                  </span>
                </span>
                {c.paused ? (
                  <Icon name="pause_circle" className="text-icon-sm text-outline" />
                ) : null}
                {here ? <Icon name="check" className="text-icon-sm text-primary" /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
