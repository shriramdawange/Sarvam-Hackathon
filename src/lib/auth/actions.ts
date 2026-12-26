"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { config } from "@/lib/config";
import { safeRedirectPath } from "@/lib/security/redirects";
import { writeAuditLog } from "@/lib/usage/ledger";

function redirectUrl(path: string) {
  const base = config.app.url.replace(/\/$/, "");
  return `${base}${path}`;
}

function safeAuthErrorMessage(raw: string, fallback: string): string {
  const message = raw.toLowerCase();
  if (message.includes("invalid login credentials")) return "Email or password is incorrect.";
  if (message.includes("email not confirmed")) return "Confirm your email first, then sign in.";
  if (message.includes("already registered")) return "An account with this email already exists.";
  if (message.includes("password")) return "Choose a stronger password and try again.";
  if (message.includes("rate limit") || message.includes("too many requests")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return fallback;
}

export async function signUpWithEmail(prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();

  if (!email || !password) {
    return { error: "Email and password are required." } as const;
  }
  if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    return { error: "Password must be at least 8 characters and include a letter and a number." } as const;
  }
  if (fullName.length > 120) return { error: "Name must be 120 characters or fewer." } as const;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectUrl("/auth/callback"),
      data: { full_name: fullName },
    },
  });

  if (error) return { error: safeAuthErrorMessage(error.message, "We couldn’t create your account right now. Please try again.") } as const;
  if (data.user) {
    await writeAuditLog(data.user.id, { eventType: "auth.account.created" }).catch(() => undefined);
  }

  return { ok: true, message: "Account created. Check your inbox to confirm your email." } as const;
}

export async function signInWithEmail(prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/overview");

  if (!email || !password) return { error: "Email and password are required." } as const;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: safeAuthErrorMessage(error.message, "We couldn’t sign you in. Please check your details and try again.") } as const;
  if (data.user) {
    await writeAuditLog(data.user.id, { eventType: "auth.session.created" }).catch(() => undefined);
  }

  redirect(safeRedirectPath(next));
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    await writeAuditLog(data.user.id, { eventType: "auth.session.ended" }).catch(() => undefined);
  }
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
  if (error) return { error: safeAuthErrorMessage(error.message, "We couldn’t send a password reset email right now. Please try again later.") } as const;
  return { ok: true, message: "If the email is registered, a reset link is on its way." } as const;
}

export async function confirmPasswordReset(prevState: unknown, formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    return { error: "Password must be at least 8 characters and include a letter and a number." } as const;
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: safeAuthErrorMessage(error.message, "We couldn’t update your password right now. Please try again.") } as const;
  redirect("/overview");
}
