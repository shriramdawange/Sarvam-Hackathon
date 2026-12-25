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
  default: "bg-muted text-muted-foreground",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  destructive: "bg-destructive/10 text-destructive",
  info: "bg-info/10 text-info",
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
    <Card className="chirkut-card overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(32,34,31,.055)]">
      <CardContent className={cn("flex items-start justify-between gap-3", compact ? "p-4" : "p-4 sm:p-5")}>
        <div className="min-w-0 space-y-2">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.11em] text-muted-foreground">{label}</p>
          <p className={cn("tabular-nums font-semibold tracking-[-0.04em]", toneText[tone], compact ? "text-xl" : "text-[22px] sm:text-[25px]")}>
            {formatINR(value)}
          </p>
          {typeof delta === "number" ? (
            <p className={cn("flex items-center gap-1 text-[10px]", deltaTone)}>
              <DeltaIcon className="h-3 w-3" />
              <span className="tabular-nums">{Math.abs(delta).toFixed(1)}%</span>
              <span className="truncate text-muted-foreground">{deltaLabel}</span>
            </p>
          ) : hint ? (
            <p className="truncate text-[10px] text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        {icon ? (
          <span className={cn("flex shrink-0 items-center justify-center rounded-xl", toneIconBg[tone], compact ? "h-8 w-8 [&>svg]:h-4 [&>svg]:w-4" : "h-9 w-9 [&>svg]:h-[18px] [&>svg]:w-[18px]")}>
            {icon}
          </span>
        ) : null}
      </CardContent>
    </Card>
  );
}
