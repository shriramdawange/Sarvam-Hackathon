/**
 * Controlled agent tools.
 *
 * The LLM may only ever read through these functions (plus propose two guarded
 * writes). Every value is computed deterministically by the finance engine from
 * the caller's own records — the model can never invent a balance or a
 * transaction.
 */

import {
  calculatePurchaseAffordability,
  computeFinancialSummary,
  computeMonthlyCashFlow,
  emiMetrics,
  expensesByCategory,
  generateInsights,
  generateSavingsPlan,
  goalProgress,
  incomeBySource,
  loanMetrics,
  sumDebtService,
  sumRefunds,
  sumTransfers,
  type FinanceDataset,
} from "@/lib/finance";
import { formatINR } from "@/lib/utils";

export interface ToolContext {
  dataset: FinanceDataset;
  currency: string;
}

type ToolHandler = (args: Record<string, unknown>, ctx: ToolContext) => unknown;

function str(args: Record<string, unknown>, key: string, fallback = ""): string {
  const v = args[key];
  return typeof v === "string" ? v : fallback;
}

function num(args: Record<string, unknown>, key: string, fallback = 0): number {
  const v = args[key];
  const n = typeof v === "string" ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : fallback;
}

export const TOOL_DEFINITIONS: {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  handler: ToolHandler;
}[] = [
  {
    name: "get_financial_summary",
    description:
      "Return the consolidated financial position for the selected period: income, expenses, net cash flow, savings rate, recorded balances, borrowings, lending, upcoming EMIs and bills.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
    },
    handler: (_args, ctx) => computeFinancialSummary(ctx.dataset),
  },
  {
    name: "get_monthly_cash_flow",
    description: "Return income, expense and savings totals for each of the last N months.",
    parameters: {
      type: "object",
      properties: { months: { type: "number", description: "Number of months (default 6)" } },
      required: [],
    },
    handler: (args, ctx) => computeMonthlyCashFlow(ctx.dataset.transactions, num(args, "months", 6)),
  },
  {
    name: "get_expenses_by_category",
    description: "Return spending grouped by category for the current period, sorted descending.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => expensesByCategory(ctx.dataset),
  },
  {
    name: "get_income_sources",
    description: "Return earned income grouped by source/category.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => incomeBySource(ctx.dataset),
  },
  {
    name: "get_outstanding_loans",
    description:
      "Return total money you owe and total money owed to you, with active loans, dues soon and overdue items. Borrowed money is reported separately from income.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => loanMetrics(ctx.dataset),
  },
  {
    name: "get_upcoming_emis",
    description: "Return active EMI obligations, the monthly commitment and the next due dates (including overdue indicators).",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => emiMetrics(ctx.dataset),
  },
  {
    name: "get_recurring_payments",
    description: "Return recurring bills and subscriptions with amounts and next due dates.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => ({
      recurring: ctx.dataset.recurringPayments
        .filter((r) => r.status === "active")
        .map((r) => ({
          id: r.id,
          name: r.name,
          amount: r.amount,
          frequency: r.frequency,
          nextDueDate: r.next_due_date,
          category: r.category,
        })),
    }),
  },
  {
    name: "get_savings_goal_progress",
    description: "Return each active savings goal with progress, remaining amount and required monthly contribution.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) =>
      ctx.dataset.goals
        .filter((g) => g.status === "active")
        .map((g) => goalProgress(g, ctx.dataset.goalContributions)),
  },
  {
    name: "calculate_purchase_affordability",
    description:
      "Assess whether a purchase is affordable from recorded finances, comparing a cash purchase against an EMI scenario. Provide item price and optional name.",
    parameters: {
      type: "object",
      properties: {
        item_name: { type: "string" },
        price: { type: "number" },
        annual_interest_rate: { type: "number" },
        tenure_months: { type: "number" },
      },
      required: ["price"],
    },
    handler: (args, ctx) =>
      calculatePurchaseAffordability({
        itemName: str(args, "item_name", "this purchase"),
        price: num(args, "price", 0),
        annualInterestRate: num(args, "annual_interest_rate", 12),
        tenureMonths: num(args, "tenure_months", 12),
        dataset: ctx.dataset,
      }),
  },
  {
    name: "generate_savings_plan",
    description: "Build a month-by-month plan to reach a target amount by a target date using recorded cash flow.",
    parameters: {
      type: "object",
      properties: {
        target_amount: { type: "number" },
        target_date: { type: "string" },
        current_saved: { type: "number" },
      },
      required: ["target_amount", "target_date"],
    },
    handler: (args, ctx) =>
      generateSavingsPlan(
        num(args, "target_amount", 0),
        str(args, "target_date", new Date().toISOString().slice(0, 10)),
        num(args, "current_saved", 0),
        ctx.dataset,
      ),
  },
  {
    name: "get_transfer_and_refund_totals",
    description:
      "Return internal transfer totals and refund totals for the period. Transfers are excluded from income/expense and refunds are not counted as income.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => ({
      transfers: sumTransfers(ctx.dataset),
      refunds: sumRefunds(ctx.dataset),
      debtService: sumDebtService(ctx.dataset),
    }),
  },
  {
    name: "get_financial_insights",
    description: "Return deterministic observations about spending trends, savings rate and obligations.",
    parameters: { type: "object", properties: {}, required: [] },
    handler: (_args, ctx) => generateInsights(ctx.dataset),
  },
];

/** Tools that mutate data — they are proposed, never auto-executed. */
export const MUTATING_TOOLS = ["create_budget_draft", "create_savings_goal"];

export const MUTATING_TOOL_DEFINITIONS: {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}[] = [
  {
    name: "create_budget_draft",
    description:
      "Propose a monthly budget draft derived from recorded spending. Requires explicit user approval before it is saved.",
    parameters: {
      type: "object",
      properties: {
        category_name: { type: "string" },
        limit_amount: { type: "number" },
        month: { type: "number" },
        year: { type: "number" },
      },
      required: ["limit_amount"],
    },
  },
  {
    name: "create_savings_goal",
    description:
      "Propose a new savings goal. Requires explicit user approval before it is saved.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        target_amount: { type: "number" },
        target_date: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high"] },
      },
      required: ["name", "target_amount"],
    },
  },
];

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<unknown> {
  const tool = TOOL_DEFINITIONS.find((t) => t.name === name);
  if (!tool) throw new Error(`Unknown tool: ${name}`);
  return tool.handler(args ?? {}, ctx);
}

export function formatForPrompt(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function summariseForPrompt(value: unknown): string {
  const text = formatForPrompt(value);
  // Keep prompts compact: cap very large payloads.
  const max = 6000;
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n… (truncated)`;
}

export function currencyLabel(value: number): string {
  return formatINR(value);
}
