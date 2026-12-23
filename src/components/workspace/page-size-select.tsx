"use client";

import { pageSizes } from "@/domain/page-size";
import { filterText as t } from "@/i18n/messages/filters-en";

export function PageSizeSelect({ value }: { value: number }) {
  return (
    <label className="flex min-h-10 items-center gap-2 text-sm">
      {t.show}
      <select
        name="pageSize"
        defaultValue={value}
        className="min-h-10 rounded-lg border border-border bg-card px-2 text-sm"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {pageSizes.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
      {t.entries}
    </label>
  );
}
