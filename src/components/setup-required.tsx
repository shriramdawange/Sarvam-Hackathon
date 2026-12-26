import Link from "next/link";
import { ArrowLeft, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Calm, customer-facing fallback for a temporarily unavailable service.
 * Technical configuration details stay in private server logs and deployment docs.
 */
export function ServiceUnavailable() {
  return (
    <section
      role="status"
      aria-live="polite"
      className="mx-auto flex w-full max-w-xl flex-col items-center rounded-2xl border border-border bg-card px-6 py-10 text-center shadow-sm sm:px-10"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Clock3 className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="mt-5 text-xl font-semibold tracking-tight">We’ll be right back</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        DARK is temporarily unavailable. Please try again shortly.
      </p>
      <Link href="/" className="mt-6">
        <Button variant="outline">
          <ArrowLeft />
          Back to home
        </Button>
      </Link>
    </section>
  );
}
