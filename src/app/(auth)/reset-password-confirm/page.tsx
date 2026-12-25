"use client";

import { useActionState } from "react";
import { Lock, ArrowRight } from "lucide-react";
import { confirmPasswordReset } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function ResetPasswordConfirmPage() {
  const [state, formAction, pending] = useActionState(confirmPasswordReset, null);

  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">Use at least 8 characters.</p>
        </div>

        {state?.error ? (
          <Alert variant="destructive" className="mt-5">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}

        <form action={formAction} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="password">New password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                placeholder="••••••••"
                className="pl-9"
              />
            </div>
          </div>
          <Button type="submit" className="w-full" size="lg" loading={pending}>
            Update password <ArrowRight />
          </Button>
        </form>
      </div>
    </div>
  );
}
