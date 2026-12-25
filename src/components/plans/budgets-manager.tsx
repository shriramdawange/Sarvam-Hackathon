"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Wallet, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FormError } from "@/components/forms/field";
import { useToast } from "@/components/ui/toast";
import { createBudget, deleteBudget } from "@/lib/actions/plans";
import { formatINR, monthLabel, monthKey } from "@/lib/utils";
import type { TransactionCategory } from "@/types/db";

export interface BudgetRow {
  id: string;
  categoryId: string | null;
  categoryName: string;
  limit: number;
  spent: number;
  utilization: number;
  over: boolean;
  period: "monthly" | "yearly";
  year: number;
  month: number | null;
}

interface BudgetsManagerProps {
  budgets: BudgetRow[];
  categories: TransactionCategory[];
  year: number;
  month: number;
  periodLabel: string;
}

export function BudgetsManager({ budgets, categories, year, month, periodLabel }: BudgetsManagerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [pendingDelete, setPendingDelete] = React.useState<BudgetRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const totalLimit = budgets.reduce((a, b) => a + b.limit, 0);
  const totalSpent = budgets.reduce((a, b) => a + b.spent, 0);
  const overCount = budgets.filter((b) => b.over).length;

  async function remove() {
    if (!pendingDelete) return;
    setBusy(true);
    const res = await deleteBudget(pendingDelete.id);
    setBusy(false);
    setPendingDelete(null);
    if (res.ok) {
      toast({ title: "Budget removed", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not remove", description: res.error, variant: "error" });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total limits · {periodLabel}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(totalLimit)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Spent against budgets</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(totalSpent)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totalLimit > 0 ? `${((totalSpent / totalLimit) * 100).toFixed(0)}% of total limits` : "Set a limit to start tracking"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Categories over budget</p>
            <p className={overCount > 0 ? "mt-1 text-2xl font-semibold text-destructive" : "mt-1 text-2xl font-semibold"}>
              {overCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Monthly limits are compared against consumption expenses only. Debt repayments and transfers are excluded.</p>
        <Button onClick={() => setOpen(true)} className="shrink-0">
          <Plus /> New budget
        </Button>
      </div>

      {budgets.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No budgets for this period"
          description="Set a monthly limit for a category like Food & Dining to see when you are close to it."
          action={
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus /> Create budget
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {budgets.map((b) => {
            const pct = Math.min(100, b.utilization);
            const tone = b.over ? "bg-destructive" : b.utilization >= 80 ? "bg-warning" : "bg-success";
            return (
              <li key={b.id}>
                <Card className="h-full">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{b.categoryName}</p>
                        <p className="text-xs text-muted-foreground">
                          {b.period === "yearly" ? `Yearly ${b.year}` : monthLabel(monthKey(b.year, b.month ?? 1))}
                        </p>
                      </div>
                      {b.over ? (
                        <span className="flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive">
                          <AlertTriangle className="h-3 w-3" /> Over
                        </span>
                      ) : null}
                    </div>
                    <div>
                      <div className="flex items-baseline justify-between tabular-nums">
                        <span className="text-xl font-semibold">{formatINR(b.spent)}</span>
                        <span className="text-xs text-muted-foreground">of {formatINR(b.limit)}</span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {b.over
                          ? `${formatINR(b.spent - b.limit)} over limit`
                          : `${formatINR(Math.max(0, b.limit - b.spent))} remaining`}
                        {" · "}
                        {b.utilization.toFixed(0)}% used
                      </p>
                    </div>
                    <div className="mt-auto flex justify-end">
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setPendingDelete(b)}>
                        <Trash2 /> Remove
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {open ? (
        <BudgetForm
          categories={categories.filter((c) => c.kind === "expense")}
          defaultYear={year}
          defaultMonth={month}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            toast({ title: "Budget saved", variant: "success" });
            router.refresh();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Remove this budget?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>Cancel</Button>
            <Button variant="destructive" loading={busy} onClick={remove}>Remove</Button>
          </>
        }
      >
        <span />
      </Modal>
    </div>
  );
}

function BudgetForm({
  categories,
  defaultYear,
  defaultMonth,
  onClose,
  onSaved,
}: {
  categories: TransactionCategory[];
  defaultYear: number;
  defaultMonth: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [categoryId, setCategoryId] = React.useState(categories[0]?.id ?? "");
  const [period, setPeriod] = React.useState<"monthly" | "yearly">("monthly");
  const [year, setYear] = React.useState(String(defaultYear));
  const [month, setMonth] = React.useState(String(defaultMonth));
  const [limit, setLimit] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await createBudget({
      category_id: categoryId || null,
      period,
      year: Number(year),
      month: period === "monthly" ? Number(month) : null,
      limit_amount: Number(limit),
    });
    setSaving(false);
    if (res.ok) onSaved();
    else setError(res.error);
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="New budget"
      description="Creating a budget for an existing period replaces its limit."
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="budget-form" loading={saving}>Save budget</Button>
        </>
      }
    >
      <form id="budget-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Category" htmlFor="bcat" className="sm:col-span-2">
          <Select
            id="bcat"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={[{ value: "", label: "All expenses (overall)" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </Field>
        <Field label="Period" htmlFor="bper">
          <Select
            id="bper"
            value={period}
            onChange={(e) => setPeriod(e.target.value as "monthly" | "yearly")}
            options={[
              { value: "monthly", label: "Monthly" },
              { value: "yearly", label: "Yearly" },
            ]}
          />
        </Field>
        <Field label="Year" htmlFor="byear">
          <Input id="byear" type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(e.target.value)} required />
        </Field>
        {period === "monthly" ? (
          <Field label="Month" htmlFor="bmonth">
            <Select
              id="bmonth"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: new Date(2000, i, 1).toLocaleDateString("en-IN", { month: "long" }),
              }))}
            />
          </Field>
        ) : null}
        <Field label="Limit (₹)" htmlFor="blimit" required className={period === "monthly" ? "" : "sm:col-span-2"}>
          <Input id="blimit" type="number" min="1" step="1" value={limit} onChange={(e) => setLimit(e.target.value)} required />
        </Field>
      </form>
    </Modal>
  );
}
