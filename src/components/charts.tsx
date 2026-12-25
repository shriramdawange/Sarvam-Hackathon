"use client";

import * as React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  LineChart,
  Line,
  RadialBarChart,
  RadialBar,
} from "recharts";
import { formatINR, formatNumber } from "@/lib/utils";

const tooltipStyle = {
  borderRadius: "10px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--popover))",
  color: "hsl(var(--popover-foreground))",
  fontSize: "12px",
  boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
} as const;

function AxisTick(props: { x?: number; y?: number; payload?: { value: string } }) {
  return (
    <text
      x={props.x}
      y={props.y}
      textAnchor="middle"
      fontSize={11}
      fill="hsl(var(--muted-foreground))"
    >
      {props.payload?.value}
    </text>
  );
}

export interface MonthlyPoint {
  month: string;
  income: number;
  expenses: number;
  savings?: number;
}

export function IncomeExpenseBarChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={3}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} interval="preserveStartEnd">
          <AxisTick />
        </XAxis>
        <YAxis tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: "hsl(var(--muted))" }}
          formatter={(value: number, name: string) => [formatINR(value), name === "income" ? "Income" : "Expenses"]}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="income" name="Income" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="expenses" name="Expenses" fill="hsl(var(--chart-5))" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface CategorySlice {
  name: string;
  value: number;
  color: string;
}

export function CategoryDonut({ data }: { data: CategorySlice[] }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  if (total === 0) {
    return <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">No expense data yet</div>;
  }
  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={62}
          outerRadius={96}
          paddingAngle={2}
          stroke="none"
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: number, name: string) => [
            `${formatINR(value)} · ${((value / total) * 100).toFixed(1)}%`,
            name,
          ]}
        />
        <Legend
          layout="vertical"
          align="right"
          verticalAlign="middle"
          wrapperStyle={{ fontSize: 12, lineHeight: "20px" }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function CashFlowAreaChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.35} />
            <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--chart-5))" stopOpacity={0.3} />
            <stop offset="100%" stopColor="hsl(var(--chart-5))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false}>
          <AxisTick />
        </XAxis>
        <YAxis tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: number, name: string) => [
            formatINR(value),
            name === "income" ? "Income" : name === "expenses" ? "Expenses" : "Savings",
          ]}
        />
        <Area type="monotone" dataKey="income" stroke="hsl(var(--chart-1))" strokeWidth={2} fill="url(#incomeGrad)" />
        <Area type="monotone" dataKey="expenses" stroke="hsl(var(--chart-5))" strokeWidth={2} fill="url(#expenseGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SavingsTrendChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false}>
          <AxisTick />
        </XAxis>
        <YAxis tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} />
        <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => [formatINR(value), "Savings"]} />
        <Line
          type="monotone"
          dataKey="savings"
          stroke="hsl(var(--chart-2))"
          strokeWidth={2.5}
          dot={{ r: 3, fill: "hsl(var(--chart-2))" }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export interface ObligationPoint {
  name: string;
  amount: number;
  type: string;
}

export function ObligationsChart({ data }: { data: ObligationPoint[] }) {
  const max = Math.max(...data.map((d) => d.amount), 1);
  return (
    <div className="space-y-3">
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No active obligations</p>
      ) : (
        data.map((d) => (
          <div key={`${d.name}-${d.type}`} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="truncate font-medium">{d.name}</span>
              <span className="tabular-nums text-muted-foreground">{formatINR(d.amount)}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.max((d.amount / max) * 100, 4)}%` }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function GoalRadial({ name, progress }: { name: string; progress: number }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <RadialBarChart
        cx="50%"
        cy="50%"
        innerRadius="70%"
        outerRadius="100%"
        data={[{ name, value: Math.max(0, Math.min(100, progress)) }]}
        startAngle={90}
        endAngle={-270}
      >
        <RadialBar dataKey="value" cornerRadius={12} background={{ fill: "hsl(var(--muted))" }}>
          <Cell fill="hsl(var(--chart-1))" />
        </RadialBar>
      </RadialBarChart>
    </ResponsiveContainer>
  );
}
