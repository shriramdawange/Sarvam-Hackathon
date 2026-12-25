"use client";

import * as React from "react";
import Link from "next/link";
import { useActionState } from "react";
import { Mail, Lock, User, ArrowRight, Check } from "lucide-react";
import { signUpWithEmail } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const passwordChecks = [
  { id: "len", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { id: "num", label: "Contains a number", test: (p: string) => /\d/.test(p) },
  { id: "mix", label: "Letters and numbers", test: (p: string) => /[a-zA-Z]/.test(p) && /\d/.test(p) },
];

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState(signUpWithEmail, null);
  const [password, setPassword] = React.useState("");

  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
          <p className="text-sm text-muted-foreground">
            One account works across the web dashboard and the mobile app.
          </p>
        </div>

        {state?.error ? (
          <Alert variant="destructive" className="mt-5">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}
        {state?.ok ? (
          <Alert variant="success" className="mt-5">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        <form action={formAction} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="full_name">Full name</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="full_name" name="full_name" placeholder="Asha Verma" className="pl-9" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <ul className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-3">
              {passwordChecks.map((c) => {
                const ok = c.test(password);
                return (
                  <li
                    key={c.id}
                    className={`flex items-center gap-1 text-[11px] ${ok ? "text-success" : "text-muted-foreground"}`}
                  >
                    <Check className="h-3 w-3" />
                    {c.label}
                  </li>
                );
              })}
            </ul>
          </div>

          <Button type="submit" className="w-full" size="lg" loading={pending}>
            Create account <ArrowRight />
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
          By creating an account you agree to use PaisaSense AI for educational budgeting assistance.
          It does not provide regulated financial, investment or credit advice.
        </p>
      </div>
    </div>
  );
}
