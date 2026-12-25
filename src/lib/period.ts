export type PeriodKind = "month" | "quarter" | "year" | "custom" | "all";

export interface Period {
  kind: PeriodKind;
  start: Date;
  end: Date;
  label: string;
  year: number;
  month: number;
}

export function resolvePeriod(params: {
  period?: string | null;
  start?: string | null;
  end?: string | null;
  month?: string | null;
  year?: string | null;
}): Period {
  const now = new Date();

  if (params.period === "all") {
    return {
      kind: "all",
      start: new Date(2000, 0, 1),
      end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59),
      label: "All time",
      year: now.getFullYear(),
      month: now.getMonth(),
    };
  }

  if (params.period === "year" || params.year) {
    const y = Number(params.year ?? now.getFullYear());
    return {
      kind: "year",
      start: new Date(y, 0, 1),
      end: new Date(y, 11, 31, 23, 59, 59),
      label: `FY ${y}`,
      year: y,
      month: now.getMonth(),
    };
  }

  if (params.period === "quarter") {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    return {
      kind: "quarter",
      start: new Date(now.getFullYear(), quarterStartMonth, 1),
      end: new Date(now.getFullYear(), quarterStartMonth + 3, 0, 23, 59, 59),
      label: "Last 3 months",
      year: now.getFullYear(),
      month: now.getMonth(),
    };
  }

  if (params.period === "custom" && params.start && params.end) {
    const s = new Date(params.start);
    const e = new Date(params.end);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
      return {
        kind: "custom",
        start: s,
        end: new Date(e.getFullYear(), e.getMonth(), e.getDate(), 23, 59, 59),
        label: `${s.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${e.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`,
        year: s.getFullYear(),
        month: s.getMonth(),
      };
    }
  }

  // Default: month, optionally a specific month=YYYY-MM
  let year = now.getFullYear();
  let month = now.getMonth();
  if (params.month && /^\d{4}-\d{2}$/.test(params.month)) {
    const [y, m] = params.month.split("-").map(Number);
    if (y >= 2000 && m >= 1 && m <= 12) {
      year = y;
      month = m - 1;
    }
  }

  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0, 23, 59, 59);
  return {
    kind: "month",
    start,
    end,
    label: start.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    year,
    month,
  };
}

export function periodParams(period: Period): URLSearchParams {
  const p = new URLSearchParams();
  p.set("period", period.kind);
  if (period.kind === "month") {
    p.set("month", `${period.year}-${String(period.month + 1).padStart(2, "0")}`);
  }
  if (period.kind === "year") p.set("year", String(period.year));
  if (period.kind === "custom") {
    p.set("start", period.start.toISOString().slice(0, 10));
    p.set("end", period.end.toISOString().slice(0, 10));
  }
  return p;
}
