"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Trash2, Plus, Pencil, Landmark, ShieldCheck, LogOut, FileClock, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Modal } from "@/components/ui/modal";
import { Field, FormError } from "@/components/forms/field";
import { useToast } from "@/components/ui/toast";
import { updateProfile, setConsent } from "@/lib/actions/settings";
import { createAccount, updateAccount, deleteAccount } from "@/lib/actions/accounts";
import { exportTransactions, deleteAllUserData } from "@/lib/actions/imports";
import { signOut } from "@/lib/auth/actions";
import { ACCOUNT_DELETE_CONFIRMATION } from "@/lib/account/delete-account";
import { formatINR, downloadBlob } from "@/lib/utils";
import type { FinancialAccount, UserConsent, ImportBatch, AccountType } from "@/types/db";

interface SettingsPanelProps {
  email: string;
  profile: { full_name: string; monthly_budget: number | null; locale: string };
  accounts: FinancialAccount[];
  consents: UserConsent[];
  imports: ImportBatch[];
}

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: "bank", label: "Bank account" },
  { value: "cash", label: "Cash" },
  { value: "wallet", label: "Wallet" },
  { value: "credit_card", label: "Credit card" },
  { value: "investment", label: "Investment" },
  { value: "loan", label: "Loan account" },
  { value: "other", label: "Other" },
];

/** Consent scopes the app actually enforces or records. Each change is stored with a timestamp. */
const CONSENT_ITEMS = [
  {
    scope: "statement_import",
    title: "Statement imports",
    body: "Allow CSV and Excel files you upload to be parsed and saved as transactions.",
  },
  {
    scope: "sms_alerts",
    title: "Pasted SMS alerts",
    body: "Allow text you paste from bank SMS alerts to be parsed. The app never reads your messages on its own.",
  },
  {
    scope: "email_alerts",
    title: "Pasted email alerts",
    body: "Allow text you paste from bank email alerts to be parsed. Nothing is read from your inbox.",
  },
] as const;

export function SettingsPanel({ email, profile, accounts, consents, imports }: SettingsPanelProps) {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <ProfileCard email={email} profile={profile} />
      <AccountsCard accounts={accounts} />
      <ConsentCard consents={consents} />
      <DataCard />
      <ImportsCard imports={imports} />
      <SessionCard />
      <DeleteAccountCard />
    </div>
  );
}

