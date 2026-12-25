import { redirect } from "next/navigation";
import { getCurrentUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfile, getAccounts } from "@/lib/data";
import { getConsents } from "@/lib/actions/settings";
import { PageHeader } from "@/components/page-header";
import { SettingsPanel } from "@/components/settings/settings-panel";
import type { ImportBatch } from "@/types/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings & profile" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [profile, accounts, consents] = await Promise.all([
    getProfile(user.id),
    getAccounts(user.id),
    getConsents(),
  ]);

  const supabase = await createSupabaseServerClient();
  const { data: batches } = await supabase
    .from("import_batches")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader title="Settings & profile" description="Your profile, accounts, data controls and privacy preferences." />
      <SettingsPanel
        email={user.email ?? ""}
        profile={{
          full_name: profile?.full_name ?? "",
          monthly_budget: profile?.monthly_budget ?? null,
          locale: profile?.locale ?? "en",
        }}
        accounts={accounts}
        consents={consents}
        imports={(batches as ImportBatch[]) ?? []}
      />
    </div>
  );
}
