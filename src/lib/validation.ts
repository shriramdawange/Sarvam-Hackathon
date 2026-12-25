import { z } from "zod";

export const transactionSchema = z.object({
  type: z.enum(["income", "expense", "transfer"]),
  amount: z.coerce.number().positive("Amount must be greater than zero").max(1_000_000_000),
  category_id: z.string().uuid().optional().nullable(),
  account_id: z.string().uuid().optional().nullable(),
  transaction_date: z.string().min(1, "Date is required"),
  payment_method: z
    .enum(["upi", "cash", "card", "netbanking", "wallet", "bank_transfer", "cheque", "other"])
    .optional(),
  merchant: z.string().max(200).optional(),
  description: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
  source: z
    .enum(["manual", "csv", "xlsx", "sms", "email", "pdf", "api", "receipt"])
    .default("manual"),
  loan_id: z.string().uuid().optional().nullable(),
  excluded_from_spending: z.boolean().default(false),
  is_refund: z.boolean().default(false),
  is_recurring: z.boolean().default(false),
  status: z.enum(["posted", "pending"]).default("posted"),
});

export const accountSchema = z.object({
  name: z.string().min(1, "Account name is required").max(120),
  type: z.enum(["bank", "cash", "wallet", "credit_card", "investment", "loan", "other"]),
  institution: z.string().max(160).optional(),
  account_number_last4: z
    .string()
    .regex(/^\d{0,4}$/, "Only the last 4 digits are stored")
    .optional(),
  balance: z.coerce.number().max(1_000_000_000).default(0),
  is_active: z.boolean().default(true),
});

export const loanSchema = z.object({
  kind: z.enum(["borrowed", "lent"]),
  counterparty_name: z.string().min(1, "Name is required").max(160),
  counterparty_contact: z.string().max(160).optional(),
  principal: z.coerce.number().positive("Principal must be greater than zero"),
  interest_rate: z.coerce.number().min(0).max(100).default(0),
  interest_type: z.enum(["none", "simple", "compound"]).default("none"),
  borrowed_date: z.string().min(1, "Date is required"),
  due_date: z.string().optional().nullable(),
  status: z.enum(["active", "settled", "defaulted", "cancelled"]).default("active"),
  notes: z.string().max(2000).optional(),
});

export const loanRepaymentSchema = z.object({
  loan_id: z.string().uuid(),
  amount: z.coerce.number().positive(),
  principal_portion: z.coerce.number().min(0).optional().nullable(),
  interest_portion: z.coerce.number().min(0).optional().nullable(),
  paid_date: z.string().min(1, "Date is required"),
  payment_method: z
    .enum(["upi", "cash", "card", "netbanking", "wallet", "bank_transfer", "cheque", "other"])
    .optional(),
  notes: z.string().max(2000).optional(),
});

export const emiSchema = z.object({
  loan_id: z.string().uuid().optional().nullable(),
  name: z.string().min(1, "Name is required").max(160),
  type: z.enum([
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
  ]),
  amount: z.coerce.number().positive(),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly", "once"]).default("monthly"),
  start_date: z.string().min(1, "Start date is required"),
  end_date: z.string().optional().nullable(),
  next_due_date: z.string().optional().nullable(),
  day_of_month: z.coerce.number().int().min(1).max(31).optional().nullable(),
  autopay: z.boolean().default(false),
  status: z.enum(["active", "paused", "completed", "cancelled"]).default("active"),
  notes: z.string().max(2000).optional(),
});

export const recurringPaymentSchema = z.object({
  name: z.string().min(1, "Name is required").max(160),
  category: z.string().max(120).optional(),
  amount: z.coerce.number().positive(),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly", "once"]).default("monthly"),
  next_due_date: z.string().optional().nullable(),
  day_of_month: z.coerce.number().int().min(1).max(31).optional().nullable(),
  last_paid_date: z.string().optional().nullable(),
  autopay: z.boolean().default(false),
  status: z.enum(["active", "paused", "completed", "cancelled"]).default("active"),
  notes: z.string().max(2000).optional(),
});

export const budgetSchema = z.object({
  category_id: z.string().uuid().optional().nullable(),
  period: z.enum(["monthly", "yearly"]).default("monthly"),
  year: z.coerce.number().int().min(2000).max(2100).default(new Date().getFullYear()),
  month: z.coerce.number().int().min(1).max(12).optional().nullable(),
  limit_amount: z.coerce.number().positive(),
});

export const savingsGoalSchema = z.object({
  name: z.string().min(1, "Goal name is required").max(160),
  target_amount: z.coerce.number().positive(),
  saved_amount: z.coerce.number().min(0).default(0),
  target_date: z.string().optional().nullable(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  status: z.enum(["active", "achieved", "paused", "cancelled"]).default("active"),
  notes: z.string().max(2000).optional(),
});

export const goalContributionSchema = z.object({
  goal_id: z.string().uuid(),
  amount: z.coerce.number().positive(),
  contributed_date: z.string().min(1, "Date is required"),
  notes: z.string().max(2000).optional(),
});

export type TransactionInput = z.infer<typeof transactionSchema>;
export type AccountInput = z.infer<typeof accountSchema>;
export type LoanInput = z.infer<typeof loanSchema>;
export type LoanRepaymentInput = z.infer<typeof loanRepaymentSchema>;
export type EmiInput = z.infer<typeof emiSchema>;
export type RecurringPaymentInput = z.infer<typeof recurringPaymentSchema>;
export type BudgetInput = z.infer<typeof budgetSchema>;
export type SavingsGoalInput = z.infer<typeof savingsGoalSchema>;
export type GoalContributionInput = z.infer<typeof goalContributionSchema>;
