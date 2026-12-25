"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const WATCHED_TABLES = [
  "transactions",
  "financial_accounts",
  "loans",
  "loan_repayments",
  "emi_schedules",
  "recurring_payments",
  "budgets",
  "savings_goals",
  "goal_contributions",
] as const;

/**
 * Keeps the web dashboard in step with the Flutter companion: when rows change anywhere
 * (web or mobile), Realtime notifies this tab and the server components are re-rendered.
 * Realtime applies RLS, so only this user's rows trigger a refresh.
 */
export function RealtimeSync({ userId }: { userId: string }) {
  const router = useRouter();

  React.useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let timer: ReturnType<typeof setTimeout> | null = null;

    // Debounce bursts (for example a CSV import writing hundreds of rows).
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };

    const channel = supabase.channel(`sync-${userId}`);
    for (const table of WATCHED_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` },
        schedule,
      );
    }
    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [router, userId]);

  return null;
}
