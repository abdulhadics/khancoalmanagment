import Link from "next/link";
import { Button } from "@/components/ui/button";

export function ListPager({
  path,
  page,
  pages,
  filters = {},
  anchor = "",
  field = "page",
  label = "Pagination",
}: {
  path: string;
  page: number;
  pages: number;
  filters?: Record<string, string | undefined>;
  anchor?: string;
  field?: string;
  label?: string;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value && key !== field) params.set(key, value);
  function href(target: number) {
    const query = new URLSearchParams(params);
    query.set(field, String(target));
    return path + "?" + query + anchor;
  }
  function pageLink(label: string, target: number) {
    if (target < 1 || target > pages) {
      return (
        <Button disabled size="sm" variant="outline">
          {label}
        </Button>
      );
    }
    return (
      <Button asChild size="sm" variant="outline">
        <Link href={href(target)}>{label}</Link>
      </Button>
    );
  }
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-center gap-3 border-t border-border p-3 text-sm"
    >
      {pageLink("Previous", page - 1)}
      <span>
        Page {page} of {pages}
      </span>
      {pageLink("Next", page + 1)}
      <form action={path + anchor} className="flex items-center gap-2">
        {Array.from(params, ([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <label>
          Go to page{" "}
          <input
            aria-label="Go to page"
            name={field}
            type="number"
            min={1}
            max={pages}
            required
            className="w-16 rounded border border-input bg-background px-2 py-1"
          />
        </label>
        <Button size="sm" variant="outline" type="submit">
          Go
        </Button>
      </form>
    </nav>
  );
}
