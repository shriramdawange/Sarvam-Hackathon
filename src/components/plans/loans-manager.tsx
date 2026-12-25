"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, Receipt, HandCoins, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { Field, FormError } from "@/components/forms/field";
import { useToast } from "@/components/ui/toast";
import { createLoan, updateLoan, deleteLoan, recordLoanRepayment } from "@/lib/actions/loans";
import { formatINR, formatDateInput } from "@/lib/utils";
import type { Loan, LoanRepayment, PaymentMethod } from "@/types/db";

export interface LoanRow extends Loan {
  repayments: LoanRepayment[];
}

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "netbanking", label: "Net banking" },
  { value: "cheque", label: "Cheque" },
  { value: "card", label: "Card" },
  { value: "wallet", label: "Wallet" },
  { value: "other", label: "Other" },
];

const statusVariant: Record<Loan["status"], "success" | "secondary" | "destructive" | "outline"> = {
  active: "success",
  settled: "secondary",
  defaulted: "destructive",
  cancelled: "outline",
};

export function LoansManager({ loans }: { loans: LoanRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = React.useState<"borrowed" | "lent">("borrowed");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LoanRow | null>(null);
  const [repayFor, setRepayFor] = React.useState<LoanRow | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<LoanRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const filtered = loans.filter((l) => l.kind === tab);
  const activeFiltered = filtered.filter((l) => l.status === "active");
  const outstanding = activeFiltered.reduce((a, l) => a + Number(l.outstanding), 0);

  function repaidOf(loan: LoanRow) {
    return loan.repayments.reduce((a, r) => a + Number(r.amount), 0);
  }

  async function remove() {
    if (!pendingDelete) return;
    setBusy(true);
    const res = await deleteLoan(pendingDelete.id);
    setBusy(false);
    setPendingDelete(null);
    if (res.ok) {
      toast({ title: "Record deleted", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not delete", description: res.error, variant: "error" });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          tabs={[
            { value: "borrowed", label: `I owe (${loans.filter((l) => l.kind === "borrowed").length})` },
            { value: "lent", label: `Owed to me (${loans.filter((l) => l.kind === "lent").length})` },
          ]}
          value={tab}
          onChange={(v) => setTab(v as "borrowed" | "lent")}
        />
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus /> New {tab === "borrowed" ? "borrowing" : "lending"}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {tab === "borrowed" ? "Outstanding to lenders" : "Expected back"}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(outstanding)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{activeFiltered.length} active</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-start gap-3 p-5">
            <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-info/15 text-info">
              {tab === "borrowed" ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
            </span>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {tab === "borrowed"
                ? "Borrowed money is never counted as income. Repayments are recorded as debt service, so they do not inflate your spending."
                : "Money you lent is never counted as an expense. Recoveries are tracked against the loan until it is settled."}
            </p>
          </CardContent>
        </Card>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-6 w-6" />}
          title={tab === "borrowed" ? "No borrowings recorded" : "Nothing lent yet"}
          description="Track personal loans, friends and family dues with repayment history."
          action={
            <Button size="sm" onClick={() => setFormOpen(true)}>
              <Plus /> Add record
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((loan) => {
            const repaid = repaidOf(loan);
            const pct = loan.principal > 0 ? Math.min(100, (repaid / Number(loan.principal)) * 100) : 0;
            const overdue = loan.due_date && loan.status === "active" && new Date(loan.due_date) < new Date();
            return (
              <Card key={loan.id} className="flex flex-col">
                <CardContent className="flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{loan.counterparty_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {loan.interest_type === "none" || loan.interest_rate === 0
                          ? "Interest-free"
                          : `${Number(loan.interest_rate).toFixed(2)}% p.a. · ${loan.interest_type}`}
                        {loan.due_date ? ` · due ${new Date(loan.due_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}
                      </p>
                    </div>
                    <Badge variant={statusVariant[loan.status]} className="shrink-0 capitalize">
                      {overdue ? "overdue" : loan.status}
                    </Badge>
                  </div>

                  <div>
                    <p className="text-2xl font-semibold tabular-nums">{formatINR(Number(loan.outstanding))}</p>
                    <p className="text-xs text-muted-foreground">
                      outstanding of {formatINR(Number(loan.principal))} principal
                    </p>
                    <Progress value={pct} className="mt-2 h-1.5" />
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatINR(repaid)} repaid so far</p>
                  </div>

                  {loan.notes ? <p className="line-clamp-2 text-xs text-muted-foreground">{loan.notes}</p> : null}

                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    {loan.status === "active" ? (
                      <Button size="sm" variant="secondary" onClick={() => setRepayFor(loan)}>
                        <Receipt /> {loan.kind === "borrowed" ? "Record repayment" : "Record recovery"}
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(loan);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setPendingDelete(loan)}>
                      <Trash2 /> Delete
                    </Button>
                  </div>

                  {loan.repayments.length > 0 ? (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted-foreground">
                        History ({loan.repayments.length})
                      </summary>
                      <ul className="mt-2 space-y-1.5">
                        {[...loan.repayments]
                          .sort((a, b) => b.paid_date.localeCompare(a.paid_date))
                          .map((r) => (
                            <li key={r.id} className="flex justify-between tabular-nums">
                              <span className="text-muted-foreground">{r.paid_date}</span>
                              <span>
                                {formatINR(Number(r.amount))}
                                {r.interest_portion ? (
                                  <span className="text-muted-foreground"> (int {formatINR(Number(r.interest_portion))})</span>
                                ) : null}
                              </span>
                            </li>
                          ))}
                      </ul>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {formOpen ? (
        <LoanForm
          loan={editing}
          defaultKind={tab}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            toast({ title: editing ? "Record updated" : "Record added", variant: "success" });
            router.refresh();
          }}
        />
      ) : null}

      {repayFor ? (
        <RepaymentForm
          loan={repayFor}
          onClose={() => setRepayFor(null)}
          onSaved={() => {
            setRepayFor(null);
            toast({ title: "Payment recorded", description: "Outstanding balance updated.", variant: "success" });
            router.refresh();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Delete this record?"
        description="Linked repayment history will be removed. Transactions you recorded stay in your ledger."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>Cancel</Button>
            <Button variant="destructive" loading={busy} onClick={remove}>Delete</Button>
          </>
        }
        size="sm"
      >
        <span />
      </Modal>
    </div>
  );
}

function LoanForm({
  loan,
  defaultKind,
  onClose,
  onSaved,
}: {
  loan: LoanRow | null;
  defaultKind: "borrowed" | "lent";
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = React.useState<"borrowed" | "lent">(loan?.kind ?? defaultKind);
  const [name, setName] = React.useState(loan?.counterparty_name ?? "");
  const [contact, setContact] = React.useState(loan?.counterparty_contact ?? "");
  const [principal, setPrincipal] = React.useState(loan ? String(loan.principal) : "");
  const [rate, setRate] = React.useState(loan ? String(loan.interest_rate) : "0");
  const [interestType, setInterestType] = React.useState<"none" | "simple" | "compound">(loan?.interest_type ?? "none");
  const [borrowed, setBorrowed] = React.useState(loan?.borrowed_date ?? formatDateInput(new Date()));
  const [due, setDue] = React.useState(loan?.due_date ?? "");
  const [status, setStatus] = React.useState<Loan["status"]>(loan?.status ?? "active");
  const [notes, setNotes] = React.useState(loan?.notes ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const payload = {
      kind,
      counterparty_name: name,
      counterparty_contact: contact || undefined,
      principal: Number(principal),
      interest_rate: Number(rate || 0),
      interest_type: Number(rate || 0) > 0 ? interestType : "none",
      borrowed_date: borrowed,
      due_date: due || null,
      status,
      notes: notes || undefined,
    };
    const res = loan ? await updateLoan(loan.id, payload) : await createLoan(payload);
    setSaving(false);
    if (res.ok) onSaved();
    else setError(res.error);
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={loan ? "Edit record" : kind === "borrowed" ? "New borrowing" : "New lending"}
      description="Principal and outstanding balance are tracked separately from your spending."
      size="lg"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="loan-form" loading={saving}>{loan ? "Save changes" : "Create"}</Button>
        </>
      }
    >
      <form id="loan-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Type" htmlFor="kind">
          <Select
            id="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as "borrowed" | "lent")}
            options={[
              { value: "borrowed", label: "I borrowed (I owe)" },
              { value: "lent", label: "I lent (owed to me)" },
            ]}
          />
        </Field>
        <Field label="Status" htmlFor="status">
          <Select
            id="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Loan["status"])}
            options={[
              { value: "active", label: "Active" },
              { value: "settled", label: "Settled" },
              { value: "defaulted", label: "Defaulted" },
              { value: "cancelled", label: "Cancelled" },
            ]}
          />
        </Field>
        <Field label={kind === "borrowed" ? "Lender" : "Borrower"} htmlFor="name" required className="sm:col-span-2">
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} placeholder="e.g. HDFC Bank or Rahul" />
        </Field>
        <Field label="Contact (optional)" htmlFor="contact">
          <Input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={160} />
        </Field>
        <Field label="Principal (₹)" htmlFor="principal" required>
          <Input id="principal" type="number" inputMode="decimal" min="0.01" step="0.01" value={principal} onChange={(e) => setPrincipal(e.target.value)} required />
        </Field>
        <Field label="Interest rate (% p.a.)" htmlFor="rate">
          <Input id="rate" type="number" min="0" max="100" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Field label="Interest type" htmlFor="interest">
          <Select
            id="interest"
            value={Number(rate) > 0 ? interestType : "none"}
            onChange={(e) => setInterestType(e.target.value as "none" | "simple" | "compound")}
            options={[
              { value: "none", label: "None" },
              { value: "simple", label: "Simple" },
              { value: "compound", label: "Compound" },
            ]}
          />
        </Field>
        <Field label={kind === "borrowed" ? "Borrowed on" : "Lent on"} htmlFor="borrowed" required>
          <Input id="borrowed" type="date" value={borrowed} onChange={(e) => setBorrowed(e.target.value)} required />
        </Field>
        <Field label="Due date" htmlFor="due">
          <Input id="due" type="date" value={due ?? ""} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
          <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} />
        </Field>
      </form>
    </Modal>
  );
}

function RepaymentForm({
  loan,
  onClose,
  onSaved,
}: {
  loan: LoanRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = React.useState("");
  const [interest, setInterest] = React.useState("");
  const [paidDate, setPaidDate] = React.useState(formatDateInput(new Date()));
  const [method, setMethod] = React.useState<PaymentMethod>("upi");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const amountNum = Number(amount || 0);
  const interestNum = Number(interest || 0);
  const principalPortion = Math.max(0, amountNum - interestNum);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await recordLoanRepayment({
      loan_id: loan.id,
      amount: amountNum,
      interest_portion: interestNum || null,
      principal_portion: interest ? principalPortion : null,
      paid_date: paidDate,
      payment_method: method,
      notes: notes || undefined,
    });
    setSaving(false);
    if (res.ok) onSaved();
    else setError(res.error);
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={loan.kind === "borrowed" ? "Record repayment" : "Record recovery"}
      description={`${loan.counterparty_name} · ${formatINR(Number(loan.outstanding))} outstanding`}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="repay-form" loading={saving} disabled={amountNum <= 0 || interestNum > amountNum}>Save payment</Button>
        </>
      }
    >
      <form id="repay-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Amount (₹)" htmlFor="ramount" required>
          <Input id="ramount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Of which interest (₹)" htmlFor="rint" hint="Optional. Splits principal and interest.">
          <Input id="rint" type="number" min="0" step="0.01" value={interest} onChange={(e) => setInterest(e.target.value)} />
        </Field>
        <Field label="Date" htmlFor="rdate" required>
          <Input id="rdate" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} required />
        </Field>
        <Field label="Method" htmlFor="rmethod">
          <Select id="rmethod" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={PAYMENT_OPTIONS} />
        </Field>
        <Field label="Notes" htmlFor="rnotes" className="sm:col-span-2">
          <Input id="rnotes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </Field>
        {interest && interestNum > amountNum ? (
          <p className="text-xs text-destructive sm:col-span-2">Interest cannot exceed the payment amount.</p>
        ) : null}
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Principal portion: {formatINR(principalPortion)}. Repayments reduce the outstanding balance and are excluded from ordinary spending.
        </p>
      </form>
    </Modal>
  );
}
