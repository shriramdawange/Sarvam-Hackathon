"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, CalendarClock, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { Field, FormError } from "@/components/forms/field";
import { useToast } from "@/components/ui/toast";
import { createEmi, updateEmi, deleteEmi, createRecurringPayment, updateRecurringPayment, deleteRecurringPayment } from "@/lib/actions/plans";
import { formatINR, formatDateInput } from "@/lib/utils";
import { normaliseToMonthly } from "@/lib/finance";
import type { EmiSchedule, RecurringPayment, Frequency, EmiType, ScheduleStatus } from "@/types/db";

const EMI_TYPE_LABELS: Record<EmiType, string> = {
  personal_loan: "Personal loan",
  home_loan: "Home loan",
  vehicle_loan: "Vehicle loan",
  education_loan: "Education loan",
  credit_card: "Credit card",
  rent: "Rent",
  subscription: "Subscription",
  utility: "Utility",
  insurance: "Insurance",
  other: "Other",
};

const FREQ_OPTIONS: { value: Frequency; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "once", label: "One-time" },
];

const STATUS_OPTIONS: { value: ScheduleStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

function dueLabel(date: string | null) {
  if (!date) return "No due date";
  const d = new Date(date);
  const days = Math.round((d.getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  const human = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  if (days < 0) return `Overdue · ${human}`;
  if (days === 0) return `Due today`;
  return `Due in ${days} day${days === 1 ? "" : "s"} · ${human}`;
}

interface ObligationsManagerProps {
  emis: EmiSchedule[];
  recurring: RecurringPayment[];
  loans: { id: string; counterparty_name: string; kind: string }[];
}

export function ObligationsManager({ emis, recurring, loans }: ObligationsManagerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = React.useState<"emi" | "recurring">("emi");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<EmiSchedule | RecurringPayment | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<{ kind: "emi" | "recurring"; id: string; name: string } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const monthlyEmi = emis
    .filter((e) => e.status === "active")
    .reduce((a, e) => a + normaliseToMonthly(Number(e.amount), e.frequency), 0);
  const monthlyBills = recurring
    .filter((r) => r.status === "active")
    .reduce((a, r) => a + normaliseToMonthly(Number(r.amount), r.frequency), 0);

  async function remove() {
    if (!pendingDelete) return;
    setBusy(true);
    const res =
      pendingDelete.kind === "emi" ? await deleteEmi(pendingDelete.id) : await deleteRecurringPayment(pendingDelete.id);
    setBusy(false);
    setPendingDelete(null);
    if (res.ok) {
      toast({ title: "Removed", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not remove", description: res.error, variant: "error" });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Monthly EMIs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(monthlyEmi)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Monthly bills</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(monthlyBills)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total commitments</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-warning">{formatINR(monthlyEmi + monthlyBills)}</p>
            <p className="mt-1 text-xs text-muted-foreground">Normalised to a monthly equivalent</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          tabs={[
            { value: "emi", label: `EMIs (${emis.length})` },
            { value: "recurring", label: `Bills & subscriptions (${recurring.length})` },
          ]}
          value={tab}
          onChange={(v) => setTab(v as "emi" | "recurring")}
        />
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus /> {tab === "emi" ? "Add EMI" : "Add bill"}
        </Button>
      </div>

      {tab === "emi" ? (
        emis.length === 0 ? (
          <EmptyState icon={<CalendarClock className="h-6 w-6" />} title="No EMIs" description="Add loan EMIs to see your monthly commitment and upcoming dues." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {emis.map((e) => (
              <ObligationCard
                key={e.id}
                name={e.name}
                subtitle={EMI_TYPE_LABELS[e.type]}
                amount={Number(e.amount)}
                frequency={e.frequency}
                status={e.status}
                due={e.next_due_date}
                autopay={e.autopay}
                linked={loans.find((l) => l.id === e.loan_id)?.counterparty_name ?? null}
                onEdit={() => {
                  setEditing(e);
                  setFormOpen(true);
                }}
                onDelete={() => setPendingDelete({ kind: "emi", id: e.id, name: e.name })}
              />
            ))}
          </ul>
        )
      ) : recurring.length === 0 ? (
        <EmptyState icon={<Repeat className="h-6 w-6" />} title="No recurring bills" description="Track rent, subscriptions and utilities so they show up in your plan." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {recurring.map((r) => (
            <ObligationCard
              key={r.id}
              name={r.name}
              subtitle={r.category ?? "Recurring bill"}
              amount={Number(r.amount)}
              frequency={r.frequency}
              status={r.status}
              due={r.next_due_date}
              autopay={r.autopay}
              linked={null}
              onEdit={() => {
                setEditing(r);
                setFormOpen(true);
              }}
              onDelete={() => setPendingDelete({ kind: "recurring", id: r.id, name: r.name })}
            />
          ))}
        </ul>
      )}

      {formOpen ? (
        <ObligationForm
          kind={tab}
          item={editing}
          loans={loans}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            toast({ title: editing ? "Updated" : "Added", variant: "success" });
            router.refresh();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={`Remove “${pendingDelete?.name ?? ""}”?`}
        description="Future reminders stop. Past transactions remain in your ledger."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>Cancel</Button>
            <Button variant="destructive" loading={busy} onClick={remove}>Remove</Button>
          </>
        }
      >
        <span />
      </Modal>
    </div>
  );
}

function ObligationCard(props: {
  name: string;
  subtitle: string;
  amount: number;
  frequency: Frequency;
  status: ScheduleStatus;
  due: string | null;
  autopay: boolean;
  linked: string | null;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const overdue = props.due && props.status === "active" && new Date(props.due) < new Date(new Date().setHours(0, 0, 0, 0));
  return (
    <li>
      <Card className="h-full">
        <CardContent className="flex h-full flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-semibold">{props.name}</p>
              <p className="text-xs text-muted-foreground">
                {props.subtitle}
                {props.linked ? ` · ${props.linked}` : ""}
              </p>
            </div>
            <Badge variant={props.status === "active" ? "success" : "secondary"} className="shrink-0 capitalize">
              {props.status}
            </Badge>
          </div>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xl font-semibold tabular-nums">{formatINR(props.amount)}</p>
              <p className="text-xs capitalize text-muted-foreground">
                {props.frequency === "once" ? "One-time" : props.frequency}
                {props.autopay ? " · autopay" : ""}
              </p>
            </div>
            <p className={overdue ? "text-right text-xs font-medium text-destructive" : "text-right text-xs text-muted-foreground"}>
              {dueLabel(props.due)}
            </p>
          </div>
          <div className="mt-auto flex gap-2 pt-1">
            <Button size="sm" variant="ghost" onClick={props.onEdit}>
              <Pencil /> Edit
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={props.onDelete}>
              <Trash2 /> Remove
            </Button>
          </div>
        </CardContent>
      </Card>
    </li>
  );
}

function ObligationForm({
  kind,
  item,
  loans,
  onClose,
  onSaved,
}: {
  kind: "emi" | "recurring";
  item: EmiSchedule | RecurringPayment | null;
  loans: { id: string; counterparty_name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEmi = kind === "emi";
  const emi = isEmi ? (item as EmiSchedule | null) : null;
  const rec = !isEmi ? (item as RecurringPayment | null) : null;

  const [name, setName] = React.useState(item?.name ?? "");
  const [type, setType] = React.useState<EmiType>(emi?.type ?? "personal_loan");
  const [category, setCategory] = React.useState(rec?.category ?? "");
  const [amount, setAmount] = React.useState(item ? String(item.amount) : "");
  const [frequency, setFrequency] = React.useState<Frequency>(item?.frequency ?? "monthly");
  const [startDate, setStartDate] = React.useState(emi?.start_date ?? formatDateInput(new Date()));
  const [endDate, setEndDate] = React.useState(emi?.end_date ?? "");
  const [nextDue, setNextDue] = React.useState(item?.next_due_date ?? "");
  const [dayOfMonth, setDayOfMonth] = React.useState(item?.day_of_month ? String(item.day_of_month) : "");
  const [autopay, setAutopay] = React.useState(item?.autopay ?? false);
  const [status, setStatus] = React.useState<ScheduleStatus>(item?.status ?? "active");
  const [loanId, setLoanId] = React.useState(emi?.loan_id ?? "");
  const [notes, setNotes] = React.useState(item?.notes ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const common = {
      name,
      amount: Number(amount),
      frequency,
      next_due_date: nextDue || null,
      day_of_month: dayOfMonth ? Number(dayOfMonth) : null,
      autopay,
      status,
      notes: notes || undefined,
    };
    let res;
    if (isEmi) {
      const payload = {
        ...common,
        type,
        loan_id: loanId || null,
        start_date: startDate,
        end_date: endDate || null,
      };
      res = item ? await updateEmi(item.id, payload) : await createEmi(payload);
    } else {
      const payload = { ...common, category: category || undefined, last_paid_date: rec?.last_paid_date ?? null };
      res = item ? await updateRecurringPayment(item.id, payload) : await createRecurringPayment(payload);
    }
    setSaving(false);
    if (res.ok) onSaved();
    else setError(res.error);
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={item ? "Edit" : isEmi ? "New EMI" : "New recurring bill"}
      description="Used for your monthly commitments and upcoming-due reminders."
      size="lg"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="obligation-form" loading={saving}>{item ? "Save" : "Add"}</Button>
        </>
      }
    >
      <form id="obligation-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Name" htmlFor="oname" required className="sm:col-span-2">
          <Input id="oname" value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} placeholder={isEmi ? "HDFC car loan" : "Netflix"} />
        </Field>
        {isEmi ? (
          <Field label="Type" htmlFor="otype">
            <Select
              id="otype"
              value={type}
              onChange={(e) => setType(e.target.value as EmiType)}
              options={Object.entries(EMI_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </Field>
        ) : (
          <Field label="Category" htmlFor="ocat">
            <Input id="ocat" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={120} placeholder="Subscriptions" />
          </Field>
        )}
        <Field label={isEmi ? "EMI amount (₹)" : "Amount (₹)"} htmlFor="oamount" required>
          <Input id="oamount" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Frequency" htmlFor="ofreq">
          <Select id="ofreq" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)} options={FREQ_OPTIONS} />
        </Field>
        {isEmi ? (
          <>
            <Field label="Start date" htmlFor="ostart" required>
              <Input id="ostart" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </Field>
            <Field label="End date" htmlFor="oend" hint="Leave empty if open-ended.">
              <Input id="oend" type="date" value={endDate ?? ""} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
            <Field label="Linked loan (optional)" htmlFor="oloan" className="sm:col-span-2">
              <Select
                id="oloan"
                value={loanId ?? ""}
                onChange={(e) => setLoanId(e.target.value)}
                placeholder="Not linked"
                options={loans.map((l) => ({ value: l.id, label: l.counterparty_name }))}
              />
            </Field>
          </>
        ) : null}
        <Field label="Next due date" htmlFor="onext">
          <Input id="onext" type="date" value={nextDue ?? ""} onChange={(e) => setNextDue(e.target.value)} />
        </Field>
        <Field label="Day of month" htmlFor="oday" hint="1–31, optional">
          <Input id="oday" type="number" min="1" max="31" value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} />
        </Field>
        <Field label="Status" htmlFor="ostatus">
          <Select id="ostatus" value={status} onChange={(e) => setStatus(e.target.value as ScheduleStatus)} options={STATUS_OPTIONS} />
        </Field>
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div>
            <p className="text-sm font-medium">Autopay</p>
            <p className="text-xs text-muted-foreground">Set if your bank debits this automatically.</p>
          </div>
          <Switch checked={autopay} onCheckedChange={setAutopay} aria-label="Autopay" />
        </div>
        <Field label="Notes" htmlFor="onotes" className="sm:col-span-2">
          <Input id="onotes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </Field>
      </form>
    </Modal>
  );
}
