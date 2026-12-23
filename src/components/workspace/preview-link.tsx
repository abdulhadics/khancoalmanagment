"use client";

import { Download, ExternalLink, Printer, X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { preview as t } from "@/i18n/messages/preview-en";

function PreviewDialog({
  href,
  title,
  onClose,
}: {
  href: string;
  title: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const source = `${href}${href.includes("?") ? "&" : "?"}view=1`;

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  function print() {
    try {
      frame.current!.contentWindow!.focus();
      frame.current!.contentWindow!.print();
    } catch {
      window.open(source, "_blank", "noopener");
    }
  }

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby="document-preview-title"
      onClose={onClose}
      className="fixed inset-0 m-auto h-[94dvh] w-[min(96vw,68rem)] flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card p-0 text-foreground backdrop:bg-slate-950/50 open:flex"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3 sm:px-4">
        <h2 id="document-preview-title" className="text-lg font-semibold">
          {title}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={!loaded} onClick={print}>
            <Printer size={16} aria-hidden="true" />
            {t.print}
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={href}>
              <Download size={16} aria-hidden="true" />
              {t.download}
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={source} target="_blank" rel="noopener">
              <ExternalLink size={16} aria-hidden="true" />
              {t.newTab}
            </a>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => dialog.current?.close()}
          >
            <X size={16} aria-hidden="true" />
            {t.close}
          </Button>
        </div>
      </div>
      <p
        role="status"
        className={`px-4 py-2 text-sm text-muted-foreground ${loaded ? "sm:hidden" : ""}`}
      >
        {loaded ? t.phoneHelp : t.loading}
      </p>
      <iframe
        ref={frame}
        // Fit the page width and hide the viewer's side panel.
        src={`${source}#navpanes=0&view=FitH`}
        title={title}
        onLoad={() => setLoaded(true)}
        className="min-h-0 w-full flex-1 bg-muted"
      />
    </dialog>,
    document.body,
  );
}

// Works as an ordinary download link without JavaScript or with a modified click.
export function PreviewLink({
  href,
  title,
  onClick,
  ...props
}: Omit<ComponentProps<"a">, "href" | "title"> & {
  href: string;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <a
        {...props}
        href={href}
        aria-haspopup="dialog"
        onClick={(event) => {
          onClick?.(event);
          if (
            event.defaultPrevented ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          setOpen(true);
        }}
      />
      {open && (
        <PreviewDialog
          href={href}
          title={title}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
