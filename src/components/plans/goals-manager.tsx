"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, PiggyBank, CheckCircle2, Coins, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FormError } from "@/components/forms/field";
import { useToast } from "@/components/ui/toast";
import {
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
  contributeToGoal,
} from "@/lib/actions/plans";
import { formatINR, formatDateInput } from "@/lib/utils";
import type { SavingsGoal, Priority, GoalStatus } from "@/types/db";

export interface GoalRow {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  remaining: number;
  progress: number;
  targetDate: string | null;
  monthsLeft: number;
  requiredMonthly: number;
  onTrack: boolean;
  status: GoalStatus;
  priority: Priority;
  raw: SavingsGoal;
}

export function GoalsManager({ goals }: { goals: GoalRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SavingsGoal | null>(null);
  const [contributeTo, setContributeTo] = React.useState<GoalRow | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<GoalRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const active = goals.filter((g) => g.status === "active");
  const achieved = goals.filter((g) => g.status === "achieved");
  const others = goals.filter((g) => g.status !== "active" && g.status !== "achieved");
  const totalTarget = active.reduce((a, g) => a + g.targetAmount, 0);
  const totalSaved = active.reduce((a, g) => a + g.savedAmount, 0);

  async function remove() {
    if (!pendingDelete) return;
    setBusy(true);
    const res = await deleteSavingsGoal(pendingDelete.id);
    setBusy(false);
    setPendingDelete(null);
    if (res.ok) {
      toast({ title: "Goal removed", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not remove", description: res.error, variant: "error" });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Active goals</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{active.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Saved toward goals</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-success">{formatINR(totalSaved)}</p>
            <p className="mt-1 text-xs text-muted-foreground">of {formatINR(totalTarget)} targeted</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Achieved</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{achieved.length}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Progress is based on your recorded contributions. Monthly targets are recalculated automatically.</p>
        <Button
          className="shrink-0"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus /> New goal
        </Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="No savings goals yet"
          description="Set a target for an emergency fund, a laptop or a trip, and track it against real contributions."
          action={
            <Button size="sm" onClick={() => setFormOpen(true)}>
              <Plus /> Create goal
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[...active, ...others, ...achieved].map((g) => (
            <li key={g.id}>
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{g.name}</p>
                      <p className="text-xs capitalize text-muted-foreground">
                        {g.priority} priority
                        {g.targetDate ? ` · by ${new Date(g.targetDate).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}` : ""}
                      </p>
                    </div>
                    {g.status === "achieved" ? (
                      <Badge variant="success" className="shrink-0">
                        <CheckCircle2 className="h-3 w-3" /> Achieved
                      </Badge>
                    ) : g.status === "active" && !g.onTrack ? (
                      <Badge variant="warning" className="shrink-0">
                        <AlertTriangle className="h-3 w-3" /> At risk
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="shrink-0 capitalize">{g.status}</Badge>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between tabular-nums">
                      <span className="text-xl font-semibold">{formatINR(g.savedAmount)}</span>
                      <span className="text-xs text-muted-foreground">of {formatINR(g.targetAmount)}</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full transition-all ${g.progress >= 100 ? "bg-success" : "bg-primary"}`}
                        style={{ width: `${g.progress}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {g.progress.toFixed(0)}% · {formatINR(g.remaining)} to go
                      {g.status === "active" && g.monthsLeft > 0
                        ? ` · ${formatINR(g.requiredMonthly)}/mo for ${g.monthsLeft} mo`
                        : ""}
                    </p>
                  </div>

                  <div className="mt-auto flex flex-wrap gap-2">
                    {g.status === "active" ? (
                      <Button size="sm" variant="secondary" onClick={() => setContributeTo(g)}>
                        <Coins /> Add savings
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(g.raw);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setPendingDelete(g)}>
                      <Trash2 /> Remove
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {formOpen ? (
        <GoalForm
          goal={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            toast({ title: editing ? "Goal updated" : "Goal created", variant: "success" });
            router.refresh();
          }}
        />
      ) : null}

      {contributeTo ? (
        <ContributeForm
          goal={contributeTo}
          onClose={() => setContributeTo(null)}
          onSaved={() => {
            setContributeTo(null);
            toast({ title: "Savings added", variant: "success" });
            router.refresh();
          }}
        />
      ) : null}

      <Modal
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={`Remove “${pendingDelete?.name ?? ""}”?`}
        description="Contribution history for this goal is deleted too."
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

function GoalForm({ goal, onClose, onSaved }: { goal: SavingsGoal | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = React.useState(goal?.name ?? "");
  const [target, setTarget] = React.useState(goal ? String(goal.target_amount) : "");
  const [saved, setSaved] = React.useState(goal ? String(goal.saved_amount) : "0");
  const [targetDate, setTargetDate] = React.useState(goal?.target_date ?? "");
  const [priority, setPriority] = React.useState<Priority>(goal?.priority ?? "medium");
  const [status, setStatus] = React.useState<GoalStatus>(goal?.status ?? "active");
  const [notes, setNotes] = React.useState(goal?.notes ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const payload = {
      name,
      target_amount: Number(target),
      saved_amount: Number(saved || 0),
      target_date: targetDate || null,
      priority,
      status,
      notes: notes || undefined,
    };
    const res = goal ? await updateSavingsGoal(goal.id, payload) : await createSavingsGoal(payload);
    setSaving(false);
    if (res.ok) onSaved();
    else setError(res.error);
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={goal ? "Edit goal" : "New savings goal"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="goal-form" loading={saving}>{goal ? "Save" : "Create goal"}</Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Goal name" htmlFor="gname" required className="sm:col-span-2">
          <Input id="gname" value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} placeholder="Emergency fund" />
        </Field>
        <Field label="Target amount (₹)" htmlFor="gtarget" required>
          <Input id="gtarget" type="number" min="1" step="1" value={target} onChange={(e) => setTarget(e.target.value)} required />
        </Field>
        <Field label="Already saved (₹)" htmlFor="gsaved" hint="Contributions you add later are added on top.">
          <Input id="gsaved" type="number" min="0" step="1" value={saved} onChange={(e) => setSaved(e.target.value)} />
        </Field>
        <Field label="Target date" htmlFor="gdate" hint="Optional — used to compute monthly needs.">
          <Input id="gdate" type="date" min={formatDateInput(new Date())} value={targetDate ?? ""} onChange={(e) => setTargetDate(e.target.value)} />
        </Field>
        <Field label="Priority" htmlFor="gprio">
          <Select
            id="gprio"
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            options={[
              { value: "high", label: "High" },
              { value: "medium", label: "Medium" },
              { value: "low", label: "Low" },
            ]}
          />
        </Field>
        {goal ? (
          <Field label="Status" htmlFor="gstatus">
            <Select
              id="gstatus"
              value={status}
              onChange={(e) => setStatus(e.target.value as GoalStatus)}
              options={[
                { value: "active", label: "Active" },
                { value: "paused", label: "Paused" },
                { value: "achieved", label: "Achieved" },
                { value: "cancelled", label: "Cancelled" },
              ]}
            />
          </Field>
        ) : null}
        <Field label="Notes" htmlFor="gnotes" className="sm:col-span-2">
          <Textarea id="gnotes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
        </Field>
      </form>
    </Modal>
  );
}

function ContributeForm({ goal, onClose, onSaved }: { goal: GoalRow; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(formatDateInput(new Date()));
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await contributeToGoal({
      goal_id: goal.id,
      amount: Number(amount),
      contributed_date: date,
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
      title={`Add savings to “${goal.name}”`}
      description={`${formatINR(goal.remaining)} remaining to reach your target.`}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="contrib-form" loading={saving}>Add savings</Button>
        </>
      }
    >
      <form id="contrib-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Amount (₹)" htmlFor="camount" required>
          <Input id="camount" type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Date" htmlFor="cdate" required>
          <Input id="cdate" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Notes" htmlFor="cnotes" className="sm:col-span-2">
          <Input id="cnotes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </Field>
      </form>
    </Modal>
  );
}
