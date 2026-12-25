import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn, formatINR } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

type Tone = "default" | "success" | "warning" | "destructive" | "info";

interface StatCardProps {
  label: string;
  value: number;
  icon?: React.ReactNode;
  tone?: Tone;
  /** Signed percentage change vs the previous period. Omit to hide the delta. */
  delta?: number;
  deltaLabel?: string;
  hint?: string;
  compact?: boolean;
}

const toneText: Record<Tone, string> = {
  default: "text-foreground",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
  info: "text-info",
};

const toneIconBg: Record<Tone, string> = {
  default: "bg-primary/10 text-primary",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
  info: "bg-info/15 text-info",
};

export function StatCard({
  label,
  value,
  icon,
  tone = "default",
  delta,
  deltaLabel = "vs last period",
  hint,
  compact,
}: StatCardProps) {
  const DeltaIcon = delta === undefined || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const deltaTone =
    delta === undefined
      ? "text-muted-foreground"
      : delta > 0
        ? "text-success"
        : delta < 0
          ? "text-destructive"
          : "text-muted-foreground";

  return (
    <Card className="overflow-hidden">
      <CardContent className={cn("flex items-start justify-between gap-3", compact ? "p-4" : "p-5")}>
        <div className="min-w-0 space-y-1.5">
          <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className={cn("tabular-nums font-semibold tracking-tight", toneText[tone], compact ? "text-xl" : "text-2xl")}>
            {formatINR(value)}
          </p>
          {typeof delta === "number" ? (
            <p className={cn("flex items-center gap-1 text-xs", deltaTone)}>
              <DeltaIcon className="h-3.5 w-3.5" />
              <span className="tabular-nums">{Math.abs(delta).toFixed(1)}%</span>
              <span className="text-muted-foreground">{deltaLabel}</span>
            </p>
          ) : hint ? (
            <p className="text-xs text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        {icon ? (
          <span className={cn("flex shrink-0 items-center justify-center rounded-xl", toneIconBg[tone], compact ? "h-9 w-9 [&>svg]:h-4 [&>svg]:w-4" : "h-11 w-11 [&>svg]:h-5 [&>svg]:w-5")}>
            {icon}
          </span>
        ) : null}
      </CardContent>
    </Card>
  );
}
