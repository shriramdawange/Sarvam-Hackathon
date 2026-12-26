"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, ArrowLeftRight, TrendingUp, TrendingDown, HandCoins,
  CalendarClock, Wallet, Target, BarChart3, Sparkles, GraduationCap,
  Settings, LogOut, Menu, Sun, Moon, Monitor, X, Search, ChevronDown,
  Bell, ShieldCheck, CircleHelp, Film,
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

const navItems: NavItem[] = [
  { href: "/overview", label: "Overview", icon: <LayoutDashboard /> },
  { href: "/transactions", label: "Activity", icon: <ArrowLeftRight /> },
  { href: "/income", label: "Income", icon: <TrendingUp /> },
  { href: "/expenses", label: "Expenses", icon: <TrendingDown /> },
  { href: "/loans", label: "Loans", icon: <HandCoins /> },
  { href: "/emis", label: "EMIs & Bills", icon: <CalendarClock /> },
  { href: "/budgets", label: "Budgets", icon: <Wallet /> },
  { href: "/goals", label: "Goals", icon: <Target /> },
  { href: "/analytics", label: "Reports", icon: <BarChart3 /> },
  { href: "/assistant", label: "AI Coach", icon: <Sparkles />, badge: "AI" },
  { href: "/studio", label: "Content Studio", icon: <Film /> },
  { href: "/literacy", label: "Learn", icon: <GraduationCap /> },
  { href: "/settings", label: "Settings", icon: <Settings /> },
];

const topTabs = [
  { href: "/overview", label: "Overview" },
  { href: "/transactions", label: "Activity" },
  { href: "/loans", label: "Manage" },
  { href: "/budgets", label: "Program" },
  { href: "/settings", label: "Account" },
  { href: "/analytics", label: "Reports" },
];