function ProfileCard({ email, profile }: { email: string; profile: SettingsPanelProps["profile"] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = React.useState(profile.full_name);
  const [budget, setBudget] = React.useState(profile.monthly_budget ? String(profile.monthly_budget) : "");
  const [locale, setLocale] = React.useState(profile.locale);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await updateProfile({
      full_name: name,
      monthly_budget: budget ? Number(budget) : null,
      locale,
    });
    setSaving(false);
    if (res.ok) {
      toast({ title: "Profile saved", variant: "success" });
      router.refresh();
    } else setError(res.error);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profile</CardTitle>
        <CardDescription>Used to personalise greetings and the AI companion. Currency is INR.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <FormError message={error} />
          <Field label="Email" htmlFor="pemail" className="sm:col-span-2">
            <Input id="pemail" value={email} disabled readOnly />
          </Field>
          <Field label="Full name" htmlFor="pname">
            <Input id="pname" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Monthly budget (₹)" htmlFor="pbudget" hint="Optional. Used as a household spending target.">
            <Input id="pbudget" type="number" min="0" step="100" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          <Field label="Language" htmlFor="plocale" hint="Assistant replies follow this when supported.">
            <Select
              id="plocale"
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              options={[
                { value: "en", label: "English" },
                { value: "hi", label: "हिन्दी (Hindi)" },
                { value: "mr", label: "मराठी (Marathi)" },
              ]}
            />
          </Field>
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" loading={saving}>Save profile</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const EMPTY_ACCOUNT = { name: "", type: "bank" as AccountType, institution: "", last4: "", balance: "0" };

function AccountsCard({ accounts }: { accounts: FinancialAccount[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = React.useState<FinancialAccount | "new" | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<FinancialAccount | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function remove() {
    if (!pendingDelete) return;
    setBusy(true);
    const res = await deleteAccount(pendingDelete.id);
    setBusy(false);
    setPendingDelete(null);
    if (res.ok) {
      toast({ title: "Account removed", description: "Transactions stay in your ledger without an account.", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not remove", description: res.error, variant: "error" });
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">Accounts</CardTitle>
          <CardDescription>Banks, wallets and cards you record transactions against.</CardDescription>
        </div>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus /> Add
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {accounts.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            No accounts yet. Add your bank or wallet to track balances.
          </p>
        ) : null}
        {accounts.map((a) => (
          <div key={a.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Landmark className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {a.name}
                {a.account_number_last4 ? <span className="text-muted-foreground"> ••{a.account_number_last4}</span> : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}
                {a.institution ? ` · ${a.institution}` : ""}
                {!a.is_active ? " · inactive" : ""}
              </p>
            </div>
            <p className="shrink-0 tabular-nums text-sm font-medium">{formatINR(Number(a.balance))}</p>
            <Button size="icon-sm" variant="ghost" aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)}>
              <Pencil />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Remove ${a.name}`} onClick={() => setPendingDelete(a)}>
              <Trash2 className="text-destructive" />
            </Button>
          </div>
        ))}
      </CardContent>

      {editing ? <AccountForm account={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast({ title: "Account saved", variant: "success" }); router.refresh(); }} /> : null}

      <Modal
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={`Remove ${pendingDelete?.name ?? "account"}?`}
        description="Linked transactions are kept and shown without an account."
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
    </Card>
  );
}

function AccountForm({
  account,
  onClose,
  onSaved,
}: {
  account: FinancialAccount | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState(account?.name ?? EMPTY_ACCOUNT.name);
  const [type, setType] = React.useState<AccountType>(account?.type ?? EMPTY_ACCOUNT.type);
  const [institution, setInstitution] = React.useState(account?.institution ?? "");
  const [last4, setLast4] = React.useState(account?.account_number_last4 ?? "");
  const [balance, setBalance] = React.useState(account ? String(account.balance) : "0");
  const [active, setActive] = React.useState(account?.is_active ?? true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      name,
      type,
      institution: institution || undefined,
      account_number_last4: last4 || undefined,
      balance: Number(balance || 0),
      is_active: active,
    };
    const res = account ? await updateAccount(account.id, payload) : await createAccount(payload);
    setSaving(false);
    if (res.ok) onSaved();
    else setError(res.error);
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={account ? "Edit account" : "Add account"}
      description="Only the last four digits are stored."
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="account-form" loading={saving}>Save account</Button>
        </>
      }
    >
      <form id="account-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormError message={error} />
        <Field label="Name" htmlFor="aname" required>
          <Input id="aname" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="HDFC Salary A/c" />
        </Field>
        <Field label="Type" htmlFor="atype">
          <Select id="atype" value={type} onChange={(e) => setType(e.target.value as AccountType)} options={ACCOUNT_TYPES} />
        </Field>
        <Field label="Institution" htmlFor="ainst">
          <Input id="ainst" value={institution} onChange={(e) => setInstitution(e.target.value)} maxLength={160} />
        </Field>
        <Field label="Last 4 digits" htmlFor="alast4">
          <Input id="alast4" inputMode="numeric" maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </Field>
        <Field label="Current balance (₹)" htmlFor="abal" hint="Your balance as of today, from your bank app.">
          <Input id="abal" type="number" step="0.01" value={balance} onChange={(e) => setBalance(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <p className="text-sm font-medium">Active</p>
          <Switch checked={active} onCheckedChange={setActive} aria-label="Active" />
        </div>
      </form>
    </Modal>
  );
}

function ConsentCard({ consents }: { consents: UserConsent[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = React.useState<string | null>(null);
  const map = new Map(consents.map((c) => [c.scope, c]));

  async function toggle(scope: string, granted: boolean) {
    setPending(scope);
    const res = await setConsent("web", scope as "statement_import", granted);
    setPending(null);
    if (res.ok) {
      toast({ title: granted ? "Consent granted" : "Consent withdrawn", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not update", description: res.error, variant: "error" });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" /> Privacy & consent
        </CardTitle>
        <CardDescription>
          Every choice is recorded with a timestamp and can be withdrawn at any time. We never request banking passwords, OTPs or UPI PINs.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {CONSENT_ITEMS.map((item) => {
          const record = map.get(item.scope);
          const granted = Boolean(record?.granted);
          return (
            <div key={item.scope} className="flex items-start gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.body}</p>
                {record?.granted_at && granted ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Granted {new Date(record.granted_at).toLocaleDateString("en-IN")}
                  </p>
                ) : null}
              </div>
              <Switch
                checked={granted}
                disabled={pending === item.scope}
                onCheckedChange={(v) => toggle(item.scope, v)}
                aria-label={item.title}
              />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function DataCard() {
  const { toast } = useToast();
  const [exporting, setExporting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);
  const router = useRouter();

  async function exportCsv() {
    setExporting(true);
    const res = await exportTransactions();
    setExporting(false);
    if (res.ok) {
      downloadBlob(res.csv, res.filename, "text/csv;charset=utf-8");
      toast({ title: "Export ready", description: res.filename, variant: "success" });
    } else toast({ title: "Export failed", description: res.error, variant: "error" });
  }

  async function wipe() {
    setDeleting(true);
    const res = await deleteAllUserData();
    setDeleting(false);
    if (res.ok) {
      setDeleteOpen(false);
      toast({ title: "Your data was deleted", variant: "success" });
      router.refresh();
    } else toast({ title: "Could not delete", description: res.error, variant: "error" });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Your data</CardTitle>
        <CardDescription>Export everything you have recorded, or permanently erase it.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Export transactions (CSV)</p>
            <p className="text-xs text-muted-foreground">A portable copy of every transaction in your ledger.</p>
          </div>
          <Button variant="outline" size="sm" onClick={exportCsv} loading={exporting}>
            <Download /> Export CSV
          </Button>
        </div>
        <div className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-destructive">Delete all my financial data</p>
            <p className="text-xs text-muted-foreground">Removes transactions, loans, goals, budgets, imports and AI history. Your login stays active.</p>
          </div>
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 /> Delete data
          </Button>
        </div>
      </CardContent>

      <Modal
        open={deleteOpen}
        onOpenChange={(o) => {
          setDeleteOpen(o);
          if (!o) setConfirm("");
        }}
        title="Delete all financial data?"
        description="This cannot be undone. Export a CSV first if you want a copy."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={confirm !== "DELETE"} loading={deleting} onClick={wipe}>
              Delete everything
            </Button>
          </>
        }
      >
        <Field label='Type "DELETE" to confirm' htmlFor="confirm-delete">
          <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </Field>
      </Modal>
    </Card>
  );
}

function DeleteAccountCard() {
  const [open, setOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState("");
  const [deleting, setDeleting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const { toast } = useToast();

  async function removeAccount() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ confirm }),
      });
      if (res.ok) {
        toast({ title: "Your account was deleted", variant: "success" });
        window.location.assign("/login?deleted=1");
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "Account deletion failed. Please try again.");
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-destructive">
          <UserX className="h-4 w-4" /> Delete account
        </CardTitle>
        <CardDescription>
          Permanently removes your login and every record linked to it. This cannot be undone.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
          <Trash2 /> Delete my account
        </Button>
      </CardContent>

      <Modal
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setConfirm("");
            setError(null);
          }
        }}
        title="Delete your account?"
        description="Your sign-in and all of your financial data will be erased. Export a CSV first if you want a copy."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={confirm !== ACCOUNT_DELETE_CONFIRMATION}
              loading={deleting}
              onClick={removeAccount}
            >
              Delete account
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`Type "${ACCOUNT_DELETE_CONFIRMATION}" to confirm`} htmlFor="confirm-delete-account">
            <Input
              id="confirm-delete-account"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
            />
          </Field>
          <FormError message={error} />
        </div>
      </Modal>
    </Card>
  );
}

function ImportsCard({ imports }: { imports: ImportBatch[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileClock className="h-4 w-4 text-primary" /> Recent imports
        </CardTitle>
        <CardDescription>Every import is recorded with counts of inserted, duplicate and skipped rows.</CardDescription>
      </CardHeader>
      <CardContent>
        {imports.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            No imports yet. Use “Import” on the dashboard to add a statement.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {imports.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <Badge variant="outline" className="uppercase">{b.source_type}</Badge>
                <span className="min-w-0 flex-1 truncate">{b.file_name ?? "Pasted text"}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {b.inserted_count} added · {b.duplicate_count} duplicate · {b.skipped_count} skipped
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(b.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SessionCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Session</CardTitle>
        <CardDescription>Signing out ends this browser session. Your data stays in your account.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={signOut}>
          <Button variant="outline" type="submit">
            <LogOut /> Sign out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
