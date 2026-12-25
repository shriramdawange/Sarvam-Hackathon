import Link from "next/link";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "month", label: "Month" },
  { value: "quarter", label: "3 months" },
  { value: "year", label: "Year" },
  { value: "all", label: "All time" },
] as const;

/** Server-friendly period selector: each option is a link carrying ?period=. */
export function PeriodSwitcher({ basePath, active }: { basePath: string; active: string }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/60 p-1" role="tablist">
      {OPTIONS.map((o) => (
        <Link
          key={o.value}
          href={`${basePath}?period=${o.value}`}
          role="tab"
          aria-selected={active === o.value}
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            active === o.value
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}
