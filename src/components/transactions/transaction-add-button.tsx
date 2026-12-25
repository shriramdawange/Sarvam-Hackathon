"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TransactionForm } from "@/components/transactions/transaction-form";
import type { FinancialAccount, TransactionCategory } from "@/types/db";

/** Button that opens the shared transaction form. Used on pages that need a quick add. */
export function TransactionAddButton({
  accounts,
  categories,
  label = "Add transaction",
}: {
  accounts: FinancialAccount[];
  categories: TransactionCategory[];
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> {label}
      </Button>
      {open ? (
        <TransactionForm open={open} onOpenChange={setOpen} accounts={accounts} categories={categories} transaction={null} />
      ) : null}
    </>
  );
}
