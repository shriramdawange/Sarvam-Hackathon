import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset, ALL_TIME_START, ALL_TIME_END } from "@/lib/data";
import { loanMetrics } from "@/lib/finance";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { LoansManager, type LoanRow } from "@/components/plans/loans-manager";
import { Wallet, HandCoins } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Loans & Lending" };

export default async function LoansPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const ds = await getFinanceDataset(user.id, ALL_TIME_START, ALL_TIME_END);
  const metrics = loanMetrics(ds);
  const rows: LoanRow[] = ds.loans.map((loan) => ({
    ...loan,
    repayments: ds.loanRepayments.filter((r) => r.loan_id === loan.id),
  }));

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Loans & lending"
        description="Money you owe and money owed to you — tracked separately from income and spending."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="You owe" value={metrics.totalBorrowed} icon={<Wallet />} tone="destructive" hint={`${metrics.activeLoans} active borrowing${metrics.activeLoans === 1 ? "" : "s"}`} />
        <StatCard label="Owed to you" value={metrics.totalLent} icon={<HandCoins />} tone="success" hint={`${metrics.activeLends} active lending${metrics.activeLends === 1 ? "" : "s"}`} />
        <StatCard label="Borrowed principal" value={metrics.totalBorrowedPrincipal} icon={<Wallet />} hint="Original amounts" />
        <StatCard label="Due within 30 days" value={metrics.dueSoon.length} icon={<HandCoins />} tone="warning" hint="Records with near due dates" />
      </div>
      <LoansManager loans={rows} />
    </div>
  );
}
