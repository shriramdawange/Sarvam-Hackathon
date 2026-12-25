"use client";

import * as React from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, AreaChart, Area, LineChart, Line, RadialBarChart, RadialBar,
} from "recharts";
import { formatINR, formatNumber } from "@/lib/utils";

const tooltipStyle = {
  borderRadius: "12px",
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--popover))",
  color: "hsl(var(--popover-foreground))",
  fontSize: "11px",
  boxShadow: "0 10px 30px rgba(0,0,0,.08)",
} as const;

function AxisTick(props: { x?: number; y?: number; payload?: { value: string } }) {
  return <text x={props.x} y={props.y} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))">{props.payload?.value}</text>;
}

export interface MonthlyPoint {
  month: string;
  income: number;
  expenses: number;
  savings?: number;
}

const gridColor = "hsl(var(--border) / .72)";
const incomeColor = "hsl(var(--chart-1))";
const expenseColor = "hsl(var(--chart-2))";

export function IncomeExpenseBarChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="2 5" stroke={gridColor} vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} interval="preserveStartEnd"><AxisTick /></XAxis>
        <YAxis tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} tick={{ fontSize: 10 }} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(var(--muted) / .55)" }} formatter={(value: number, name: string) => [formatINR(value), name === "income" ? "Income" : "Expenses"]} />
        <Legend wrapperStyle={{ fontSize: 10, paddingTop: 8 }} />
        <Bar dataKey="income" name="Income" fill={incomeColor} radius={[5, 5, 0, 0]} maxBarSize={24} />
        <Bar dataKey="expenses" name="Expenses" fill={expenseColor} radius={[5, 5, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface CategorySlice {
  name: string;
  value: number;
  color: string;
}

const CATEGORY_PALETTE = [
  "hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))",
  "hsl(var(--chart-4))", "hsl(var(--chart-5))", "#C6A27C", "#8D9890",
];

export function CategoryDonut({ data }: { data: CategorySlice[] }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  if (total === 0) return <div className="flex h-[260px] items-center justify-center text-xs text-muted-foreground">No expense data yet</div>;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" cx="42%" cy="50%" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none">
          {data.map((entry, index) => <Cell key={entry.name} fill={entry.color || CATEGORY_PALETTE[index % CATEGORY_PALETTE.length]} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} formatter={(value: number, name: string) => [`${formatINR(value)} · ${((value / total) * 100).toFixed(1)}%`, name]} />
        <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 10, lineHeight: "18px" }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function CashFlowAreaChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <defs>
          <linearGradient id="chirkutIncomeGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={incomeColor} stopOpacity={0.24} /><stop offset="100%" stopColor={incomeColor} stopOpacity={0} /></linearGradient>
          <linearGradient id="chirkutExpenseGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={expenseColor} stopOpacity={0.15} /><stop offset="100%" stopColor={expenseColor} stopOpacity={0} /></linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="2 5" stroke={gridColor} vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false}><AxisTick /></XAxis>
        <YAxis tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} />
        <Tooltip contentStyle={tooltipStyle} formatter={(value: number, name: string) => [formatINR(value), name === "income" ? "Income" : "Expenses"]} />
        <Legend wrapperStyle={{ fontSize: 10 }} />
        <Area type="monotone" dataKey="income" name="Income" stroke={incomeColor} fill="url(#chirkutIncomeGradient)" strokeWidth={2.3} />
        <Area type="monotone" dataKey="expenses" name="Expenses" stroke={expenseColor} fill="url(#chirkutExpenseGradient)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SavingsLineChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid strokeDasharray="2 5" stroke={gridColor} vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false}><AxisTick /></XAxis>
        <YAxis tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} />
        <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
        <Line type="monotone" dataKey="savings" name="Savings" stroke={incomeColor} strokeWidth={2.5} dot={{ r: 3, fill: incomeColor }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Backwards-compatible name used by the analytics page. */
export function SavingsTrendChart({ data }: { data: MonthlyPoint[] }) {
  return <SavingsLineChart data={data} />;
}

export function GoalRadial({ name, progress }: { name: string; progress: number }) {
  const value = Math.max(0, Math.min(100, progress));
  return (
    <div className="relative h-14 w-14 shrink-0" title={`${name}: ${value.toFixed(0)}% complete`}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart innerRadius="72%" outerRadius="100%" data={[{ name, value }]} startAngle={90} endAngle={-270}>
          <RadialBar dataKey="value" cornerRadius={8} fill="hsl(var(--chart-1))" background={{ fill: "hsl(var(--muted))" }} />
        </RadialBarChart>
      </ResponsiveContainer>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold tabular-nums">{Math.round(value)}%</span>
    </div>
  );
}

export function ObligationsChart({ data }: { data: { name: string; amount: number; type: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(140, data.length * 42)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="2 5" stroke={gridColor} horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={(v: number) => formatNumber(v, 0)} />
        <YAxis type="category" dataKey="name" width={104} tickLine={false} axisLine={false} tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} />
        <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
        <Bar dataKey="amount" name="Due" fill={incomeColor} radius={[0, 5, 5, 0]} maxBarSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
