"use client";

import { Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { rowActionClass } from "@/components/workspace/row-actions";
import { Button } from "@/components/ui/button";
import {
  deleting as t,
  type DeleteEntries,
  type DeleteResult,
} from "@/i18n/messages/delete-en";

export function ConfirmDelete({
  kind,
  name,
  action,
  compact = false,
}: {
  kind: "customer" | "supplier" | "mine" | "delivery" | "pickup";
  name: string;
  action: (withEntries?: boolean) => Promise<DeleteResult>;
  compact?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<DeleteResult["error"]>();
  const [entries, setEntries] = useState<DeleteEntries>();
  const [pending, start] = useTransition();
  const text = t[kind];
  const confirmAll = entries && "warning" in text ? text.warning : undefined;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={compact ? "ghost" : "outline"}
        className={compact ? rowActionClass("delete") : "text-negative"}
        aria-label={compact ? `${text.action} ${name}` : undefined}
        onClick={() => {
          setError(undefined);
          setEntries(undefined);
          dialog.current?.showModal();
        }}
      >
        <Trash2 size={compact ? 14 : 15} aria-hidden="true" />
        {compact ? t.short : text.action}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="fixed inset-0 m-auto w-[min(94vw,28rem)] rounded-[var(--radius)] border border-border bg-card p-5 text-start text-sm whitespace-normal text-foreground backdrop:bg-slate-950/50"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {text.action}
        </h2>
        <p className="mt-2 font-semibold [overflow-wrap:anywhere]">{name}</p>
        {confirmAll && entries ? (
          <div role="alert" className="mt-3 rounded-lg bg-negative/5 p-3">
            <p className="font-semibold text-negative">{t.entries(entries)}</p>
            <p className="mt-1">{confirmAll}</p>
          </div>
        ) : (
          <p className="mt-1 text-muted-foreground">{text.help}</p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-negative">
            {t.errors[error]}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            {t.cancel}
          </Button>
          <Button
            type="button"
            className="bg-negative hover:bg-negative/90"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await action(Boolean(confirmAll));
                if (
                  result?.error === "inUse" &&
                  result.entries &&
                  !confirmAll &&
                  "warning" in text
                ) {
                  setError(undefined);
                  setEntries(result.entries);
                } else if (result?.error) setError(result.error);
                else dialog.current?.close();
              })
            }
          >
            {pending ? t.pending : confirmAll ? t.confirmAll : t.confirm}
          </Button>
        </div>
      </dialog>
    </>
  );
}
