"use client";

import * as React from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { UploadCloud, FileSpreadsheet, FileText, MessageSquare, Mail, AlertTriangle, Check } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { cn, formatINR } from "@/lib/utils";
import {
  confirmImport,
  previewImportRows,
  previewTextImport,
  type ImportPreview,
} from "@/lib/actions/imports";
import type { ParsedRow } from "@/lib/imports/engine";

type SourceTab = "csv" | "xlsx" | "sms" | "email";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
}

export function ImportDialog({ open, onOpenChange, onImported }: ImportDialogProps) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<SourceTab>("csv");
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [loading, setLoading] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const maxMb = 10;

  function reset() {
    setPreview(null);
    setSelected(new Set());
    setFileName(null);
    setText("");
    setLoading(false);
    setImporting(false);
  }

  function close() {
    reset();
    onOpenChange(false);
  }

  async function handleFile(file: File) {
    if (file.size > maxMb * 1024 * 1024) {
      toast({ title: "File too large", description: `Maximum size is ${maxMb} MB.`, variant: "error" });
      return;
    }
    setLoading(true);
    setPreview(null);
    setFileName(file.name);

    try {
      if (file.name.toLowerCase().endsWith(".csv") || tab === "csv") {
        const content = await file.text();
        const result = Papa.parse<Record<string, string>>(content, {
          header: true,
          skipEmptyLines: true,
        });
        const res = await previewImportRows(result.data, "csv");
        applyPreview(res);
      } else {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
        const normalised = rows.map((r) =>
          Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? "")])),
        );
        const res = await previewImportRows(normalised, "xlsx");
        applyPreview(res);
      }
    } catch (err) {
      toast({ title: "Could not read file", description: (err as Error).message, variant: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function handleTextPreview() {
    setLoading(true);
    try {
      const res = await previewTextImport(text, tab === "sms" ? "sms" : "email");
      applyPreview(res);
    } finally {
      setLoading(false);
    }
  }

  function applyPreview(res: ImportPreview) {
    setPreview(res);
    if (res.error) {
      toast({ title: "Nothing to import", description: res.error, variant: "warning" });
      return;
    }
    setSelected(new Set(res.unique.map((_, i) => i)));
  }

  function toggle(index: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function handleConfirm() {
    if (!preview) return;
    setImporting(true);
    const rows = preview.unique.filter((_, i) => selected.has(i));
    const source = tab === "xlsx" ? "xlsx" : tab === "csv" ? "csv" : tab === "sms" ? "sms" : "email";
    const res = await confirmImport(rows, source as "csv" | "xlsx" | "sms" | "email");
    setImporting(false);

    if (!res.ok) {
      toast({ title: "Import failed", description: res.error, variant: "error" });
      return;
    }
    toast({
      title: "Import complete",
      description: `${res.inserted} transaction${res.inserted === 1 ? "" : "s"} added to your records.`,
      variant: "success",
    });
    onImported?.();
    close();
  }

  const rows = preview?.unique ?? [];
  const duplicateCount = preview?.duplicates.length ?? 0;

  return (
    <Modal
      open={open}
      onOpenChange={close}
      title="Import transactions"
      description="Preview first — nothing is saved until you approve. Duplicates are detected automatically."
      size="lg"
      footer={
        preview && rows.length > 0 ? (
          <>
            <span className="mr-auto text-xs text-muted-foreground">
              {selected.size} of {rows.length} selected
            </span>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} loading={importing}>
              Import {selected.size} transaction{selected.size === 1 ? "" : "s"}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <Tabs
          tabs={[
            { value: "csv", label: "CSV" },
            { value: "xlsx", label: "Excel" },
            { value: "sms", label: "SMS text" },
            { value: "email", label: "Email text" },
          ]}
          value={tab}
          onChange={(v) => {
            setTab(v as SourceTab);
            setPreview(null);
            setFileName(null);
          }}
        />

        {tab === "csv" || tab === "xlsx" ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 px-6 py-10 text-center"
          >
            <UploadCloud className="h-8 w-8 text-primary" />
            <p className="text-sm font-medium">
              Drag a {tab === "csv" ? "CSV" : "Excel"} statement here, or
            </p>
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              Browse files
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept={tab === "csv" ? ".csv,text/csv" : ".xlsx,.xls"}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
                e.target.value = "";
              }}
            />
            <p className="text-[11px] text-muted-foreground">
              Max {maxMb} MB. Common bank statement headers are auto-detected.
            </p>
            {fileName ? (
              <Badge variant="info" className="mt-1">
                <FileSpreadsheet className="h-3 w-3" /> {fileName}
              </Badge>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <Textarea
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                tab === "sms"
                  ? "Paste bank SMS alerts here, e.g.\nHDFC Bank: Rs.1,250.00 debited from A/c XX1234 on 24-Dec-26 at UPI-MSWIGGY. Avl bal Rs.8,420.55"
                  : "Paste order or transaction email text here…"
              }
            />
            <Button variant="outline" onClick={handleTextPreview} loading={loading}>
              {tab === "sms" ? <MessageSquare /> : <Mail />} Parse text
            </Button>
          </div>
        )}

        {loading ? <Progress value={45} /> : null}

        {preview && !preview.error ? (
          <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="success">
                <Check className="h-3 w-3" /> {preview.unique.length} new
              </Badge>
              {duplicateCount > 0 ? (
                <Badge variant="warning">
                  <AlertTriangle className="h-3 w-3" /> {duplicateCount} duplicate
                  {duplicateCount === 1 ? "" : "s"} skipped
                </Badge>
              ) : null}
              <span className="ml-auto text-xs text-muted-foreground">
                {preview.total} rows detected
              </span>
            </div>

            <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1 scrollbar-thin">
              {rows.map((row: ParsedRow, i: number) => {
                const checked = selected.has(i);
                return (
                  <li key={`${row.raw}-${i}`}>
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 transition-colors",
                        checked
                          ? "border-primary/40 bg-primary/5"
                          : "border-border bg-card opacity-60",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(i)}
                        className="mt-1 h-4 w-4 accent-primary"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-medium">
                            {row.merchant || row.description || "Transaction"}
                          </p>
                          <span
                            className={cn(
                              "tabular-nums text-sm font-semibold",
                              row.type === "income" ? "text-success" : "text-foreground",
                            )}
                          >
                            {row.type === "income" ? "+" : "−"}
                            {formatINR(row.amount)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {new Date(row.transaction_date).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}{" "}
                          · {row.type}
                          {row.payment_method ? ` · ${row.payment_method}` : ""}
                          {row.category_hint ? ` · ${row.category_hint}` : ""}
                        </p>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {preview?.error && !loading ? (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
            <FileText className="mt-0.5 h-4 w-4 shrink-0" />
            {preview.error}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
