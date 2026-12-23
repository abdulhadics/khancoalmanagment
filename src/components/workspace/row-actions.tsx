import {
  Copy,
  Eye,
  HandCoins,
  Pencil,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PreviewLink } from "@/components/workspace/preview-link";
import { rowActions as t } from "@/i18n/messages/row-actions-en";

const icons = {
  view: Eye,
  edit: Pencil,
  copy: Copy,
  pay: Wallet,
  receive: HandCoins,
  order: Truck,
  delete: Trash2,
} as const;

export type RowActionKind = keyof typeof icons;

export function rowActionClass(kind: RowActionKind) {
  return `inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-semibold whitespace-nowrap ${
    kind === "delete"
      ? "border-negative/30 text-negative hover:bg-negative/5"
      : kind === "view"
        ? "border-primary/40 bg-primary/5 text-primary hover:bg-primary/10"
        : "border-border text-foreground hover:bg-muted"
  }`;
}

// Every list offers the same buttons with the same words and icons.
export function RowActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-[10rem] flex-wrap items-center gap-1.5 text-start">
      {children}
    </div>
  );
}

function Content({ kind }: { kind: RowActionKind }) {
  const Icon = icons[kind];
  return (
    <>
      <Icon size={14} aria-hidden="true" />
      {t[kind]}
    </>
  );
}

export function RowLink({ kind, href }: { kind: RowActionKind; href: string }) {
  return (
    <Link className={rowActionClass(kind)} href={href} prefetch={false}>
      <Content kind={kind} />
    </Link>
  );
}

export function RowPreview({ href, title }: { href: string; title: string }) {
  return (
    <PreviewLink className={rowActionClass("view")} href={href} title={title}>
      <Content kind="view" />
    </PreviewLink>
  );
}
