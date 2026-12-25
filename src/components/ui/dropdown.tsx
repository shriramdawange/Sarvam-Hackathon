"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface DropdownProps {
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: "start" | "end";
  className?: string;
}

export function Dropdown({ trigger, children, align = "end", className }: DropdownProps) {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!mounted) return <div ref={ref}>{trigger}</div>;

  return (
    <div ref={ref} className="relative inline-block">
      <div onClick={() => setOpen((v) => !v)}>{trigger}</div>
      {open
        ? createPortal(
            <div
              className={cn(
                "fixed inset-0 z-40",
                align === "end" ? "origin-top-right" : "origin-top-left",
              )}
              onClick={() => setOpen(false)}
            >
              <div
                className={cn(
                  "absolute right-0 z-50 mt-2 min-w-[12rem] overflow-hidden rounded-xl border border-border bg-popover p-1 shadow-xl animate-fade-in",
                  align === "start" && "left-0 right-auto",
                  className,
                )}
                style={{ position: "absolute", top: "100%" }}
                onClick={(e) => e.stopPropagation()}
              >
                {children}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export function DropdownItem({
  children,
  onSelect,
  destructive,
  className,
}: {
  children: React.ReactNode;
  onSelect?: () => void;
  destructive?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
        destructive && "text-destructive hover:bg-destructive/10",
        className,
      )}
    >
      {children}
    </button>
  );
}
