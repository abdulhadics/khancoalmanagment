import type { ReactNode } from "react";
import { filterText } from "@/i18n/messages/filters-en";

// Keeps the everyday boxes in view. The rest open by themselves when in use.
export function MoreFilters({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  return (
    <details className="col-span-full text-sm" open={open || undefined}>
      <summary className="w-fit cursor-pointer font-medium text-primary">
        {filterText.more}
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {children}
      </div>
    </details>
  );
}
