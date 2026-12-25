import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset, getCategories } from "@/lib/data";
import { budgetStatus } from "@/lib/finance";
import { monthLabel, monthKey } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { BudgetsManager, type BudgetRow } from "@/components/plans/budgets-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Budgets" };

function parseMonth(value: string | undefined): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  const now = new Date();
  if (!match) return { year: now.getFullYear(), month: now.getMonth() + 1 };
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return { year: now.getFullYear(), month: now.getMonth() + 1 };
  return { year, month };
}

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const raw = Array.isArray(params.month) ? params.month[0] : params.month;
  const { year, month } = parseMonth(raw);
  const key = monthKey(year, month);

  // A full-year dataset covers both monthly and yearly budgets in one pass.
  const yearDataset = await getFinanceDataset(user.id, new Date(year, 0, 1), new Date(year, 11, 31, 23, 59, 59));
  const categories = await getCategories(user.id);
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const budgets: BudgetRow[] = yearDataset.budgets
    .filter((b) => b.year === year && (b.period === "yearly" || b.month === month))
    .map((b) => {
      const status = budgetStatus(b, yearDataset);
      return {
        id: b.id,
        categoryId: b.category_id,
        categoryName: b.category_id ? (categoryName.get(b.category_id) ?? "Unknown category") : "All expenses",
        limit: status.limit,
        spent: status.spent,
        utilization: status.utilization,
        over: status.over,
        period: b.period,
        year: b.year,
        month: b.month,
      };
    })
    .sort((a, b) => b.utilization - a.utilization);

  const prev = new Date(year, month - 2, 1);
  const next = new Date(year, month, 1);
  const pk = (d: Date) => monthKey(d.getFullYear(), d.getMonth() + 1);

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader title="Budgets" description="Set limits per category and see how much of each you have used.">
        <div className="flex items-center gap-1">
          <Link href={`/budgets?month=${pk(prev)}`} aria-label="Previous month" className={buttonVariants({ variant: "outline", size: "icon-sm" })}>
            <ChevronLeft />
          </Link>
          <span className="min-w-[8.5rem] text-center text-sm font-medium">{monthLabel(key)}</span>
          <Link href={`/budgets?month=${pk(next)}`} aria-label="Next month" className={buttonVariants({ variant: "outline", size: "icon-sm" })}>
            <ChevronRight />
          </Link>
        </div>
      </PageHeader>
      <BudgetsManager
        budgets={budgets}
        categories={categories}
        year={year}
        month={month}
        periodLabel={monthLabel(key)}
      />
    </div>
  );
}
