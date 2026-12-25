import Link from "next/link";
import {
  ArrowRight,
  Sparkles,
  HandCoins,
  Target,
  BarChart3,
  Mic,
  ShieldCheck,
  Languages,
  Receipt,
  FileSpreadsheet,
  MessageSquare,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { config } from "@/lib/config";

const differentiators = [
  {
    icon: <HandCoins className="h-5 w-5" />,
    title: "Unified financial identity",
    body: "Income, expenses, accounts, borrowing, lending, EMIs and goals in one place — never double-counted.",
  },
  {
    icon: <Sparkles className="h-5 w-5" />,
    title: "AI financial intelligence",
    body: "Sarvam 105B reasons over your real records through deterministic backend tools. No invented numbers.",
  },
  {
    icon: <Target className="h-5 w-5" />,
    title: "Goal intelligence",
    body: "Continuously checks whether you are on track and how much to save each month.",
  },
  {
    icon: <BarChart3 className="h-5 w-5" />,
    title: "Purchase affordability",
    body: "Compare a cash purchase against an EMI scenario before you commit.",
  },
  {
    icon: <Languages className="h-5 w-5" />,
    title: "Multilingual companion",
    body: "English, Hindi and Marathi with voice input and spoken answers.",
  },
  {
    icon: <ShieldCheck className="h-5 w-5" />,
    title: "Private by design",
    body: "Row Level Security isolates every account. Keys never leave the server.",
  },
];

const modules = [
  ["Financial Command Center", "Income, expenses, cash flow, balances, savings rate and obligations."],
  ["Income & Expenses", "Manual entry, categorisation, search, filters and recurring flags."],
  ["Loans & Lending", "Borrowings and receivables with repayment history and dues."],
  ["EMIs & Bills", "Upcoming calendar, overdue indicators and monthly commitments."],
  ["Budgets & Goals", "Category limits, goal progress and required contributions."],
  ["AI Companion", "Answers grounded in your data, with guarded write actions."],
];

const sources = [
  { icon: <Receipt className="h-4 w-4" />, label: "Manual entry" },
  { icon: <FileSpreadsheet className="h-4 w-4" />, label: "CSV statements" },
  { icon: <FileSpreadsheet className="h-4 w-4" />, label: "Excel statements" },
  { icon: <MessageSquare className="h-4 w-4" />, label: "SMS alerts" },
  { icon: <Mail className="h-4 w-4" />, label: "Email text" },
  { icon: <Mic className="h-4 w-4" />, label: "Voice input" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
                <path
                  d="M12 3v18M7 7.5c0-1.4 2.2-2.5 5-2.5s5 1.1 5 2.5-2.2 2.5-5 2.5-5 1.1-5 2.5S9.2 15 12 15s5 1.1 5 2.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-semibold tracking-tight">PaisaSense</span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-primary">AI</span>
            </span>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#modules" className="hover:text-foreground">Modules</a>
            <a href="#sources" className="hover:text-foreground">Data sources</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_0%,hsl(var(--primary)/0.12),transparent)]"
        />
        <div className="container relative py-20 sm:py-28">
          <div className="mx-auto max-w-3xl text-center">
            <Badge variant="default" className="mb-4">Built on Supabase · Sarvam AI</Badge>
            <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
              One platform for your{" "}
              <span className="text-primary">entire financial life</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg">
              Income, expenses, borrowing, lending, EMIs, budgets and goals — unified, visualised
              and explained by an AI companion that only ever reads your real records.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/register">
                <Button size="lg">
                  Start tracking free <ArrowRight />
                </Button>
              </Link>
              <Link href="/login">
                <Button size="lg" variant="outline">
                  Sign in
                </Button>
              </Link>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              One account works on the web dashboard and the Flutter mobile app.
            </p>
          </div>

          {/* Mock dashboard preview */}
          <div className="mx-auto mt-14 max-w-5xl">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
              <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
                <span className="ml-3 text-xs text-muted-foreground">
                  {config.app.name} — Financial Command Center
                </span>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Total income", "₹1,84,200", "+12.4%"],
                  ["Expenses", "₹1,12,840", "-3.1%"],
                  ["Net cash flow", "₹71,360", "+28.6%"],
                  ["Savings rate", "38.7%", "Healthy"],
                ].map(([label, value, delta]) => (
                  <div key={label} className="rounded-xl border border-border bg-background p-4">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
                    <p className="mt-1 text-xs text-success">{delta}</p>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 px-4 pb-4 lg:grid-cols-3">
                <div className="rounded-xl border border-border bg-background p-4 lg:col-span-2">
                  <p className="mb-3 text-xs font-medium text-muted-foreground">Income vs expenses</p>
                  <div className="flex h-32 items-end gap-2">
                    {[40, 62, 55, 78, 66, 90, 72, 84, 60, 95, 70, 88].map((h, i) => (
                      <div key={i} className="flex flex-1 items-end gap-1">
                        <div
                          className="flex-1 rounded-t bg-primary/80"
                          style={{ height: `${h * 0.7}%` }}
                        />
                        <div
                          className="flex-1 rounded-t bg-destructive/60"
                          style={{ height: `${h * 0.5}%` }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="mb-3 text-xs font-medium text-muted-foreground">Spending mix</p>
                  <div className="flex h-32 items-center justify-center">
                    <div className="grid w-full grid-cols-2 gap-2">
                      {[
                        ["Food", "28%"],
                        ["Rent", "24%"],
                        ["Transport", "12%"],
                        ["Shopping", "18%"],
                      ].map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-muted/60 p-2">
                          <p className="text-[10px] text-muted-foreground">{k}</p>
                          <p className="text-sm font-semibold">{v}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">
              Illustrative preview — your dashboard is computed only from your own records.
            </p>
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-border bg-muted/30 py-16">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Five reasons it is not another expense tracker</h2>
            <p className="mt-3 text-muted-foreground">
              Built for Indian households: INR formatting, UPI and cash, loans, EMIs, and goals that
              actually get checked.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {differentiators.map((d) => (
              <Card key={d.title} className="transition-all hover:-translate-y-0.5 hover:shadow-md">
                <CardContent className="p-5">
                  <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    {d.icon}
                  </span>
                  <h3 className="font-semibold">{d.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{d.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="modules" className="py-16">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Everything a household needs</h2>
            <p className="mt-3 text-muted-foreground">
              Eight modules that talk to each other through one set of financial rules.
            </p>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map(([title, body], i) => (
              <div
                key={title}
                className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/30"
              >
                <span className="text-xs font-semibold text-primary">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-2 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="sources" className="border-t border-border bg-muted/30 py-16">
        <div className="container">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">
                Bring records in from wherever they live
              </h2>
              <p className="mt-3 leading-relaxed text-muted-foreground">
                Manual entry, CSV and Excel statements, pasted SMS alerts and email text. Every
                import shows a preview first and is deduplicated with stable fingerprints.
              </p>
              <ul className="mt-6 flex flex-wrap gap-2">
                {sources.map((s) => (
                  <li
                    key={s.label}
                    className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm"
                  >
                    <span className="text-primary">{s.icon}</span>
                    {s.label}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                We never ask for banking passwords, OTPs or UPI PINs, and we never scrape payment
                apps. RBI SMS-alert rules mean not every transaction produces an SMS, so statement
                import remains the reliable path.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <div className="space-y-2 font-mono text-xs">
                <p className="text-muted-foreground"># pasted SMS alert</p>
                <p className="rounded-lg bg-muted/60 p-3">
                  HDFC Bank: Rs.1,250.00 debited from A/c XX1234 on 24-Dec-26 at UPI-SWIGGY.
                  Avl bal Rs.8,420.55
                </p>
                <div className="flex items-center gap-2 pt-1 text-primary">
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span className="font-sans text-xs font-medium">Parsed &amp; previewed</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                  {[
                    ["Type", "Expense"],
                    ["Amount", "₹1,250.00"],
                    ["Date", "24 Dec 2026"],
                    ["Method", "UPI"],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-border p-2">
                      <p className="text-[10px] text-muted-foreground">{k}</p>
                      <p className="font-sans text-xs font-semibold">{v}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="container">
          <Card className="border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card">
            <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
              <h2 className="max-w-2xl text-balance text-3xl font-semibold tracking-tight">
                Understand where your money comes from, where it goes, and what to do next.
              </h2>
              <Link href="/register">
                <Button size="lg">
                  Create your free account <ArrowRight />
                </Button>
              </Link>
              <p className="text-xs text-muted-foreground">
                Educational budgeting assistance — not regulated financial, investment or credit
                advice.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      <footer className="border-t border-border py-8">
        <div className="container flex flex-col items-center justify-between gap-3 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} {config.app.name}. All rights reserved.</p>
          <p>
            Powered by Supabase &amp; Sarvam AI · INR native · Made for India
          </p>
        </div>
      </footer>
    </div>
  );
}
