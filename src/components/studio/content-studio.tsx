"use client";

import * as React from "react";
import { Film, Loader2, Upload, Download, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

const LANGUAGES = [
  ["hi-IN", "Hindi"], ["mr-IN", "Marathi"], ["ta-IN", "Tamil"],
  ["te-IN", "Telugu"], ["bn-IN", "Bengali"], ["kn-IN", "Kannada"],
  ["ml-IN", "Malayalam"], ["gu-IN", "Gujarati"], ["pa-IN", "Punjabi"],
  ["or-IN", "Odia"], ["en-IN", "English"],
] as const;

interface JobStatus {
  status?: string;
  progress?: number;
  current_step?: string;
  current_step_label?: string;
  error_message?: string;
  exports?: unknown;
}

export function ContentStudio() {
  const { toast } = useToast();
  const [file, setFile] = React.useState<File | null>(null);
  const [sourceLanguage, setSourceLanguage] = React.useState("auto");
  const [targets, setTargets] = React.useState<string[]>(["hi-IN", "mr-IN"]);
  const [statusToken, setStatusToken] = React.useState<string | null>(null);
  const [jobId, setJobId] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<JobStatus | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [voiceCloneConsent, setVoiceCloneConsent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [translationText, setTranslationText] = React.useState("");
  const [translationSource, setTranslationSource] = React.useState("en-IN");
  const [translationTarget, setTranslationTarget] = React.useState("mr-IN");
  const [translationResult, setTranslationResult] = React.useState("");
  const [translating, setTranslating] = React.useState(false);

  React.useEffect(() => {
    if (!statusToken) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const response = await fetch("/api/content-studio/dubbing/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ statusToken }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not check dubbing status");
        if (cancelled) return;
        setStatus(data);
        const terminalJob = ["completed", "failed", "partial_failure", "deleted"].includes(String(data.status));
        const jobExports = Array.isArray(data.exports) ? data.exports as { status?: string }[] : [];
        const exportsSettled = jobExports.length > 0 && jobExports.every((item) => ["completed", "failed"].includes(String(item.status)));
        if (!terminalJob || (data.status === "completed" && !exportsSettled)) {
          timer = setTimeout(poll, 15000);
        }
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [statusToken]);

  function toggleTarget(code: string) {
    setTargets((current) =>
      current.includes(code)
        ? current.filter((value) => value !== code)
        : current.length < 3 ? [...current, code] : current,
    );
  }

  async function translateCopy() {
    if (!translationText.trim()) return;
    setTranslating(true);
    setTranslationResult("");
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: translationText,
          sourceLanguage: translationSource,
          targetLanguage: translationTarget,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Translation failed");
      setTranslationResult(String(data.translation ?? ""));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTranslating(false);
    }
  }

  async function startDubbing(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || targets.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    setStatusToken(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("sourceLanguage", sourceLanguage);
      form.append("targetLanguages", JSON.stringify(targets));
      form.append("voiceCloneConsent", String(voiceCloneConsent));
      const response = await fetch("/api/content-studio/dubbing", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not start dubbing");
      setJobId(data.jobId);
      setStatusToken(data.statusToken);
      setStatus({ status: data.status ?? "queued" });
      toast({ title: "Dubbing job started", variant: "success", description: "You can keep this page open to follow its progress." });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const exports = Array.isArray(status?.exports)
    ? status.exports as { status?: string; target_language?: string; export_type?: string; is_stale?: boolean; download_url?: string }[]
    : [];

  return (
    <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Film /></span>
          <div>
            <h2 className="font-semibold">Multilingual dubbing</h2>
            <p className="mt-1 text-sm text-muted-foreground">Create Hindi, Marathi and other Indian-language versions of financial explainers and product demos.</p>
          </div>
        </div>
        <form onSubmit={startDubbing} className="space-y-4">
          <label className="block space-y-2">
            <span className="text-sm font-medium">Audio or video file</span>
            <span className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-muted/30 p-4 text-sm hover:border-primary/50">
              <Upload className="h-5 w-5 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{file?.name ?? "Choose a media file"}</span>
                <span className="block text-xs text-muted-foreground">MP4, MOV, MKV, WebM, WAV, MP3 or M4A · up to 50 MB here</span>
              </span>
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/x-matroska,video/webm,audio/wav,audio/mpeg,audio/mp4,audio/x-m4a"
                className="sr-only"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </span>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-medium">Source language</span>
            <select value={sourceLanguage} onChange={(event) => setSourceLanguage(event.target.value)} className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm">
              <option value="auto">Auto detect</option>
              {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Target languages (up to 3)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {LANGUAGES.filter(([code]) => code !== "en-IN").map(([code, label]) => (
                <label key={code} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <input type="checkbox" checked={targets.includes(code)} onChange={() => toggleTarget(code)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
            <input
              type="checkbox"
              checked={voiceCloneConsent}
              onChange={(event) => setVoiceCloneConsent(event.target.checked)}
              className="mt-0.5"
            />
            <span>I have the speaker&apos;s permission or other rights needed to clone this voice for dubbing.</span>
          </label>

          <Button type="submit" disabled={!file || targets.length === 0 || busy || !voiceCloneConsent} className="w-full">
            {busy ? <Loader2 className="animate-spin" /> : <Film />}
            Start dubbing
          </Button>
          <p className="text-xs text-muted-foreground">Voice cloning starts only after you confirm permission. Your selected media is processed to create the requested output; choose files you are authorized to use.</p>
        </form>
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold">Job status</h2>
          <p className="mt-1 text-sm text-muted-foreground">Jobs are processed asynchronously by Sarvam.</p>
        </div>
        {!jobId ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Your latest dubbing job will appear here.
          </div>
        ) : (
          <div className="space-y-3">
            <p className="break-all font-mono text-xs text-muted-foreground">Job {jobId}</p>
            <div className="flex items-center gap-2 text-sm font-medium">
              {status?.status === "completed" || status?.status === "partially_completed"
                ? <CheckCircle2 className="h-4 w-4 text-success" />
                : status?.status === "failed" || status?.status === "rejected"
                  ? <AlertCircle className="h-4 w-4 text-destructive" />
                  : <Loader2 className="h-4 w-4 animate-spin text-primary" />}
              {(status?.status ?? "queued").replace(/_/g, " ")}
            </div>
            {typeof status?.progress === "number" ? (
              <div className="space-y-1">
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(0, Math.min(100, status.progress))}%` }} /></div>
                <p className="text-xs text-muted-foreground">{status.progress}% · {status.current_step_label ?? status.current_step ?? "Processing"}</p>
              </div>
            ) : null}
            {status?.error_message ? <p className="text-sm text-destructive">{status.error_message}</p> : null}
            {exports.filter((item) => item.status === "completed" && !item.is_stale && typeof item.download_url === "string" && item.download_url.startsWith("https://")).map((item) => (
              <a key={item.download_url} href={item.download_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm hover:bg-muted">
                <Download className="h-4 w-4" /> {item.target_language ?? "Output"} · {item.export_type ?? "Download"}
              </a>
            ))}
          </div>
        )}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </Card>

      <Card className="space-y-4 p-5 sm:p-6 xl:col-span-2">
        <div>
          <h2 className="font-semibold">Translate financial content</h2>
          <p className="mt-1 text-sm text-muted-foreground">Use Mayura to localize an explanation, alert or educational snippet for Indian-language readers.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <label className="space-y-1 text-sm">
            <span className="font-medium">From</span>
            <select value={translationSource} onChange={(event) => setTranslationSource(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3">
              {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">To</span>
            <select value={translationTarget} onChange={(event) => setTranslationTarget(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3">
              {LANGUAGES.filter(([code]) => code !== translationSource).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <div className="flex items-end">
            <Button type="button" onClick={translateCopy} disabled={!translationText.trim() || translating} className="w-full md:w-auto">
              {translating ? <Loader2 className="animate-spin" /> : null}
              Translate with Mayura
            </Button>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium">Original text</span>
            <textarea value={translationText} onChange={(event) => setTranslationText(event.target.value)} rows={5} maxLength={5000} placeholder="Paste a short financial explanation…" className="w-full resize-y rounded-lg border border-border bg-background p-3 text-sm" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">Translation</span>
            <textarea value={translationResult} readOnly rows={5} placeholder="The translated text will appear here…" className="w-full resize-y rounded-lg border border-border bg-muted/40 p-3 text-sm" />
          </label>
        </div>
      </Card>
    </div>
  );
}
