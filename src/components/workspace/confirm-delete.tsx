"use client";

import { Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleting as t, type DeleteResult } from "@/i18n/messages/delete-en";

export function ConfirmDelete({
  kind,
  name,
  action,
}: {
  kind: "customer" | "supplier" | "mine" | "delivery" | "pickup";
  name: string;
  action: () => Promise<DeleteResult>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<DeleteResult["error"]>();
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="text-negative"
        onClick={() => {
          setError(undefined);
          dialog.current?.showModal();
        }}
      >
        <Trash2 size={15} aria-hidden="true" />
        {t[kind].action}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="fixed inset-0 m-auto w-[min(94vw,28rem)] rounded-[var(--radius)] border border-border bg-card p-5 text-start text-sm whitespace-normal text-foreground backdrop:bg-slate-950/50"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {t[kind].action}
        </h2>
        <p className="mt-2 font-semibold [overflow-wrap:anywhere]">{name}</p>
        <p className="mt-1 text-muted-foreground">{t[kind].help}</p>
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
                const result = await action();
                if (result?.error) setError(result.error);
                else dialog.current?.close();
              })
            }
          >
            {pending ? t.pending : t.confirm}
          </Button>
        </div>
      </dialog>
    </>
  );
}
