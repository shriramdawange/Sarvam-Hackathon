import { redirect } from "next/navigation";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { RealtimeSync } from "@/components/realtime-sync";
import { ServiceUnavailable } from "@/components/setup-required";
import { isSupabaseConfigured } from "@/lib/config";
import type { Profile } from "@/types/db";
import { isPlatformSuperAdmin } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) return <ServiceUnavailable />;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createSupabaseServerClient();
  let profile: Profile | null = null;
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  profile = data;

  return (
    <AppShell
      profile={profile}
      email={user.email ?? ""}
      isSuperAdmin={isPlatformSuperAdmin(user)}
    >
      <RealtimeSync userId={user.id} />
      {children}
    </AppShell>
  );
}
