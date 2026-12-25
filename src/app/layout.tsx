import type { Metadata, Viewport } from "next";
import "./globals.css";
import { config } from "@/lib/config";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: {
    default: "CHIRKUT — Your Personal Financial Companion",
    template: `%s · CHIRKUT`,
  },
  description:
    "CHIRKUT brings your income, spending, accounts, borrowing, EMIs and savings goals together to help you understand your money and make smarter decisions.",
  keywords: [
    "CHIRKUT", "personal finance", "budget", "expense tracker India",
    "UPI", "EMI", "savings goals", "financial intelligence", "Sarvam AI",
  ],
  authors: [{ name: "CHIRKUT" }],
  openGraph: {
    title: "CHIRKUT — Your Personal Financial Companion",
    description: "Understand your money. Decide smarter. Live better.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f2" },
    { media: "(prefers-color-scheme: dark)", color: "#191715" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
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
