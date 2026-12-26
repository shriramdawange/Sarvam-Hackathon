"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Send, Mic, Square, Volume2, Plus, Sparkles, Check, X, Trash2, Loader2, ShieldCheck, Info } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { askAssistant, executeAgentAction, deleteConversation } from "@/lib/actions/assistant";
import { cn, formatINR } from "@/lib/utils";
import type { AiConversation, AiMessage } from "@/types/db";
import type { AgentPendingAction, AgentToolCall } from "@/lib/agent/engine";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: AgentToolCall[];
  mode?: "sarvam" | "local" | "error";
}

const SUGGESTIONS = [
  "How much did I spend this month, and where?",
  "Can I afford a ₹80,000 phone on EMI?",
  "Show my outstanding loans and what I owe",
  "Am I on track for my savings goals?",
  "Suggest a monthly savings plan from my data",
];

function toChat(messages: AiMessage[]): ChatMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role === "user" ? "user" : "assistant",
    content: m.content,
    toolCalls: Array.isArray(m.tool_calls) ? (m.tool_calls as AgentToolCall[]) : undefined,
  }));
}

export function AssistantChat({
  conversations,
  activeId,
  initialMessages,
  sarvamEnabled,
}: {
  conversations: AiConversation[];
  activeId: string | null;
  initialMessages: AiMessage[];
  sarvamEnabled: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [messages, setMessages] = React.useState<ChatMessage[]>(() => toChat(initialMessages));
  const [conversationId, setConversationId] = React.useState<string | null>(activeId);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [pending, setPending] = React.useState<AgentPendingAction[]>([]);
  const [approving, setApproving] = React.useState<number | null>(null);
  const [recording, setRecording] = React.useState(false);
  const [recordingMode, setRecordingMode] = React.useState<"saaras" | "dictate">("saaras");
  const [speakingId, setSpeakingId] = React.useState<string | null>(null);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setMessages(toChat(initialMessages));
    setConversationId(activeId);
    setPending([]);
  }, [activeId, initialMessages]);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || sending) return;
    setInput("");
    setSending(true);
    setPending([]);
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: question }]);

    const res = await askAssistant(question, conversationId);
    setSending(false);

    if (!res.ok) {
      toast({ title: "Assistant unavailable", description: res.error, variant: "error" });
      setMessages((m) => m.slice(0, -1));
      setInput(question);
      return;
    }

    setConversationId(res.conversationId);
    const chat = toChat(res.messages);
    const last = chat[chat.length - 1];
    if (last && last.role === "assistant") last.mode = res.response.mode;
    setMessages(chat);
    setPending(res.response.pendingActions ?? []);
    if (res.conversationId && res.conversationId !== activeId) {
      router.replace(`/assistant?c=${res.conversationId}`);
    }
    router.refresh();
  }

  async function approve(index: number) {
    const action = pending[index];
    if (!action) return;
    setApproving(index);
    const res = await executeAgentAction(action.name, action.arguments);
    setApproving(null);
    if (res.ok) {
      toast({ title: res.message, variant: "success" });
      setPending((p) => p.filter((_, i) => i !== index));
      router.refresh();
    } else {
      toast({ title: "Not saved", description: res.message, variant: "error" });
    }
  }

  async function startRecording(mode: "saaras" | "dictate" = "saaras") {
    setRecordingMode(mode);
    if (!navigator.mediaDevices?.getUserMedia) {
      toast({ title: "Microphone unavailable", description: "This browser cannot record audio.", variant: "error" });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const form = new FormData();
        form.append("audio", blob, "question.webm");
        form.append("language", mode === "dictate" ? "auto" : "en-IN");
        try {
          const endpoint = mode === "dictate" ? "/api/dictate" : "/api/stt";
          const res = await fetch(endpoint, { method: "POST", body: form });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error ?? "Transcription failed");
          const recognisedText = mode === "dictate" ? data.text : data.transcript;
          if (recognisedText) setInput(String(recognisedText));
        } catch (err) {
          toast({ title: "Voice input failed", description: (err as Error).message, variant: "error" });
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      toast({ title: "Microphone blocked", description: "Allow microphone access to use voice input.", variant: "error" });
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  async function speak(msg: ChatMessage) {
    setSpeakingId(msg.id);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg.content.slice(0, 1200), language: "en-IN" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Voice output failed");
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      await audio.play();
    } catch (err) {
      toast({ title: "Could not play answer", description: (err as Error).message, variant: "error" });
    } finally {
      setSpeakingId(null);
    }
  }

  async function requestTokenFactory() {
    const question = input.trim();
    if (!question || sending) return;
    try {
      const res = await fetch("/api/token-factory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          context: messages.slice(-4).map((message) => `${message.role}: ${message.content}`).join("\n"),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Second opinion failed");
      setMessages((items) => [...items, {
        id: `token-factory-${Date.now()}`,
        role: "assistant",
        content: `**Token Factory second opinion (${data.model})**\n\n${data.answer}`,
        mode: "sarvam",
      }]);
      setInput("");
    } catch (err) {
      toast({ title: "Token Factory unavailable", description: (err as Error).message, variant: "error" });
    }
  }

  async function reviewWithPrism() {
    const note = input.trim();
    if (!note) return;
    try {
      const res = await fetch("/api/prism/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Prism review failed");
      const review = data.answers?.review_level;
      const missing = data.answers?.missing_details;
      toast({
        title: `Prism: ${String(review?.choice ?? "review unavailable").replace(/_/g, " ")}`,
        variant: "info",
        description: `Confidence ${typeof review?.confidence === "number" ? `${Math.round(review.confidence * 100)}%` : "not supplied"} · Missing details probability ${typeof missing?.noul === "number" ? `${Math.round(missing.noul * 100)}%` : "not supplied"}`,
      });
    } catch (err) {
      toast({ title: "Prism unavailable", description: (err as Error).message, variant: "error" });
    }
  }

  async function removeConversation() {
    if (!conversationId) return;
    const res = await deleteConversation(conversationId);
    if (res?.ok) {
      toast({ title: "Conversation deleted", variant: "success" });
      router.push("/assistant");
      router.refresh();
    }
  }

  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[260px_1fr]">
      {/* Conversation list */}
      <Card className="hidden min-h-0 flex-col overflow-hidden lg:flex">
        <div className="flex items-center justify-between border-b border-border p-3">
          <p className="text-sm font-medium">Conversations</p>
          <Link href="/assistant" className={buttonVariants({ size: "sm", variant: "secondary" })}>
            <Plus /> New
          </Link>
        </div>
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
          {conversations.length === 0 ? (
            <li className="p-3 text-xs text-muted-foreground">Your conversations will appear here.</li>
          ) : null}
          {conversations.map((c) => (
            <li key={c.id}>
              <Link
                href={`/assistant?c=${c.id}`}
                className={cn(
                  "block truncate rounded-lg px-3 py-2 text-sm transition-colors",
                  c.id === conversationId ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {c.title}
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      {/* Chat */}
      <Card className="flex min-h-0 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">DARK companion</p>
            <p className="text-[11px] text-muted-foreground">
              {sarvamEnabled ? "Powered by Sarvam AI · reads your records only" : "Offline reasoning mode · reads your records only"}
            </p>
          </div>
          {conversationId ? (
            <Button variant="ghost" size="icon-sm" aria-label="Delete conversation" onClick={removeConversation}>
              <Trash2 />
            </Button>
          ) : null}
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-xl flex-col items-center gap-5 py-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles className="h-6 w-6" />
              </span>
              <div>
                <p className="font-semibold">Ask about your money</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  I explain your income, spending, loans, EMIs and goals using only what is recorded in your account.
                </p>
              </div>
              <div className="grid w-full gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-xl border border-border bg-card px-3 py-2.5 text-left text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((m) => (
            <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] space-y-2", m.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                    m.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md border border-border bg-muted/50",
                  )}
                >
                  <Rich text={m.content} />
                </div>
                {m.role === "assistant" ? (
                  <div className="flex flex-wrap items-center gap-2 pl-1">
                    {m.mode ? (
                      <Badge variant="outline" className="text-[10px]">
                        {m.mode === "sarvam" ? "Sarvam AI" : m.mode === "local" ? "Offline engine" : "Fallback"}
                      </Badge>
                    ) : null}
                    {m.toolCalls && m.toolCalls.length > 0 ? (
                      <span className="text-[10px] text-muted-foreground">
                        Checked: {m.toolCalls.map((t) => t.name.replace(/_/g, " ")).join(", ")}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => speak(m)}
                      disabled={speakingId === m.id || !sarvamEnabled}
                      className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground disabled:opacity-50"
                      title={sarvamEnabled ? "Listen" : "Voice output needs SARVAM_API_KEY"}
                    >
                      {speakingId === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Volume2 className="h-3 w-3" />}
                      Listen
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ))}

          {sending ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reviewing your records…
            </div>
          ) : null}

          {pending.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-warning/40 bg-warning/5 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-warning">
                <ShieldCheck className="h-3.5 w-3.5" /> Proposed changes — nothing is saved until you approve
              </p>
              {pending.map((p, i) => (
                <ProposedAction
                  key={`${p.name}-${i}`}
                  action={p}
                  busy={approving === i}
                  onApprove={() => approve(i)}
                  onDismiss={() => setPending((list) => list.filter((_, idx) => idx !== i))}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div className="border-t border-border p-3">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <Button
              type="button"
              variant={recording && recordingMode === "saaras" ? "destructive" : "outline"}
              size="icon"
              onClick={recording && recordingMode === "saaras" ? stopRecording : () => startRecording("saaras")}
              aria-label={recording && recordingMode === "saaras" ? "Stop Saaras recording" : "Transcribe with Saaras"}
              disabled={!sarvamEnabled || (recording && recordingMode !== "saaras")}
              title={sarvamEnabled ? "Saaras: raw speech transcript" : "Voice input needs SARVAM_API_KEY"}
            >
              {recording && recordingMode === "saaras" ? <Square /> : <Mic />}
            </Button>
            <Button
              type="button"
              variant={recording && recordingMode === "dictate" ? "destructive" : "outline"}
              size="icon"
              onClick={recording && recordingMode === "dictate" ? stopRecording : () => startRecording("dictate")}
              aria-label={recording && recordingMode === "dictate" ? "Stop Dictate recording" : "Clean up a voice note with Dictate"}
              disabled={!sarvamEnabled || (recording && recordingMode !== "dictate")}
              title={sarvamEnabled ? "Dictate: clean speech into a ready-to-use note" : "Dictate needs SARVAM_API_KEY"}
            >
              {recording && recordingMode === "dictate" ? <Square /> : <Sparkles />}
            </Button>
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Ask about spending, loans, EMIs, goals or a purchase…"
              className="min-h-10 max-h-36 resize-none"
              aria-label="Your question"
            />
            <Button type="button" size="sm" variant="outline" onClick={reviewWithPrism} disabled={!input.trim() || sending || recording} title="Use Sarvam Prism to triage ambiguity and missing details">
              Prism check
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={requestTokenFactory} disabled={!input.trim() || sending || recording} title="Ask a distinct Token Factory model for a second opinion">
              GLM second opinion
            </Button>
            <Button type="submit" size="icon" disabled={!input.trim() || sending} aria-label="Send">
              {sending ? <Loader2 className="animate-spin" /> : <Send />}
            </Button>
          </form>
          <p className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
            <Info className="h-3 w-3" /> Educational guidance based on your records. Not regulated financial advice.
          </p>
        </div>
      </Card>
    </div>
  );
}

function ProposedAction({
  action,
  busy,
  onApprove,
  onDismiss,
}: {
  action: AgentPendingAction;
  busy: boolean;
  onApprove: () => void;
  onDismiss: () => void;
}) {
  const label =
    action.name === "create_budget_draft"
      ? `Create a monthly budget of ${formatINR(Number(action.arguments.limit_amount ?? 0))}`
      : action.name === "create_savings_goal"
        ? `Create savings goal “${String(action.arguments.name ?? "New goal")}” for ${formatINR(Number(action.arguments.target_amount ?? 0))}`
        : `Apply ${action.name.replace(/_/g, " ")}`;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-card p-2.5">
      <p className="min-w-0 flex-1 text-xs">{label}</p>
      <Button size="sm" onClick={onApprove} loading={busy}>
        <Check /> Approve
      </Button>
      <Button size="sm" variant="ghost" onClick={onDismiss} disabled={busy}>
        <X /> Dismiss
      </Button>
    </div>
  );
}

/** Minimal, safe rich text: paragraphs, bullets and **bold**. No HTML injection. */
function Rich({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim().length > 0);
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-•*]|\d+\.)\s+/.test(l));
        if (isList) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-4">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*([-•*]|\d+\.)\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line">
            {inline(block)}
          </p>
        );
      })}
    </div>
  );
}

function inline(s: string): React.ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}
