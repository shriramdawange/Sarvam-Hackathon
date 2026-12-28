import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./globals.css";
import { config } from "@/lib/config";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: {
    default: `${config.app.name} — Unified Personal Finance Intelligence`,
    template: `%s · ${config.app.name}`,
  },
  description:
    "PaisaSense AI unifies income, expenses, borrowing, lending, EMIs, budgets and goals into one intelligent financial picture, powered by Sarvam AI.",
  keywords: [
    "personal finance",
    "budget",
    "expense tracker India",
    "UPI",
    "EMI",
    "savings goals",
    "AI financial assistant",
    "Sarvam AI",
  ],
  authors: [{ name: "PaisaSense AI" }],
  openGraph: {
    title: `${config.app.name} — Unified Personal Finance Intelligence`,
    description:
      "One platform for income, expenses, loans, EMIs, goals and AI-powered financial decisions.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f14" },
  ],
  width: "device-width",
  initialScale: 1,
};

/**
 * Per-request rendering. The Content-Security-Policy nonce set in src/middleware.ts must be
 * applied to Next.js's script tags. Statically prerendered HTML cannot receive a request nonce,
 * so every page opts into dynamic rendering here.
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
