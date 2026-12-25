import { AlertTriangle } from "lucide-react";
import { missingPublicEnv } from "@/lib/config";

/**
 * Shown instead of a crash when the Supabase connection is not configured.
 * Lists only variable names, never values.
 */
export function SetupRequired() {
  const missing = missingPublicEnv();
  return (
    <div className="mx-auto mt-16 max-w-xl rounded-2xl border bg-card p-6 shadow-sm">
      <div className="flex items-center gap-2 text-amber-600">
        <AlertTriangle className="h-5 w-5" aria-hidden />
        <h1 className="text-lg font-semibold">Connect Supabase to continue</h1>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        PaisaSense stores everything in your Supabase project. Set these variables in <code>.env.local</code>{" "}
        (or your hosting provider), restart the server, and apply the migrations in{" "}
        <code>supabase/migrations</code>.
      </p>
      <ul className="mt-4 list-inside list-disc text-sm">
        {missing.map((name) => (
          <li key={name}>
            <code>{name}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}
