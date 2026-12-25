import { redirect } from "next/navigation";
import { getCurrentUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { isPlatformSuperAdmin } from "@/lib/auth/admin";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "Platform administration" };

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
    </section>
  );
}

export default async function PlatformAdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isPlatformSuperAdmin(user)) redirect("/overview");

  const supabase = await createSupabaseServerClient();
  const [profiles, usage, audit] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("ai_usage_events")
      .select("id, user_id, action, provider, model, input_tokens, output_tokens, status, latency_ms, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("platform_audit_logs")
      .select("id, actor_user_id, event_type, resource_type, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const ready = !profiles.error && !usage.error && !audit.error;
  const usageRows = usage.data ?? [];
  const totalInput = usageRows.reduce((sum, row) => sum + (row.input_tokens ?? 0), 0);
  const totalOutput = usageRows.reduce((sum, row) => sum + (row.output_tokens ?? 0), 0);
  const failed = usageRows.filter((row) => row.status === "failed").length;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Platform administration"
        description="Operational visibility for authorized platform administrators. Customer financial records are intentionally excluded."
      />

      {!ready ? (
        <div role="status" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <p className="font-semibold">Platform foundation migration is not ready.</p>
          <p className="mt-1 text-muted-foreground">
            Apply the versioned platform-readiness migration in the designated company Supabase project before using these controls.
            This screen does not create projects or apply migrations.
          </p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Registered profiles" value={profiles.count?.toLocaleString("en-IN") ?? "—"} hint="Profile records visible to this administrator" />
        <Metric label="Recent AI/API events" value={usageRows.length.toLocaleString("en-IN")} hint="Latest 50 request events" />
        <Metric label="Tokens in recent events" value={(totalInput + totalOutput).toLocaleString("en-IN")} hint={`${totalInput.toLocaleString("en-IN")} input · ${totalOutput.toLocaleString("en-IN")} output`} />
        <Metric label="Failed AI/API events" value={failed.toLocaleString("en-IN")} hint="Within the latest 50 usage events" />
      </div>

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Recent usage</h2>
          <p className="mt-1 text-xs text-muted-foreground">Request metadata, provider and token consumption. No questions or transaction data are shown.</p>
        </div>
        {usageRows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Provider / model</th>
                  <th className="px-5 py-3 text-right font-medium">Input</th>
                  <th className="px-5 py-3 text-right font-medium">Output</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Time</th>
                </tr>
              </thead>
              <tbody>
                {usageRows.map((row) => (
                  <tr key={row.id} className="border-t border-border/70">
                    <td className="px-5 py-3 font-medium">{row.action.replaceAll("_", " ")}</td>
                    <td className="px-5 py-3 text-muted-foreground">{row.provider}{row.model ? ` · ${row.model}` : ""}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.input_tokens.toLocaleString("en-IN")}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.output_tokens.toLocaleString("en-IN")}</td>
                    <td className="px-5 py-3">{row.status}</td>
                    <td className="px-5 py-3 text-muted-foreground">{new Date(row.created_at).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-muted-foreground">No usage events have been recorded yet.</p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Latest user profiles</h2>
          <p className="mt-1 text-xs text-muted-foreground">Minimal account directory only; no access to customer financial records.</p>
        </div>
        {profiles.data?.length ? (
          <div className="divide-y divide-border/70">
            {profiles.data.map((profile) => (
              <div key={profile.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{profile.full_name || "Name not provided"}</p>
                  <p className="truncate font-mono text-[10px] text-muted-foreground">{profile.id}</p>
                </div>
                <time className="shrink-0 text-[11px] text-muted-foreground" dateTime={profile.created_at}>
                  {new Date(profile.created_at).toLocaleDateString("en-IN")}
                </time>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-muted-foreground">No profile records found.</p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Audit trail</h2>
          <p className="mt-1 text-xs text-muted-foreground">Append-only security and operational events.</p>
        </div>
        {audit.data?.length ? (
          <div className="divide-y divide-border/70">
            {audit.data.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-medium">{row.event_type}</p>
                  <p className="text-[10px] text-muted-foreground">{row.resource_type ?? "Platform"} · {row.actor_user_id}</p>
                </div>
                <time className="text-[11px] text-muted-foreground" dateTime={row.created_at}>
                  {new Date(row.created_at).toLocaleString("en-IN")}
                </time>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-muted-foreground">No audit events have been recorded yet.</p>
        )}
      </section>
    </div>
  );
}
