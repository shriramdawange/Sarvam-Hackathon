"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ArrowLeftRight,
  TrendingUp,
  TrendingDown,
  HandCoins,
  CalendarClock,
  Wallet,
  Target,
  BarChart3,
  Sparkles,
  GraduationCap,
  Settings,
  LogOut,
  Menu,
  Sun,
  Moon,
  Monitor,
  X,
  Search,
  ChevronDown,
  Bell,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { useTheme } from "@/components/theme-provider";
import { signOut } from "@/lib/auth/actions";
import type { Profile } from "@/types/db";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    title: "Overview",
    items: [{ href: "/overview", label: "Dashboard", icon: <LayoutDashboard /> }],
  },
  {
    title: "Money",
    items: [
      { href: "/transactions", label: "Transactions", icon: <ArrowLeftRight /> },
      { href: "/income", label: "Income", icon: <TrendingUp /> },
      { href: "/expenses", label: "Expenses", icon: <TrendingDown /> },
    ],
  },
  {
    title: "Obligations",
    items: [
      { href: "/loans", label: "Loans & Lending", icon: <HandCoins /> },
      { href: "/emis", label: "EMIs & Bills", icon: <CalendarClock /> },
      { href: "/budgets", label: "Budgets", icon: <Wallet /> },
      { href: "/goals", label: "Financial Goals", icon: <Target /> },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { href: "/analytics", label: "Analytics", icon: <BarChart3 /> },
      { href: "/assistant", label: "AI Assistant", icon: <Sparkles />, badge: "AI" },
      { href: "/literacy", label: "Financial Literacy", icon: <GraduationCap /> },
    ],
  },
  {
    title: "Account",
    items: [{ href: "/settings", label: "Settings", icon: <Settings /> }],
  },
];

const bottomNav: NavItem[] = [
  { href: "/overview", label: "Home", icon: <LayoutDashboard /> },
  { href: "/transactions", label: "Activity", icon: <ArrowLeftRight /> },
  { href: "/budgets", label: "Plan", icon: <Wallet /> },
  { href: "/assistant", label: "AI", icon: <Sparkles /> },
  { href: "/settings", label: "Profile", icon: <Settings /> },
];

function Logo() {
  return (
    <Link href="/overview" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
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
    </Link>
  );
}

export function AppShell({
  children,
  profile,
  email,
}: {
  children: React.ReactNode;
  profile: Profile | null;
  email: string;
}) {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const themeIcon =
    theme === "dark" ? <Moon /> : theme === "light" ? <Sun /> : <Monitor />;

  const nav = (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4 scrollbar-thin">
      {navSections.map((section) => (
        <div key={section.title}>
          <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/50">
            {section.title}
          </p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <span className="shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge ? (
                      <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const sidebarFooter = (
    <div className="border-t border-sidebar-border px-3 py-3">
      <div className="flex items-start gap-2 rounded-lg bg-sidebar-accent/60 p-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        <p className="text-[11px] leading-relaxed text-sidebar-foreground/70">
          Data is isolated per account with Row Level Security. AI figures come only from your
          records.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar lg:flex">
        <div className="flex h-16 items-center px-5">
          <Logo />
        </div>
        {nav}
        {sidebarFooter}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar shadow-2xl animate-fade-in">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <X />
              </Button>
            </div>
            {nav}
            {sidebarFooter}
          </aside>
        </div>
      ) : null}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </Button>

          <div className="hidden items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground md:flex md:w-72">
            <Search className="h-4 w-4" />
            <input
              placeholder="Search transactions, goals…"
              className="w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded border border-border bg-background px-1.5 text-[10px]">⌘K</kbd>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Toggle theme"
              onClick={() => setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark")}
            >
              {themeIcon}
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Notifications">
              <Bell />
            </Button>
            <Dropdown
              trigger={
                <button className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-muted">
                  <Avatar name={profile?.full_name} size="sm" />
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              }
            >
              <div className="mb-1 px-3 py-2">
                <p className="truncate text-sm font-medium">{profile?.full_name ?? "Account"}</p>
                <p className="truncate text-xs text-muted-foreground">{email}</p>
              </div>
              <DropdownItem onSelect={() => (window.location.href = "/settings")}>
                <Settings className="h-4 w-4" /> Settings
              </DropdownItem>
              <DropdownItem onSelect={() => signOut()} destructive>
                <LogOut className="h-4 w-4" /> Sign out
              </DropdownItem>
            </Dropdown>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 lg:pb-10">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-5">
          {bottomNav.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className="[&>svg]:h-5 [&>svg]:w-5">{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
