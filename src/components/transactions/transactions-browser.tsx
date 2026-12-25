"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { ImportDialog } from "@/components/import/import-dialog";
import { PageHeader } from "@/components/page-header";
import { formatDateInput } from "@/lib/utils";
import type { FinancialAccount, Transaction, TransactionCategory } from "@/types/db";

interface Filters {
  search: string;
  type: string;
  categoryId: string;
  accountId: string;
  paymentMethod: string;
  startDate: string;
  endDate: string;
}

interface TransactionsBrowserProps {
  transactions: Transaction[];
  categories: TransactionCategory[];
  accounts: FinancialAccount[];
  filters: Filters;
  totalCount: number;
  page: number;
  pageSize: number;
  fixedType?: "income" | "expense";
  title: string;
  description: string;
}

export function TransactionsBrowser({
  transactions,
  categories,
  accounts,
  filters,
  totalCount,
  page,
  pageSize,
  fixedType,
  title,
  description,
}: TransactionsBrowserProps) {
  const router = useRouter();
  const [txOpen, setTxOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [editTx, setEditTx] = React.useState<Transaction | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<Transaction | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  function update(patch: Partial<Filters>, resetPage = true) {
    const sp = new URLSearchParams();
    const merged = { ...filters, ...patch };
    Object.entries(merged).forEach(([k, v]) => {
      if (v && v !== "all") sp.set(k, v);
    });
    if (!resetPage) sp.set("page", String(page));
    router.push(`/transactions?${sp.toString()}`);
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader title={title} description={description}>
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload /> Import
        </Button>
        <Button
          onClick={() => {
            setEditTx(null);
            setTxOpen(true);
          }}
        >
          <Plus /> Add transaction
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search merchant or description"
                defaultValue={filters.search}
                onKeyDown={(e) => {
                  if (e.key === "Enter") update({ search: (e.target as HTMLInputElement).value });
                }}
                className="pl-9"
              />
            </div>
            <Select
              options={[
                { value: "all", label: "All types" },
                { value: "income", label: "Income" },
                { value: "expense", label: "Expense" },
                { value: "transfer", label: "Transfer" },
              ]}
              value={fixedType ?? filters.type}
              onChange={(e) => update({ type: e.target.value })}
            />
            <Select
              options={[
                { value: "all", label: "All categories" },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
              value={filters.categoryId}
              onChange={(e) => update({ categoryId: e.target.value })}
            />
            <Select
              options={[
                { value: "all", label: "All methods" },
                { value: "upi", label: "UPI" },
                { value: "cash", label: "Cash" },
                { value: "card", label: "Card" },
                { value: "netbanking", label: "Net banking" },
                { value: "wallet", label: "Wallet" },
                { value: "bank_transfer", label: "Bank transfer" },
                { value: "other", label: "Other" },
              ]}
              value={filters.paymentMethod}
              onChange={(e) => update({ paymentMethod: e.target.value })}
            />
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              type="date"
              value={filters.startDate}
              max={filters.endDate || formatDateInput(new Date())}
              onChange={(e) => update({ startDate: e.target.value })}
              aria-label="Start date"
            />
            <Input
              type="date"
              value={filters.endDate}
              min={filters.startDate}
              max={formatDateInput(new Date())}
              onChange={(e) => update({ endDate: e.target.value })}
              aria-label="End date"
            />
            <div className="flex gap-2 sm:col-span-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  update({ search: "", categoryId: "all", accountId: "all", paymentMethod: "all", startDate: "", endDate: "" })
                }
              >
                <X className="h-3.5 w-3.5" /> Clear filters
              </Button>
              <span className="ml-auto self-center text-xs text-muted-foreground">
                {totalCount} record{totalCount === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <TransactionTable
        transactions={transactions}
        categories={categories}
        accounts={accounts}
        showAccount
        onEdit={(t) => {
          setEditTx(t);
          setTxOpen(true);
        }}
        onDelete={setPendingDelete}
        emptyTitle="No matching transactions"
        emptyDescription="Try widening the filters or add a new transaction."
      />

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => router.push(`/transactions?${buildParams(filters, page - 1)}`)}
          >
            Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => router.push(`/transactions?${buildParams(filters, page + 1)}`)}
          >
            Next
          </Button>
        </div>
      ) : null}

      <TransactionForm
        open={txOpen}
        onOpenChange={setTxOpen}
        accounts={accounts}
        categories={categories}
        transaction={editTx}
      />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />

      {pendingDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setPendingDelete(null)} />
          <Card className="relative z-10 w-full max-w-sm p-5">
            <h3 className="font-semibold">Delete this transaction?</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">
              This permanently removes the record. Dashboards and AI answers will update.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPendingDelete(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                loading={deleting}
                onClick={async () => {
                  setDeleting(true);
                  const { deleteTransaction } = await import("@/lib/actions/transactions");
                  await deleteTransaction(pendingDelete.id);
                  setDeleting(false);
                  setPendingDelete(null);
                }}
              >
                Delete
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function buildParams(filters: Filters, page: number): string {
  const sp = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== "all") sp.set(k, v);
  });
  sp.set("page", String(page));
  return sp.toString();
}
