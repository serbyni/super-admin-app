import { ADDON_LABEL, AddonAdminButtons } from "@/app/(admin)/admin/addons/controls";
import { Icon } from "@/components/ui/icon";
import { formatDateTime } from "@/config/locale";
import type { CafeAddon } from "@/lib/marketing/addons";

/** Admin café page: the café's marketing add-ons, with activate / decline / end. */
export function CafeAddonsCard({
  slug,
  cafeName,
  addons,
}: {
  slug: string;
  cafeName: string;
  addons: CafeAddon[];
}) {
  return (
    <section className="rounded-xl bg-surface-container-lowest p-lg shadow-sm">
      <h2 className="mb-sm flex items-center gap-sm text-headline-md text-on-surface">
        <Icon name="campaign" className="text-icon-xl text-primary" /> Marketing add-ons
      </h2>
      <ul className="flex flex-col divide-y divide-surface-container-high">
        {addons.map((a) => (
          <li
            key={a.key}
            className="flex flex-col gap-sm py-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold text-on-surface">{ADDON_LABEL[a.key]}</p>
              <p className="text-body-sm text-on-surface-variant">
                {a.status === "active"
                  ? a.endsAt
                    ? `Active until ${formatDateTime(a.endsAt)}`
                    : "Active, no end date"
                  : a.status === "requested"
                    ? `Requested ${formatDateTime(a.requestedAt)}${a.note ? ` — “${a.note}”` : ""}`
                    : a.last
                      ? `${a.last.status === "declined" ? "Declined" : "Ended"} ${formatDateTime(a.last.at)}`
                      : "Not active"}
              </p>
            </div>
            <AddonAdminButtons
              slug={slug}
              cafeName={cafeName}
              addon={a.key}
              status={a.status}
              endsAt={a.endsAt}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
