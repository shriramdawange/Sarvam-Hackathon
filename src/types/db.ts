/**
 * Domain types for PaisaSense AI.
 * These mirror the Supabase schema defined in supabase/migrations and are used
 * across the server, client components and the Flutter companion app contract.
 */

export type ID = string;

export type Currency = "INR" | "USD" | "EUR" | "GBP" | "AED" | "SGD" | "MYR";

/* -------------------------------------------------------------------------- */
/* Enums                                                                      */
/* -------------------------------------------------------------------------- */

export const TRANSACTION_TYPES = ["income", "expense", "transfer"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const PAYMENT_METHODS = [
  "upi",
  "cash",
  "card",
  "netbanking",
  "wallet",
  "bank_transfer",
  "cheque",
  "other",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const DATA_SOURCES = [
  "manual",
  "csv",
  "xlsx",
  "sms",
  "email",
  "pdf",
  "api",
  "receipt",
] as const;
export type DataSource = (typeof DATA_SOURCES)[number];

export const ACCOUNT_TYPES = [
  "bank",
  "cash",
  "wallet",
  "credit_card",
  "investment",
  "loan",
  "other",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const CATEGORY_KINDS = ["income", "expense", "transfer"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const LOAN_KINDS = ["borrowed", "lent"] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];

export const LOAN_STATUSES = ["active", "settled", "defaulted", "cancelled"] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const EMI_TYPES = [
  "personal_loan",
  "home_loan",
  "vehicle_loan",
  "education_loan",
  "credit_card",
  "rent",
  "subscription",
  "utility",
  "insurance",
  "other",
] as const;
export type EmiType = (typeof EMI_TYPES)[number];

export const FREQUENCIES = ["weekly", "monthly", "quarterly", "yearly", "once"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const SCHEDULE_STATUSES = ["active", "paused", "completed", "cancelled"] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const GOAL_STATUSES = ["active", "achieved", "paused", "cancelled"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const BUDGET_PERIODS = ["monthly", "yearly"] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];

/* -------------------------------------------------------------------------- */
/* Tables                                                                     */
/* -------------------------------------------------------------------------- */

export interface Profile {
  id: ID;
  full_name: string | null;
  email: string | null;
  currency: Currency;
  locale: string;
  monthly_budget: number | null;
  created_at: string;
  updated_at: string;
}

export interface FinancialAccount {
  id: ID;
  user_id: ID;
  name: string;
  type: AccountType;
  institution: string | null;
  account_number_last4: string | null;
  balance: number;
  currency: Currency;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TransactionCategory {
  id: ID;
  user_id: ID | null;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
  is_system: boolean;
  created_at: string;
}

export interface Transaction {
  id: ID;
  user_id: ID;
  account_id: ID | null;
  category_id: ID | null;
  type: TransactionType;
  amount: number;
  currency: Currency;
  transaction_date: string;
  occurred_at: string | null;
  payment_method: PaymentMethod | null;
  merchant: string | null;
  description: string | null;
  notes: string | null;
  source: DataSource;
  fingerprint: string | null;
  import_batch_id: ID | null;
  loan_id: ID | null;
  /** Principal/interest servicing transactions are excluded from consumption. */
  excluded_from_spending: boolean;
  /** Refunds are recoveries of prior spend, not new earned income. */
  is_refund: boolean;
  is_recurring: boolean;
  status: "posted" | "pending";
  created_at: string;
  updated_at: string;
}

export interface Loan {
  id: ID;
  user_id: ID;
  kind: LoanKind;
  counterparty_name: string;
  counterparty_contact: string | null;
  principal: number;
  interest_rate: number;
  interest_type: "none" | "simple" | "compound";
  outstanding: number;
  borrowed_date: string;
  due_date: string | null;
  status: LoanStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LoanRepayment {
  id: ID;
  loan_id: ID;
  user_id: ID;
  amount: number;
  principal_portion: number | null;
  interest_portion: number | null;
  paid_date: string;
  payment_method: PaymentMethod | null;
  notes: string | null;
  created_at: string;
}

export interface EmiSchedule {
  id: ID;
  user_id: ID;
  loan_id: ID | null;
  name: string;
  type: EmiType;
  amount: number;
  currency: Currency;
  frequency: Frequency;
  start_date: string;
  end_date: string | null;
  next_due_date: string | null;
  day_of_month: number | null;
  autopay: boolean;
  status: ScheduleStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecurringPayment {
  id: ID;
  user_id: ID;
  name: string;
  category: string | null;
  amount: number;
  currency: Currency;
  frequency: Frequency;
  next_due_date: string | null;
  day_of_month: number | null;
  last_paid_date: string | null;
  autopay: boolean;
  status: ScheduleStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Budget {
  id: ID;
  user_id: ID;
  category_id: ID | null;
  period: BudgetPeriod;
  year: number;
  month: number | null;
  limit_amount: number;
  created_at: string;
  updated_at: string;
}

export interface SavingsGoal {
  id: ID;
  user_id: ID;
  name: string;
  target_amount: number;
  saved_amount: number;
  currency: Currency;
  target_date: string | null;
  priority: Priority;
  status: GoalStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoalContribution {
  id: ID;
  goal_id: ID;
  user_id: ID;
  amount: number;
  contributed_date: string;
  notes: string | null;
  created_at: string;
}

export interface ImportBatch {
  id: ID;
  user_id: ID;
  source_type: DataSource;
  file_name: string | null;
  row_count: number;
  inserted_count: number;
  duplicate_count: number;
  skipped_count: number;
  status: "preview" | "imported" | "failed";
  errors: unknown;
  created_at: string;
}

export interface UserConsent {
  id: ID;
  user_id: ID;
  source: string;
  scope: string;
  granted: boolean;
  granted_at: string | null;
  revoked_at: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface AiConversation {
  id: ID;
  user_id: ID;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AiMessage {
  id: ID;
  conversation_id: ID;
  user_id: ID;
  role: "user" | "assistant" | "system";
  content: string;
  tool_calls: unknown;
  created_at: string;
}

export interface FinancialSnapshot {
  id: ID;
  user_id: ID;
  period_type: "month" | "year";
  period_start: string;
  period_end: string;
  payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/* -------------------------------------------------------------------------- */
/* Join helpers                                                               */
/* -------------------------------------------------------------------------- */

export interface TransactionWithRelations extends Transaction {
  category?: TransactionCategory | null;
  account?: FinancialAccount | null;
}

export interface LoanWithRelations extends Loan {
  repayments?: LoanRepayment[];
}

/* -------------------------------------------------------------------------- */
/* Aggregated financial view                                                  */
/* -------------------------------------------------------------------------- */

export interface FinancialSummary {
  totalIncome: number;
  totalExpenses: number;
  netCashFlow: number;
  totalSavings: number;
  savingsRate: number;
  recordedBalance: number;
  totalBorrowed: number;
  totalLent: number;
  totalOwedToYou: number;
  totalYouOwe: number;
  upcomingEmis: number;
  upcomingBills: number;
  periodStart: string;
  periodEnd: string;
  transactionCount: number;
  incomeSources: { name: string; value: number }[];
  expenseCategories: { name: string; value: number; color: string }[];
  monthlySeries: { month: string; income: number; expenses: number; savings: number }[];
  coverage: {
    sources: DataSource[];
    note: string;
  };
}

export interface MonthlyCashFlow {
  month: string;
  income: number;
  expenses: number;
  savings: number;
  net: number;
}

export interface PurchaseAffordability {
  itemName: string;
  price: number;
  affordable: boolean;
  confidence: "high" | "medium" | "low";
  monthlyIncome: number;
  monthlyExpenses: number;
  disposableIncome: number;
  existingEmis: number;
  availablePurchaseBudget: number;
  shortfall: number;
  cashScenario: {
    feasible: boolean;
    remainingAfterPurchase: number;
    monthsOfEmergencyFundImpact: number;
    explanation: string;
  };
  emiScenario: {
    feasible: boolean;
    monthlyEmi: number;
    tenureMonths: number;
    interestRate: number;
    totalPayable: number;
    totalInterest: number;
    explanation: string;
  };
  recommendations: string[];
  warnings: string[];
}

export interface SavingsPlan {
  targetAmount: number;
  targetDate: string;
  currentSaved: number;
  requiredMonthly: number;
  achievable: boolean;
  projectedShortfall: number;
  suggestedBudget: { category: string; limit: number }[];
  steps: string[];
}

export interface AgentToolResult {
  name: string;
  ok: boolean;
  data: unknown;
  error?: string;
}
