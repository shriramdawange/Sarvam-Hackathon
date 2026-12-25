import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset, ALL_TIME_START, ALL_TIME_END } from "@/lib/data";
import { goalProgress } from "@/lib/finance";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { GoalRadial } from "@/components/charts";
import { GoalsManager, type GoalRow } from "@/components/plans/goals-manager";
import { formatINR } from "@/lib/utils";
import { PiggyBank, Target, CalendarClock } from "lucide-react";
import type { Priority, GoalStatus } from "@/types/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Financial Goals" };

export default async function GoalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const ds = await getFinanceDataset(user.id, ALL_TIME_START, ALL_TIME_END);

  const goals: GoalRow[] = ds.goals
    .map((g) => {
      const p = goalProgress(g, ds.goalContributions);
      return {
        id: p.id,
        name: p.name,
        targetAmount: p.targetAmount,
        savedAmount: p.savedAmount,
        remaining: p.remaining,
        progress: p.progress,
        targetDate: p.targetDate,
        monthsLeft: p.monthsLeft,
        requiredMonthly: p.requiredMonthly,
        onTrack: p.onTrack,
        status: g.status as GoalStatus,
        priority: g.priority as Priority,
        raw: g,
      };
    })
    .sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active") || a.remaining - b.remaining);

  const active = goals.filter((g) => g.status === "active");
  const requiredPerMonth = active.reduce((a, g) => a + (g.monthsLeft > 0 ? g.requiredMonthly : 0), 0);
  const savedTotal = goals.reduce((a, g) => a + g.savedAmount, 0);

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader title="Financial goals" description="Targets, contributions and the monthly saving each goal needs." />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Saved across goals" value={savedTotal} icon={<PiggyBank />} tone="success" hint={`${goals.length} goal${goals.length === 1 ? "" : "s"} in total`} />
        <StatCard label="Goals at risk" value={active.filter((g) => !g.onTrack).length} icon={<Target />} tone="warning" hint="Need a higher monthly contribution" />
        <StatCard label="Required per month" value={requiredPerMonth} icon={<CalendarClock />} hint="Sum across dated active goals" />
      </div>

      {active.length > 0 ? (
        <ChartCard title="Goal progress" description="Percent complete">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {active.slice(0, 4).map((g) => (
              <div key={g.id} className="flex items-center gap-3">
                <GoalRadial name={g.name} progress={g.progress} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{g.name}</p>
                  <p className="text-xs text-muted-foreground">{formatINR(g.remaining)} to go</p>
                </div>
              </div>
            ))}
          </div>
        </ChartCard>
      ) : null}

      <GoalsManager goals={goals} />
    </div>
  );
}
