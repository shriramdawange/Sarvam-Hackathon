import Link from "next/link";
import { config, isSupabaseConfigured } from "@/lib/config";
import { ServiceUnavailable } from "@/components/setup-required";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent"
      />
      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2">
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
          <span className="text-lg font-semibold tracking-tight">{config.app.name}</span>
        </Link>
        <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground">
          Sign in
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-12">
        {isSupabaseConfigured() ? children : <ServiceUnavailable />}
      </main>
      <footer className="relative z-10 px-6 pb-6 text-center text-xs text-muted-foreground">
        Educational budgeting assistance — not regulated financial, investment or credit advice.
      </footer>
    </div>
  );
}
