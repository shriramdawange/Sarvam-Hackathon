"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { config } from "@/lib/config";

function redirectUrl(path: string) {
  const base = config.app.url.replace(/\/$/, "");
  return `${base}${path}`;
}

export async function signUpWithEmail(prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();

  if (!email || !password) {
    return { error: "Email and password are required." } as const;
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." } as const;
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectUrl("/auth/callback"),
      data: { full_name: fullName },
    },
  });

  if (error) return { error: error.message } as const;

  return { ok: true, message: "Account created. Check your inbox to confirm your email." } as const;
}

export async function signInWithEmail(prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/overview");

  if (!email || !password) return { error: "Email and password are required." } as const;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message } as const;

  redirect(safeNext(next));
}

function safeNext(next: string): string {
  if (!next.startsWith("/")) return "/overview";
  if (next.startsWith("//")) return "/overview";
  return next;
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter your account email." } as const;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: redirectUrl("/reset-password-confirm"),
  });
  if (error) return { error: error.message } as const;
  return { ok: true, message: "If the email is registered, a reset link is on its way." } as const;
}

export async function confirmPasswordReset(prevState: unknown, formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Password must be at least 8 characters." } as const;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message } as const;
  redirect("/overview");
}
