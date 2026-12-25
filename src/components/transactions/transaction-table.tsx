"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Pencil,
  Trash2,
  Receipt,
} from "lucide-react";
import { cn, formatINR } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import type { FinancialAccount, Transaction, TransactionCategory } from "@/types/db";

const typeMeta: Record<string, { label: string; icon: React.ReactNode; className: string }> = {
  income: {
    label: "Income",
    icon: <ArrowDownLeft className="h-4 w-4" />,
    className: "bg-success/15 text-success",
  },
  expense: {
    label: "Expense",
    icon: <ArrowUpRight className="h-4 w-4" />,
    className: "bg-destructive/15 text-destructive",
  },
  transfer: {
    label: "Transfer",
    icon: <ArrowRightLeft className="h-4 w-4" />,
    className: "bg-info/15 text-info",
  },
};

const paymentLabels: Record<string, string> = {
  upi: "UPI",
  cash: "Cash",
  card: "Card",
  netbanking: "Net banking",
  wallet: "Wallet",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
  other: "Other",
};

interface TransactionTableProps {
  transactions: Transaction[];
  categories: TransactionCategory[];
  accounts: FinancialAccount[];
  onEdit?: (t: Transaction) => void;
  onDelete?: (t: Transaction) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  showAccount?: boolean;
}

export function TransactionTable({
  transactions,
  categories,
  accounts,
  onEdit,
  onDelete,
  emptyTitle = "No transactions yet",
  emptyDescription = "Add your first income or expense to start building your financial picture.",
  showAccount = false,
}: TransactionTableProps) {
  const categoryName = new Map(categories.map((c) => [c.id, c]));
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));

  if (transactions.length === 0) {
    return <EmptyState icon={<Receipt className="h-6 w-6" />} title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Category</TableHead>
              {showAccount ? <TableHead>Account</TableHead> : null}
              <TableHead>Method</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((t) => {
              const meta = typeMeta[t.type] ?? typeMeta.expense;
              const cat = t.category_id ? categoryName.get(t.category_id) : undefined;
              return (
                <TableRow key={t.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {new Date(t.transaction_date).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    <div className="max-w-xs">
                      <p className="truncate font-medium">
                        {t.merchant || t.description || meta.label}
                      </p>
                      {t.description && t.merchant ? (
                        <p className="truncate text-xs text-muted-foreground">{t.description}</p>
                      ) : null}
                      {t.is_refund ? <Badge variant="info" className="mt-1">Refund</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{cat?.name ?? "Uncategorised"}</Badge>
                  </TableCell>
                  {showAccount ? (
                    <TableCell className="text-muted-foreground">
                      {t.account_id ? accountName.get(t.account_id) ?? "—" : "—"}
                    </TableCell>
                  ) : null}
                  <TableCell className="text-muted-foreground">
                    {t.payment_method ? paymentLabels[t.payment_method] ?? t.payment_method : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      className={cn(
                        "tabular-nums font-semibold",
                        t.type === "income"
                          ? "text-success"
                          : t.type === "expense"
                            ? "text-foreground"
                            : "text-info",
                      )}
                    >
                      {t.type === "income" ? "+" : t.type === "expense" ? "−" : ""}
                      {formatINR(t.amount)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Dropdown
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label="Actions">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      }
                    >
                      {onEdit ? (
                        <DropdownItem onSelect={() => onEdit(t)}>
                          <Pencil className="h-4 w-4" /> Edit
                        </DropdownItem>
                      ) : null}
                      {onDelete ? (
                        <DropdownItem destructive onSelect={() => onDelete(t)}>
                          <Trash2 className="h-4 w-4" /> Delete
                        </DropdownItem>
                      ) : null}
                    </Dropdown>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-2 md:hidden">
        {transactions.map((t) => {
          const meta = typeMeta[t.type] ?? typeMeta.expense;
          const cat = t.category_id ? categoryName.get(t.category_id) : undefined;
          return (
            <li
              key={t.id}
              className="flex items-start gap-3 rounded-xl border border-border bg-card p-3.5"
            >
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", meta.className)}>
                {meta.icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-sm font-medium">
                    {t.merchant || t.description || meta.label}
                  </p>
                  <span
                    className={cn(
                      "tabular-nums text-sm font-semibold",
                      t.type === "income" ? "text-success" : t.type === "transfer" ? "text-info" : "",
                    )}
                  >
                    {t.type === "income" ? "+" : t.type === "expense" ? "−" : ""}
                    {formatINR(t.amount)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(t.transaction_date).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                  })}{" "}
                  · {cat?.name ?? "Uncategorised"}
                  {t.payment_method ? ` · ${paymentLabels[t.payment_method] ?? t.payment_method}` : ""}
                </p>
                {(onEdit || onDelete) && (
                  <div className="mt-2 flex gap-2">
                    {onEdit ? (
                      <Button variant="outline" size="sm" onClick={() => onEdit(t)}>
                        Edit
                      </Button>
                    ) : null}
                    {onDelete ? (
                      <Button variant="outline" size="sm" onClick={() => onDelete(t)}>
                        Delete
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
