import * as React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

interface ChartCardProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export function ChartCard({ title, description, children, action, className, contentClassName }: ChartCardProps) {
  return (
    <Card className={cn("chirkut-card flex min-w-0 flex-col overflow-hidden transition-shadow duration-200 hover:shadow-[0_8px_24px_rgba(32,34,31,.045)]", className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 px-4 pb-2 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-[12px] font-semibold tracking-[-0.02em]">{title}</CardTitle>
          {description ? <CardDescription className="text-[9px] leading-relaxed sm:text-[10px]">{description}</CardDescription> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </CardHeader>
      <CardContent className={cn("min-w-0 flex-1 px-3 pb-4 pt-1 sm:px-4 sm:pb-5", contentClassName)}>{children}</CardContent>
    </Card>
  );
}
