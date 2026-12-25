import { GraduationCap, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Financial literacy" };

const lessons = [
  {
    id: "emergency",
    tag: "Foundations",
    title: "Build an emergency fund first",
    body:
      "Keep 3 to 6 months of essential expenses in a liquid, low-risk account before taking on new investment risk. Essentials are rent, food, utilities, EMIs and insurance. Use the Savings goals page to track the target.",
  },
  {
    id: "emi",
    tag: "Borrowing",
    title: "Flat rate vs reducing balance",
    body:
      "Many consumer loans quote a flat rate, which looks lower than the reducing-balance rate actually charged on the outstanding amount. Ask the lender for the reducing-balance (effective) annual rate and compare offers on that number.",
  },
  {
    id: "cc",
    tag: "Credit",
    title: "The minimum-due trap",
    body:
      "Paying only the minimum due on a credit card lets interest compound on the unpaid balance. Clearing the full statement amount each month avoids interest entirely. Treat card balances as debt, not as extra income.",
  },
  {
    id: "affordability",
    tag: "Decisions",
    title: "Before a big purchase: cash, EMI, or wait",
    body:
      "Compare three options: pay in cash, take an EMI, or save for it. The EMI option costs interest and reduces future flexibility. Use the AI assistant's affordability check to see how a purchase fits your recorded income and spending.",
  },
  {
    id: "budget",
    tag: "Habits",
    title: "Use the 50 / 30 / 20 frame as a starting point",
    body:
      "A common guideline splits take-home pay into needs (about 50%), wants (about 30%) and savings or debt repayment (about 20%). Your own split depends on your city, family and goals. Compare your analytics page against this frame and adjust.",
  },
  {
    id: "insurance",
    tag: "Protection",
    title: "Insurance is not an investment",
    body:
      "Term life and health cover protect income and savings from shocks. Endowment or mixed products that bundle cover with returns often deliver less of both. Review existing policies alongside your EMIs and recurring bills.",
  },
  {
    id: "fraud",
    tag: "Safety",
    title: "Protect your money from scams",
    body:
      "Your bank or UPI provider will never ask for your PIN, OTP or password. Do not share them on calls, chats or forms. Report unauthorised transactions to your bank immediately through its official app or helpline.",
  },
  {
    id: "records",
    tag: "Habits",
    title: "Reconcile monthly",
    body:
      "Once a month, compare the closing balance in your bank app with your recorded accounts. Differences usually point to a missing transaction, a duplicate import or an unrecorded transfer. Fixing them early keeps every chart in this app trustworthy.",
  },
];

export default function LiteracyPage() {
  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Financial literacy"
        description="Short, practical lessons on borrowing, saving and protecting your money."
      />

      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="flex items-start gap-3 p-4">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            These lessons are educational. They are not personalised investment, tax, legal or credit advice. For decisions
            involving large sums, consult a SEBI-registered adviser, a qualified tax professional, or your lender directly.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {lessons.map((l) => (
          <Card key={l.id}>
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <GraduationCap className="h-4 w-4" />
                </span>
                <Badge variant="secondary">{l.tag}</Badge>
              </div>
              <h2 className="font-semibold">{l.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{l.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