const mobileNav = [
  { href: "/overview", label: "Home", icon: <LayoutDashboard /> },
  { href: "/transactions", label: "Activity", icon: <ArrowLeftRight /> },
  { href: "/budgets", label: "Plan", icon: <Wallet /> },
  { href: "/assistant", label: "AI", icon: <Sparkles /> },
  { href: "/settings", label: "Profile", icon: <Settings /> },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function BrandMark() {
  return (
    <Link href="/overview" className="group flex shrink-0 items-center gap-2.5" aria-label="DARK home">
      <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-primary text-primary-foreground shadow-sm transition-transform group-hover:-rotate-6">
        <svg viewBox="0 0 32 32" fill="none" className="h-6 w-6" aria-hidden="true">
          <path d="M10 5.5v21h5.5a10.5 10.5 0 0 0 0-21H10Z" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[16px] font-bold tracking-[-0.045em]">DARK</span>
        <span className="mt-1 text-[8px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Money, made clear</span>
      </span>
    </Link>
  );
}

export function AppShell({
  children,
  profile,
  email,
  isSuperAdmin = false,
}: {
  children: React.ReactNode;
  profile: Profile | null;
  email: string;
  isSuperAdmin?: boolean;
}) {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  const themeIcon = theme === "dark" ? <Moon /> : theme === "light" ? <Sun /> : <Monitor />;
  const visibleNavItems: NavItem[] = isSuperAdmin
    ? [...navItems, { href: "/admin", label: "Platform admin", icon: <ShieldCheck /> }]
    : navItems;
  const current = visibleNavItems.find((item) => isActive(pathname, item.href));
  const currentLabel = current?.label ?? "Your money";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1760px] items-center gap-4 px-4 sm:px-6 xl:px-8">
          <BrandMark />

          <nav aria-label="Primary navigation" className="ml-4 hidden min-w-0 flex-1 justify-center lg:flex">
            <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border/70 bg-card p-1.5 dark-scroll">
              {topTabs.map((tab) => {
                const active = isActive(pathname, tab.href);
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "shrink-0 rounded-full px-4 py-2 text-[12px] font-medium transition-all",
                      active
                        ? "bg-[#20211f] text-white shadow-sm dark:bg-primary dark:text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden items-center gap-2 rounded-full border border-border/80 bg-card px-3 py-2.5 md:flex md:w-10 md:justify-center lg:w-[42px]">
              <button
                type="button"
                aria-label="Search"
                onClick={() => setSearchOpen((value) => !value)}
                className="flex items-center text-muted-foreground transition-colors hover:text-foreground"
              >
                <Search className="h-[17px] w-[17px]" />
              </button>
              {searchOpen ? (
                <input
                  autoFocus
                  placeholder="Search…"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setSearchOpen(false);
                  }}
                  className="w-40 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                />
              ) : null}
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="Toggle theme" onClick={() => setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark")}>
              {themeIcon}
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Notifications">
              <Bell />
            </Button>
            <Dropdown
              trigger={
                <button className="flex items-center gap-2 rounded-full border border-border/80 bg-card py-1 pl-1 pr-2.5 transition-colors hover:bg-muted/70">
                  <Avatar name={profile?.full_name} size="sm" />
                  <span className="hidden max-w-[125px] flex-col items-start leading-tight sm:flex">
                    <span className="truncate text-[11px] font-semibold">{profile?.full_name ?? "Your account"}</span>
                    <span className="max-w-[125px] truncate text-[9px] text-muted-foreground">{email}</span>
                  </span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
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
            <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu />
            </Button>
          </div>
        </div>
        <div className="border-t border-border/50 px-4 py-2 lg:hidden">
          <div className="mx-auto flex max-w-[1760px] items-center justify-between gap-3">
            <span className="text-[11px] font-semibold text-muted-foreground">{currentLabel}</span>
            <button type="button" onClick={() => setMobileOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[10px] font-medium text-foreground ring-1 ring-border">
              <Menu className="h-3.5 w-3.5" /> All sections
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex min-h-[calc(100vh-76px)] max-w-[1760px]">
        <aside className="sticky top-[76px] hidden h-[calc(100vh-76px)] w-[76px] shrink-0 flex-col items-center border-r border-border/70 bg-card/80 py-5 lg:flex">
          <nav aria-label="Finance sections" className="flex w-full flex-1 flex-col items-center gap-2">
            {visibleNavItems.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex h-11 w-11 items-center justify-center rounded-[15px] transition-all",
                    active
                      ? "bg-[#20211f] text-white shadow-sm dark:bg-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
                  {item.badge ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[8px] font-bold text-white">{item.badge}</span> : null}
                  <span className="pointer-events-none absolute left-[54px] z-50 hidden whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1.5 text-[10px] font-medium text-background shadow-lg group-hover:block">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-4 flex flex-col items-center gap-2 border-t border-border/70 pt-4">
            <button type="button" title="Help" aria-label="Help" className="flex h-10 w-10 items-center justify-center rounded-[14px] text-muted-foreground hover:bg-muted hover:text-foreground">
              <CircleHelp className="h-[18px] w-[18px]" />
            </button>
            <span title="Your financial data is protected" className="flex h-10 w-10 items-center justify-center rounded-[14px] text-success">
              <ShieldCheck className="h-[18px] w-[18px]" />
            </span>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-7 lg:pb-10 xl:px-8">
          {children}
        </main>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-foreground/25 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 right-0 flex w-[min(340px,88vw)] flex-col border-l border-border bg-card p-5 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between">
              <BrandMark />
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X /></Button>
            </div>
            <p className="mb-3 mt-9 text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Your money workspace</p>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link key={item.href} href={item.href} className={cn("flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium", active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                    <span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
                    <span className="flex-1">{item.label}</span>
                    {item.badge ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-bold text-primary">{item.badge}</span> : null}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-4 rounded-xl bg-muted/70 p-3 text-[10px] leading-relaxed text-muted-foreground">
              Your financial data is private. DARK uses your records to power its insights.
            </div>
          </aside>
        </div>
      ) : null}

      <nav aria-label="Mobile bottom navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,.035)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {mobileNav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link key={item.href} href={item.href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[9px] font-medium transition-colors", active ? "text-primary" : "text-muted-foreground")}>
                <span className={cn("flex h-7 w-9 items-center justify-center rounded-full transition-colors", active && "bg-accent")}>
                  <span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
