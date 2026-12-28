"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  createTransaction,
  updateTransaction,
  type ActionResult,
} from "@/lib/actions/transactions";
import { cn, formatDateInput } from "@/lib/utils";
import type { FinancialAccount, Transaction, TransactionCategory } from "@/types/db";

const schema = z.object({
  type: z.enum(["income", "expense", "transfer"]),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  category_id: z.string().optional(),
  account_id: z.string().optional(),
  transaction_date: z.string().min(1, "Date is required"),
  payment_method: z.string().optional(),
  merchant: z.string().optional(),
  description: z.string().optional(),
  notes: z.string().optional(),
  is_refund: z.boolean().default(false),
  excluded_from_spending: z.boolean().default(false),
  is_recurring: z.boolean().default(false),
});

// zod 4 separates input (raw form values, e.g. strings from <input>) from output (parsed values).
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

interface TransactionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: FinancialAccount[];
  categories: TransactionCategory[];
  transaction?: Transaction | null;
  onSaved?: () => void;
}

const paymentMethods = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "netbanking", label: "Net banking" },
  { value: "wallet", label: "Wallet" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

export function TransactionForm({
  open,
  onOpenChange,
  accounts,
  categories,
  transaction,
  onSaved,
}: TransactionFormProps) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = React.useState(false);
  const isEdit = Boolean(transaction);

  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const incomeCategories = categories.filter((c) => c.kind === "income");
  const transferCategories = categories.filter((c) => c.kind === "transfer");

  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: transaction?.type ?? "expense",
      amount: transaction ? Number(transaction.amount) : undefined,
      category_id: transaction?.category_id ?? "",
      account_id: transaction?.account_id ?? "",
      transaction_date: transaction?.transaction_date ?? formatDateInput(new Date()),
      payment_method: transaction?.payment_method ?? "",
      merchant: transaction?.merchant ?? "",
      description: transaction?.description ?? "",
      notes: transaction?.notes ?? "",
      is_refund: transaction?.is_refund ?? false,
      excluded_from_spending: transaction?.excluded_from_spending ?? false,
      is_recurring: transaction?.is_recurring ?? false,
    },
  });

  const type = form.watch("type");
  const categoryOptions =
    type === "income" ? incomeCategories : type === "transfer" ? transferCategories : expenseCategories;

  React.useEffect(() => {
    if (open) {
      form.reset({
        type: transaction?.type ?? "expense",
        amount: transaction ? Number(transaction.amount) : undefined,
        category_id: transaction?.category_id ?? "",
        account_id: transaction?.account_id ?? "",
        transaction_date: transaction?.transaction_date ?? formatDateInput(new Date()),
        payment_method: transaction?.payment_method ?? "",
        merchant: transaction?.merchant ?? "",
        description: transaction?.description ?? "",
        notes: transaction?.notes ?? "",
        is_refund: transaction?.is_refund ?? false,
        excluded_from_spending: transaction?.excluded_from_spending ?? false,
        is_recurring: transaction?.is_recurring ?? false,
      });
    }
  }, [open, transaction, form]);

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    const payload = {
      ...values,
      category_id: values.category_id || null,
      account_id: values.account_id || null,
      payment_method: values.payment_method || null,
      source: transaction?.source ?? ("manual" as const),
    };
    const result: ActionResult = isEdit
      ? await updateTransaction(transaction!.id, payload)
      : await createTransaction(payload);
    setSubmitting(false);

    if (!result.ok) {
      toast({ title: "Could not save", description: result.error, variant: "error" });
      return;
    }
    toast({
      title: isEdit ? "Transaction updated" : "Transaction added",
      description: `${values.type === "income" ? "Income" : values.type === "expense" ? "Expense" : "Transfer"} recorded.`,
      variant: "success",
    });
    onOpenChange(false);
    onSaved?.();
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit transaction" : "Add transaction"}
      description="Recorded transactions feed every dashboard, chart and AI answer."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={form.handleSubmit(onSubmit)} loading={submitting}>
            {isEdit ? "Save changes" : "Add transaction"}
          </Button>
        </>
      }
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/50 p-1">
          {(["expense", "income", "transfer"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => form.setValue("type", t)}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium capitalize transition-all",
                type === t
                  ? t === "income"
                    ? "bg-success text-success-foreground shadow-sm"
                    : t === "expense"
                      ? "bg-destructive text-destructive-foreground shadow-sm"
                      : "bg-info text-info-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="amount">Amount (₹)</Label>
            <Input
              id="amount"
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              {...form.register("amount")}
            />
            {form.formState.errors.amount ? (
              <p className="text-xs text-destructive">{form.formState.errors.amount.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="transaction_date">Date</Label>
            <Input id="transaction_date" type="date" {...form.register("transaction_date")} />
            {form.formState.errors.transaction_date ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.transaction_date.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select
              options={[
                { value: "", label: "Uncategorised" },
                ...categoryOptions.map((c) => ({ value: c.id, label: c.name })),
              ]}
              value={form.watch("category_id")}
              onChange={(e) => form.setValue("category_id", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Account</Label>
            <Select
              options={[
                { value: "", label: "Not linked" },
                ...accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.type}` })),
              ]}
              value={form.watch("account_id")}
              onChange={(e) => form.setValue("account_id", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Payment method</Label>
            <Select
              options={[{ value: "", label: "Select…" }, ...paymentMethods]}
              value={form.watch("payment_method")}
              onChange={(e) => form.setValue("payment_method", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="merchant">Merchant / person</Label>
            <Input id="merchant" placeholder="e.g. Swiggy, Landlord, Employer" {...form.register("merchant")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="description">Description</Label>
          <Input id="description" placeholder="What was this for?" {...form.register("description")} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notes">Notes (optional)</Label>
          <Textarea id="notes" rows={2} placeholder="Any extra detail…" {...form.register("notes")} />
        </div>

        <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-2 text-xs">
            <span>Refund / reversal</span>
            <Switch
              checked={form.watch("is_refund")}
              onCheckedChange={(v) => form.setValue("is_refund", v)}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs">
            <span>Exclude from spending</span>
            <Switch
              checked={form.watch("excluded_from_spending")}
              onCheckedChange={(v) => form.setValue("excluded_from_spending", v)}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs">
            <span>Recurring</span>
            <Switch
              checked={form.watch("is_recurring")}
              onCheckedChange={(v) => form.setValue("is_recurring", v)}
            />
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Transfers between your own accounts are never counted as income or spending. Debt
          repayments and savings transfers should be marked “Exclude from spending”.
        </p>
      </form>
    </Modal>
  );
}
