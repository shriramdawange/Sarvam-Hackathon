import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { countTransactions, getTransactions, getCategories, getAccounts } from "@/lib/data";
import { TransactionsBrowser } from "@/components/transactions/transactions-browser";

export const dynamic = "force-dynamic";
export const metadata = { title: "Transactions" };

const PAGE_SIZE = 25;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

  const page = Math.max(1, Number(pick(params.page) || 1));
  const filters = {
    search: pick(params.search),
    type: pick(params.type) || "all",
    categoryId: pick(params.categoryId),
    accountId: pick(params.accountId),
    paymentMethod: pick(params.paymentMethod),
    startDate: pick(params.startDate),
    endDate: pick(params.endDate),
  };

  const queryArgs = {
    search: filters.search || undefined,
    type:
      filters.type === "all"
        ? ("all" as const)
        : (filters.type as "income" | "expense" | "transfer"),
    categoryId: filters.categoryId && filters.categoryId !== "all" ? filters.categoryId : undefined,
    paymentMethod:
      filters.paymentMethod && filters.paymentMethod !== "all" ? filters.paymentMethod : undefined,
    startDate: filters.startDate || undefined,
    endDate: filters.endDate || undefined,
  };

  const [transactions, totalCount, categories, accounts] = await Promise.all([
    getTransactions(user.id, { ...queryArgs, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    countTransactions(user.id, queryArgs),
    getCategories(user.id),
    getAccounts(user.id),
  ]);

  return (
    <TransactionsBrowser
      transactions={transactions}
      categories={categories}
      accounts={accounts}
      filters={filters}
      totalCount={totalCount}
      page={page}
      pageSize={PAGE_SIZE}
      title="Transactions"
      description="Every recorded income, expense and transfer in one searchable ledger."
    />
  );
}
