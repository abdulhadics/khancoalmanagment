import { filterText } from "@/i18n/messages/filters-en";

export function FilterHint({ className = "" }: { className?: string }) {
  return (
    <p className={`basis-full text-xs text-muted-foreground ${className}`}>
      {filterText.help}
    </p>
  );
}
