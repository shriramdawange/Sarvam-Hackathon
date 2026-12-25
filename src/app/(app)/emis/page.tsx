import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset, ALL_TIME_START, ALL_TIME_END } from "@/lib/data";
import { emiMetrics } from "@/lib/finance";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { ObligationsChart } from "@/components/charts";
import { ObligationsManager } from "@/components/plans/obligations-manager";
import { EmptyState } from "@/components/ui/empty-state";
import { CalendarClock } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "EMIs & Bills" };

export default async function EmisPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const ds = await getFinanceDataset(user.id, ALL_TIME_START, ALL_TIME_END);
  const metrics = emiMetrics(ds);

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="EMIs & bills"
        description="Recurring commitments normalised to a monthly view, with upcoming and overdue dues."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Monthly EMIs" value={metrics.monthlyEmiCommitment} icon={<CalendarClock />} hint={`${metrics.activeEmiCount} active`} />
        <StatCard label="Monthly bills" value={metrics.monthlyBillCommitment} icon={<CalendarClock />} hint={`${metrics.activeRecurringCount} active`} />
        <StatCard label="Overdue" value={metrics.overdue.length} icon={<CalendarClock />} tone={metrics.overdue.length ? "destructive" : "default"} hint="Past their due date" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Next dues" description="Ordered by due date" className="xl:col-span-2">
          {metrics.upcoming.length === 0 ? (
            <EmptyState icon={<CalendarClock className="h-6 w-6" />} title="No upcoming dues" description="Add an EMI or bill with a due date to see it here." />
          ) : (
            <ObligationsChart
              data={metrics.upcoming.slice(0, 8).map((u) => ({ name: u.name, amount: u.amount, type: u.type }))}
            />
          )}
        </ChartCard>
        <ChartCard title="Commitment mix" description="Monthly equivalent">
          <ul className="space-y-3 text-sm">
            <li className="flex items-center justify-between">
              <span className="text-muted-foreground">EMIs</span>
              <span className="tabular-nums font-medium">{metrics.monthlyEmiCommitment.toLocaleString("en-IN")}</span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-muted-foreground">Bills & subscriptions</span>
              <span className="tabular-nums font-medium">{metrics.monthlyBillCommitment.toLocaleString("en-IN")}</span>
            </li>
          </ul>
        </ChartCard>
      </div>

      <ObligationsManager
        emis={ds.emiSchedules}
        recurring={ds.recurringPayments}
        loans={ds.loans.map((l) => ({ id: l.id, counterparty_name: l.counterparty_name, kind: l.kind }))}
      />
    </div>
  );
}
