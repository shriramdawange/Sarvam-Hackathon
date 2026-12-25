/**
 * Deterministic conversational responder.
 *
 * Used when SARVAM_API_KEY is not configured so the assistant remains fully
 * functional (and demonstrable) offline. It answers only from the caller's own
 * records via the same tools the model would call — it never fabricates data.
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
  sumRefunds,
  sumTransfers,
  type FinanceDataset,
} from "@/lib/finance";
import { formatINR } from "@/lib/utils";

export function localAnswer(question: string, dataset: FinanceDataset): string {
  const q = question.toLowerCase();
  const summary = computeFinancialSummary(dataset);
  const hasData = dataset.transactions.length > 0;

  const mention = (s: string) =>
    hasData
      ? s
      : `${s}\n\nYou have not recorded any transactions yet, so this is based on an empty record set. Add transactions to get personalised answers.`;

  /* ------------------------------ income ---------------------------------- */
  if (/\b(income|earn|earned|salary|earning|kaamaya|आय|उत्पन्न)\b/.test(q)) {
    const sources = incomeBySource(dataset);
    const list = sources.length
      ? sources
          .slice(0, 5)
          .map((s) => `• ${s.name}: ${formatINR(s.value)}`)
          .join("\n")
      : "No income recorded in this period.";
    return mention(
      `Your recorded income for this period is ${formatINR(summary.totalIncome)}.\n\nBy source:\n${list}`,
    );
  }

  /* ---------------------------- affordability ----------------------------- */
  const affordMatch = question.match(/(?:₹|rs\.?|inr)?\s*([0-9][0-9,]{2,})\s*(?:laptop|pc|computer|phone|mobile|tv|fridge|vehicle|bike|car)?/i);
  const wantsAffordability = /\b(afford|buy|purchase|lena|खरीद)/.test(q);
  if (wantsAffordability && affordMatch) {
    const price = Number(affordMatch[1].replace(/,/g, ""));
    if (Number.isFinite(price) && price > 0) {
      const item = question.match(/\b(laptop|pc|computer|phone|mobile|tv|fridge|vehicle|bike|car)\b/i)?.[1] ?? "this purchase";
      const result = calculatePurchaseAffordability({ itemName: item, price, dataset });
      return [
        `Affordability check — ${result.itemName} at ${formatINR(result.price)}`,
        "",
        `Verdict: ${result.affordable ? "affordable from recorded finances" : "not comfortably affordable right now"} (confidence: ${result.confidence}).`,
        "",
        `Monthly recorded income: ${formatINR(result.monthlyIncome)}`,
        `Monthly recorded expenses: ${formatINR(result.monthlyExpenses)}`,
        `Disposable income: ${formatINR(result.disposableIncome)}`,
        `Existing EMI/bill commitments: ${formatINR(result.existingEmis)}`,
        `Available purchase budget: ${formatINR(result.availablePurchaseBudget)}`,
        "",
        `Cash purchase: ${result.cashScenario.feasible ? "feasible" : "risky"} — ${result.cashScenario.explanation}`,
        `EMI option: ${result.emiScenario.feasible ? "feasible" : "tight"} — ${result.emiScenario.explanation}`,
        "",
        ...(result.warnings.length ? ["Warnings:", ...result.warnings.map((w) => `• ${w}`), ""] : []),
        ...(result.recommendations.length ? ["Suggestions:", ...result.recommendations.map((r) => `• ${r}`)] : []),
        "",
        "This is educational budgeting guidance, not lending or investment advice.",
      ].join("\n");
    }
  }

  /* ------------------------------- loans ---------------------------------- */
  if (/\b(owe|borrow|debt|loan|उधार|कर्ज|ऋण)\b/.test(q)) {
    const m = loanMetrics(dataset);
    const lines = [
      `You currently owe ${formatINR(m.totalBorrowed)} across ${m.activeLoans} active loan${m.activeLoans === 1 ? "" : "s"}.`,
    ];
    const borrowed = dataset.loans.filter((l) => l.kind === "borrowed" && l.status === "active");
    for (const l of borrowed.slice(0, 5)) {
      lines.push(`• ${l.counterparty_name}: ${formatINR(l.outstanding)} outstanding${l.due_date ? `, due ${new Date(l.due_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}`);
    }
    if (m.overdue.length) {
      lines.push("", `Overdue: ${m.overdue.map((o) => `${o.name} (${formatINR(o.outstanding)})`).join(", ")}.`);
    }
    lines.push("", "Borrowed money is tracked separately and is not counted as income.");
    return mention(lines.join("\n"));
  }

  if (/\b(who owes|owed to me|lent|lend|उधार दिले|येणे|receivable)\b/.test(q)) {
    const m = loanMetrics(dataset);
    const lent = dataset.loans.filter((l) => l.kind === "lent" && l.status === "active");
    const lines = [`Money owed to you: ${formatINR(m.totalLent)} across ${m.activeLends} active entry${m.activeLends === 1 ? "" : "ies"}.`];
    for (const l of lent.slice(0, 5)) {
      lines.push(`• ${l.counterparty_name}: ${formatINR(l.outstanding)} outstanding${l.due_date ? `, expected by ${new Date(l.due_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}`);
    }
    lines.push("", "Lent money is not counted as spending.");
    return mention(lines.join("\n"));
  }

  /* -------------------------------- EMIs ---------------------------------- */
  if (/\b(emi|instal?ment|pending emi|upcoming emi)\b/.test(q)) {
    const m = emiMetrics(dataset);
    const lines = [
      `Active EMIs: ${m.activeEmiCount}. Monthly EMI commitment: ${formatINR(m.monthlyEmiCommitment)}.`,
      `Recurring bills: ${m.activeRecurringCount}. Monthly bill commitment: ${formatINR(m.monthlyBillCommitment)}.`,
      `Total fixed monthly commitments: ${formatINR(m.totalMonthlyCommitment)}.`,
    ];
    if (m.upcoming.length) {
      lines.push("", "Upcoming:");
      for (const u of m.upcoming.slice(0, 6)) {
        lines.push(`• ${u.name} — ${formatINR(u.amount)} due ${new Date(u.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}${u.overdue ? " (OVERDUE)" : ""}`);
      }
    }
    if (m.overdue.length) {
      lines.push("", `You have ${m.overdue.length} overdue item${m.overdue.length > 1 ? "s" : ""}. Prioritise these to avoid penalties.`);
    }
    return mention(lines.join("\n"));
  }

  /* -------------------------------- goals --------------------------------- */
  if (/\b(goal|goals|savings goal|target|लक्ष्य)\b/.test(q)) {
    const goals = dataset.goals
      .filter((g) => g.status === "active")
      .map((g) => goalProgress(g, dataset.goalContributions));
    if (!goals.length) return mention("You have no active savings goals yet. Create one in Financial Goals.");
    const lines = goals
      .map(
        (g) =>
          `• ${g.name}: ${formatINR(g.savedAmount)} of ${formatINR(g.targetAmount)} (${g.progress.toFixed(0)}%) — ${formatINR(g.requiredMonthly)}/month needed${g.targetDate ? ` by ${new Date(g.targetDate).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}` : ""}`,
      )
      .join("\n");
    return mention(`Your active goals:\n${lines}`);
  }

  /* ------------------------------- savings -------------------------------- */
  if (/\b(save|saving|savings|बचत|बचती)\b/.test(q)) {
    const cashFlow = computeMonthlyCashFlow(dataset.transactions, 4);
    const last = cashFlow[cashFlow.length - 1];
    const lines = [
      `Last month: income ${formatINR(last.income)}, expenses ${formatINR(last.expenses)}, retained ${formatINR(last.savings)}.`,
      `Savings rate: ${summary.savingsRate.toFixed(1)}%.`,
    ];
    if (summary.totalExpenses > 0) {
      const top = expensesByCategory(dataset)[0];
      if (top) {
        lines.push(
          `Your largest spending category is ${top.name} (${formatINR(top.value)}). Trimming discretionary spend there has the biggest effect.`,
        );
      }
      const plan = generateSavingsPlan(
        Math.max(summary.totalExpenses * 6, 10000),
        new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        0,
        dataset,
      );
      lines.push("", ...plan.steps.map((s) => `• ${s}`));
    }
    return mention(lines.join("\n"));
  }

  /* ---------------------------- spending drift ---------------------------- */
  if (/\b(food|खाणे|अन्न|grocery|groceries)\b/.test(q)) {
    const rows = expensesByCategory(dataset).filter((c) =>
      /food|grocer|dining|restaurant|kirana|meal/i.test(c.name),
    );
    const total = rows.reduce((a, b) => a + b.value, 0);
    return mention(
      rows.length
        ? `You spent ${formatINR(total)} on food and groceries this period.\n${rows.map((r) => `• ${r.name}: ${formatINR(r.value)}`).join("\n")}`
        : "No food or grocery spending recorded in this period.",
    );
  }

  /* ------------------------------ where money ---------------------------- */
  if (/\b(where.*(money|spend)|spend.*(go|this month)|biggest|most.*spend|कुठे|खर्च)\b/.test(q)) {
    const rows = expensesByCategory(dataset);
    const lines = rows.length
      ? rows
          .slice(0, 6)
          .map((r) => {
            const pct = summary.totalExpenses > 0 ? (r.value / summary.totalExpenses) * 100 : 0;
            return `• ${r.name}: ${formatINR(r.value)} (${pct.toFixed(0)}%)`;
          })
          .join("\n")
      : "No expenses recorded in this period.";
    return mention(
      `Total recorded spending: ${formatINR(summary.totalExpenses)}.\n\nBreakdown:\n${lines}`,
    );
  }

  /* ------------------------------ transfers ------------------------------ */
  if (/\b(transfer|refund|ट्रांसफर|परतावा)\b/.test(q)) {
    return mention(
      `Internal transfers (excluded from income/expense): ${formatINR(sumTransfers(dataset))}.\nRefunds (recoveries, not income): ${formatINR(sumRefunds(dataset))}.`,
    );
  }

  /* ------------------------------- summary ------------------------------- */
  if (/\b(summary|summarise|summarize|overview|report|health|position|माहिती|सारांश)\b/.test(q)) {
    const cashFlow = computeMonthlyCashFlow(dataset.transactions, 3);
    const lines = [
      `Recorded income: ${formatINR(summary.totalIncome)}`,
      `Recorded spending: ${formatINR(summary.totalExpenses)}`,
      `Net cash flow: ${formatINR(summary.netCashFlow)}`,
      `Recorded balances: ${formatINR(summary.recordedBalance)}`,
      `You owe: ${formatINR(summary.totalYouOwe)} · Owed to you: ${formatINR(summary.totalOwedToYou)}`,
      `Fixed monthly commitments: ${formatINR(emiMetrics(dataset).totalMonthlyCommitment)}`,
      "",
      "Recent months:",
      ...cashFlow.slice(-3).map(
        (c) => `• ${c.month}: income ${formatINR(c.income)}, expenses ${formatINR(c.expenses)}, net ${formatINR(c.net)}`,
      ),
      "",
      "Insights:",
      ...generateInsights(dataset).slice(0, 3).map((i) => `• ${i.title} — ${i.body}`),
    ];
    return mention(lines.join("\n"));
  }

  /* ------------------------------- fallback ------------------------------ */
  const insights = generateInsights(dataset);
  const lines = [
    "Here is what your records show for the selected period:",
    "",
    `Income ${formatINR(summary.totalIncome)} · Spending ${formatINR(summary.totalExpenses)} · Net ${formatINR(summary.netCashFlow)} · Recorded balances ${formatINR(summary.recordedBalance)}`,
    "",
    ...(insights.length
      ? insights.slice(0, 3).map((i) => `• ${i.title}: ${i.body}`)
      : ["No observations yet — record a few transactions to unlock insights."]),
    "",
    "You can ask about income, spending by category, loans, EMIs, goals, savings, or whether you can afford a purchase.",
  ];
  return mention(lines.join("\n"));
}
