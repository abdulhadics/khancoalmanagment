"use client";

import {
  createContext,
  useActionState,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { PreviewLink } from "@/components/workspace/preview-link";
import { salesDetailsMessages as t } from "@/i18n/messages/sales-details-en";
import type { SalesVoidState } from "./actions";

const Selection = createContext<{
  selected: ReadonlySet<string>;
  total: number;
  update: (value: string | null, checked: boolean) => void;
} | null>(null);

export function SelectSalesOrder({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  const selection = useContext(Selection);
  if (!selection) return null;
  return (
    <input
      type="checkbox"
      name="order"
      value={value}
      aria-label={label}
      checked={selection.selected.has(value)}
      onChange={(event) => selection.update(value, event.currentTarget.checked)}
    />
  );
}

export function SelectAllSalesOrders() {
  const selection = useContext(Selection);
  if (!selection) return null;
  const count = selection.selected.size;
  return (
    <input
      type="checkbox"
      aria-label={t.selectAll}
      checked={count === selection.total}
      ref={(input) => {
        if (input) input.indeterminate = count > 0 && count < selection.total;
      }}
      onChange={(event) => selection.update(null, event.currentTarget.checked)}
    />
  );
}

export function SalesBulkVoidForm({
  action,
  requestKey,
  children,
}: {
  action: (state: SalesVoidState, data: FormData) => Promise<SalesVoidState>;
  requestKey: string;
  children: ReactNode;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const { selected } = useContext(Selection)!;
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <form action={submit} aria-busy={pending}>
      <input type="hidden" name="key" value={requestKey} />

      {children}

      <div className="grid gap-3 border-t border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t.selected(selected.size)}
          </p>
          <Button
            variant="outline"
            type="button"
            disabled={!selected.size || pending}
            onClick={() => setConfirming(true)}
            aria-expanded={confirming}
            aria-controls="bulk-sales-confirmation"
          >
            {t.bulkVoid}
          </Button>
        </div>
        {confirming && selected.size > 0 && (
          <div
            id="bulk-sales-confirmation"
            className="grid gap-3 rounded-md border border-destructive/25 bg-destructive/5 p-3"
          >
            <p className="text-sm text-muted-foreground">{t.bulkPrompt}</p>
            <label className="grid gap-1.5 text-sm font-medium">
              {t.reason}
              <input
                name="reason"
                type="text"
                required
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.currentTarget.value)}
                className="h-10 rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                className="bg-negative hover:bg-negative/90"
                disabled={pending}
              >
                {pending ? t.saving : t.confirm}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                {t.cancel}
              </Button>
            </div>
          </div>
        )}
        {state.error && (
          <p className="text-sm text-destructive" role="alert">
            {t.voidErrors[state.error]}
          </p>
        )}
      </div>
    </form>
  );
}

export function SalesSelection({
  choices,
  children,
}: {
  choices: readonly string[];
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  function update(value: string | null, checked: boolean) {
    const next = new Set(value === null ? (checked ? choices : []) : selected);
    if (value !== null) {
      if (checked) next.add(value);
      else next.delete(value);
    }
    setSelected(next);
  }

  return (
    <Selection.Provider value={{ selected, total: choices.length, update }}>
      {children}
    </Selection.Provider>
  );
}

export function SalesExportLink({
  href,
  children,
  print,
  ...props
}: Omit<React.ComponentProps<"a">, "title"> & {
  href: string;
  /** Title of the on-screen preview. Leave out for a direct download. */
  print?: string;
}) {
  const selection = useContext(Selection);
  const ids = Array.from(
    selection?.selected ?? [],
    (value) => value.split(":")[0],
  );
  const target = ids.length
    ? href +
      (href.includes("?") ? "&" : "?") +
      "selected=" +
      encodeURIComponent(ids.join(","))
    : href;
  return print ? (
    <PreviewLink {...props} href={target} title={print}>
      {children}
    </PreviewLink>
  ) : (
    <a {...props} href={target}>
      {children}
    </a>
  );
}
