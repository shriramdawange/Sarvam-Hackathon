/**
 * Sarvam AI service layer — server side only.
 *
 * All Sarvam calls originate here. Keys are read from environment variables and
 * never serialised into a client bundle. Every method is defensive: it validates
 * the response, enforces a timeout and returns typed results.
 */

import { config } from "@/lib/config";

export class SarvamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "SarvamError";
  }
}

interface RequestOptions {
  path: string;
  method?: "GET" | "POST";
  body?: unknown;
  formData?: FormData;
  timeoutMs?: number;
  bearerAuth?: boolean;
}

async function request<T>(opts: RequestOptions): Promise<T> {
  if (!config.sarvam.apiKey) {
    throw new SarvamError("SARVAM_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? config.sarvam.timeoutMs);

  try {
    const headers: Record<string, string> = { "api-subscription-key": config.sarvam.apiKey };
    if (opts.bearerAuth !== false) headers.Authorization = `Bearer ${config.sarvam.apiKey}`;
    let payload: BodyInit | undefined;

    if (opts.formData) {
      payload = opts.formData;
    } else if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(opts.body);
    }

    const res = await fetch(`${config.sarvam.baseUrl}${opts.path}`, {
      method: opts.method ?? "POST",
      headers,
      body: payload,
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new SarvamError(
        `Sarvam request failed (${res.status}): ${text.slice(0, 300)}`,
        res.status,
      );
    }

    if (res.status === 204) return undefined as T;
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      return (await res.json()) as T;
    }
    return (await res.text()) as unknown as T;
  } catch (err) {
    if (err instanceof SarvamError) throw err;
    if ((err as Error).name === "AbortError") {
      throw new SarvamError("Sarvam request timed out", 408, err);
    }
    throw new SarvamError(`Sarvam request error: ${(err as Error).message}`, undefined, err);
  } finally {
    clearTimeout(timeout);
  }
}

/* -------------------------------------------------------------------------- */
/* Chat completions (Sarvam 105B)                                             */
/* -------------------------------------------------------------------------- */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ChatCompletionResult {
  content: string;
  toolCalls?: { name: string; arguments: Record<string, unknown> }[];
  raw: unknown;
  model: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}

interface SarvamChatResponse {
  choices?: {
    message?: {
      content?: string | null;
      tool_calls?: {
        function?: { name?: string; arguments?: string };
      }[];
    };
  }[];
  model?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

function safeTokenCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

export async function chatCompletion(
  messages: ChatMessage[],
  tools?: ChatTool[],
  opts: { temperature?: number; maxTokens?: number; model?: string } = {},
): Promise<ChatCompletionResult> {
  const body: Record<string, unknown> = {
    model: opts.model ?? config.sarvam.chatModel,
    messages,
    temperature: opts.temperature ?? 0.2,
    max_tokens: opts.maxTokens ?? 1200,
  };
  if (tools && tools.length > 0) body.tools = tools;

  const res = await request<SarvamChatResponse>({ path: "/v2/chat/completions", body });
  const message = res.choices?.[0]?.message;
  const content = typeof message?.content === "string" ? message.content : "";

  const toolCalls = (message?.tool_calls ?? [])
    .map((tc) => {
      const name = tc.function?.name;
      if (!name) return null;
      let args: Record<string, unknown> = {};
      try {
        args = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        args = {};
      }
      return { name, arguments: args };
    })
    .filter((x): x is { name: string; arguments: Record<string, unknown> } => x !== null);

  if (!content && toolCalls.length === 0) {
    throw new SarvamError("Sarvam returned an empty completion");
  }

  const usage = res.usage
    ? {
        promptTokens: safeTokenCount(res.usage.prompt_tokens),
        completionTokens: safeTokenCount(res.usage.completion_tokens),
        totalTokens: safeTokenCount(
          res.usage.total_tokens ??
            safeTokenCount(res.usage.prompt_tokens) + safeTokenCount(res.usage.completion_tokens),
        ),
      }
    : undefined;

  return { content, toolCalls, raw: res, model: res.model ?? config.sarvam.chatModel, usage };
}

/* -------------------------------------------------------------------------- */
/* Token Factory: additional open-weight model route                         */
/* -------------------------------------------------------------------------- */

export async function tokenFactoryCompletion(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<ChatCompletionResult> {
  return chatCompletion(messages, undefined, {
    ...opts,
    model: config.sarvam.tokenFactoryModel,
  });
}

/* -------------------------------------------------------------------------- */
/* Sarvam Prism: calibrated typed decisions                                   */
/* -------------------------------------------------------------------------- */

export interface PrismQuestion {
  type: "noul" | "choice" | "score";
  instructions: string;
  criteria?: Record<string, string> | string[];
}

export interface PrismResult {
  model: string;
  answers: Record<string, {
    type: "noul" | "choice" | "score";
    noul?: number;
    choice?: string;
    score?: number;
    confidence?: number;
    probabilities?: Record<string, number>;
    legend?: Record<string, string>;
  }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}

export async function prismDecision(
  state: unknown,
  questions: Record<string, PrismQuestion>,
): Promise<PrismResult> {
  if (state === undefined || state === null) {
    throw new SarvamError("Prism requires a non-null decision state");
  }
  if (!questions || Object.keys(questions).length === 0) {
    throw new SarvamError("Prism requires at least one typed question");
  }
  return request<PrismResult>({
    path: "/v2/systemone",
    body: { model: "sarvam-prism", state, questions },
  });
}

/* -------------------------------------------------------------------------- */
/* Token Factory embeddings (EmbeddingGemma 2)                                */
/* -------------------------------------------------------------------------- */

interface EmbeddingResponse {
  data?: { embedding?: number[]; index?: number }[];
  model?: string;
  usage?: { prompt_tokens?: number; total_tokens?: number };
}

export interface EmbeddingResult {
  vectors: number[][];
  model: string;
  inputTokens: number;
}

export async function createEmbeddings(texts: string[]): Promise<EmbeddingResult> {
  if (texts.length === 0 || texts.length > 64) {
    throw new SarvamError("Embedding requests must contain between 1 and 64 texts");
  }
  const input = texts.map((text) => text.trim()).filter(Boolean);
  if (input.length !== texts.length || input.some((text) => text.length > 12_000)) {
    throw new SarvamError("Embedding inputs must be non-empty and at most 12,000 characters");
  }
  const result = await request<EmbeddingResponse>({
    path: "/v2/embeddings",
    body: { model: "embeddinggemma-2", input },
    bearerAuth: false,
  });
  const vectors = (result.data ?? [])
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((item) => item.embedding ?? []);
  if (vectors.length !== input.length || vectors.some((vector) => vector.length === 0)) {
    throw new SarvamError("EmbeddingGemma returned an incomplete vector response");
  }
  return { vectors, model: result.model ?? "embeddinggemma-2", inputTokens: safeTokenCount(result.usage?.prompt_tokens) };
}

/* -------------------------------------------------------------------------- */
/* Dictate: clean speech into ready-to-use text                               */
/* -------------------------------------------------------------------------- */

interface DictateResponse {
  request_id?: string;
  model?: string;
  transcript?: string;
  text?: string;
  language_code?: string | null;
  corrections?: { heard: string; wrote: string; source: string }[];
  degraded?: string | null;
  output?: { text?: string; usage?: Record<string, number> };
  usage?: { audio_duration_s?: number; words?: number; llm_input_tokens?: number; llm_output_tokens?: number };
}

export async function dictateAudio(
  audioBlob: Blob,
  fileName = "voice-note.webm",
  languageCode = "auto",
): Promise<DictateResponse> {
  if (!audioBlob.size || audioBlob.size > 10_000_000) {
    throw new SarvamError("Dictate audio must be between 1 byte and 10 MB");
  }
  const form = new FormData();
  form.append("file", audioBlob, fileName);
  form.append("language_code", languageCode);
  form.append("mode", "codemix");
  form.append("style", JSON.stringify({ preset: "clean", rules: "Keep Indian currency values and dates as digits. Preserve merchant names." }));
  form.append(
    "output_rules",
    "Return a compact JSON object with fields: intent (expense, income, transfer, loan, repayment, or other), amount_inr (number or null), merchant (string or null), transaction_date (ISO date or null), note (string). Do not infer any missing value. Use null when the speaker did not say it. This is only a draft; never state that a transaction was saved.",
  );
  return request<DictateResponse>({ path: "/v2/dictate", formData: form });
}

/* -------------------------------------------------------------------------- */
/* Speech to text (Saaras v4)                                                 */
/* -------------------------------------------------------------------------- */

interface SttResponse {
  transcript?: string;
  language?: string;
}

export async function speechToText(audioBlob: Blob, languageHint = "en"): Promise<{
  transcript: string;
  language: string;
}> {
  const form = new FormData();
  form.append("file", audioBlob, "audio.wav");
  form.append("model", config.sarvam.sttModel);
  if (languageHint) form.append("language_code", languageHint);

  const res = await request<SttResponse>({ path: "/speech-to-text", formData: form });
  const transcript = (res.transcript ?? "").trim();
  if (!transcript) throw new SarvamError("Saaras returned an empty transcript");
  return { transcript, language: res.language ?? languageHint };
}

/* -------------------------------------------------------------------------- */
/* Text to speech (Bulbul v4 Flash)                                           */
/* -------------------------------------------------------------------------- */

interface TtsResponse {
  audios?: string[];
  request_id?: string;
}

export async function textToSpeech(
  text: string,
  targetLanguage = "en",
  speaker = "meera",
): Promise<{ audioBase64: string; characters: number }> {
  const body = {
    model: config.sarvam.ttsModel,
    inputs: [text],
    target_language_code: targetLanguage,
    speaker,
  };
  const res = await request<TtsResponse>({ path: "/text-to-speech", body });
  const audio = res.audios?.[0];
  if (!audio) throw new SarvamError("Bulbul returned no audio");
  return { audioBase64: audio, characters: text.length };
}

/* -------------------------------------------------------------------------- */
/* Translation (Mayura v1)                                                    */
/* -------------------------------------------------------------------------- */

interface TranslateResponse {
  translations?: { translation: string }[];
  translation?: string;
}

export async function translateText(
  text: string,
  sourceLanguage: string,
  targetLanguage: string,
): Promise<string> {
  const res = await request<TranslateResponse>({
    path: "/translate",
    body: {
      model: config.sarvam.translateModel,
      source_language_code: sourceLanguage,
      target_language_code: targetLanguage,
      input: text,
    },
  });
  const out =
    res.translations?.[0]?.translation ?? res.translation ?? "";
  if (!out) throw new SarvamError("Mayura returned an empty translation");
  return out;
}

/* -------------------------------------------------------------------------- */
/* Content Studio: multilingual dubbing jobs                                  */
/* -------------------------------------------------------------------------- */

export interface DubbingJobCreated {
  status?: string;
  message?: string;
  data?: { job_id?: string; upload_url?: string; processing_started?: boolean };
}

export interface DubbingJobStatus {
  job_id?: string;
  status?: string;
  progress?: number;
  current_step?: string;
  current_step_label?: string;
  error_message?: string;
  data?: DubbingJobStatus;
}

interface DubbingExportStatus { data?: { exports?: unknown[] }; exports?: unknown[] }

export async function createDubbingJob(input: {
  file: File;
  sourceLanguage: string;
  targetLanguages: string[];
}) {
  if (input.targetLanguages.length === 0 || input.targetLanguages.length > 3) {
    throw new SarvamError("Choose between one and three target languages");
  }
  const created = await request<DubbingJobCreated>({
    path: "/dubbing/jobs",
    bearerAuth: false,
    body: {
      src_lang: input.sourceLanguage,
      target_langs: input.targetLanguages,
      export_options: ["video", "audio", "srt"],
      voice_cloning: true,
      num_speakers: 1,
      editor_flow: false,
      job_name: input.file.name.slice(0, 120),
    },
  });
  const jobId = created.data?.job_id;
  const uploadUrl = created.data?.upload_url;
  if (!jobId || !uploadUrl) throw new SarvamError("Content Studio did not return an upload URL");

  const signedUrl = new URL(uploadUrl);
  if (signedUrl.protocol !== "https:" || !(signedUrl.hostname === "api.sarvam.ai" || signedUrl.hostname.endsWith(".blob.core.windows.net"))) throw new SarvamError("Content Studio returned an untrusted upload URL");
  const uploadController = new AbortController();
  const uploadTimeout = setTimeout(() => uploadController.abort(), 45_000);
  let upload: Response;
  try {
    upload = await fetch(signedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": input.file.type || "application/octet-stream",
        "x-ms-blob-type": "BlockBlob",
      },
      body: input.file,
      signal: uploadController.signal,
      cache: "no-store",
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw new SarvamError("Content Studio media upload timed out", 408, error);
    throw new SarvamError("Content Studio media upload failed", undefined, error);
  } finally {
    clearTimeout(uploadTimeout);
  }
  if (!upload.ok) throw new SarvamError("Could not upload media to Content Studio", upload.status);

  await request({
    path: `/dubbing/jobs/${encodeURIComponent(jobId)}/start`,
    bearerAuth: false,
  });
  return { jobId, status: "queued" };
}

export async function getDubbingJobStatus(jobId: string) {
  if (!/^[a-zA-Z0-9_-]{4,120}$/.test(jobId)) throw new SarvamError("Invalid dubbing job ID");
  const [progress, exports] = await Promise.all([
    request<DubbingJobStatus>({
      path: `/dubbing/jobs/${encodeURIComponent(jobId)}/live-status`,
      method: "GET", bearerAuth: false,
    }),
    request<DubbingExportStatus>({
      path: `/dubbing/jobs/${encodeURIComponent(jobId)}/export-status?limit=100`,
      method: "GET", bearerAuth: false,
    }).catch(() => null),
  ]);
  return { ...(progress.data ?? progress), exports: exports?.data?.exports ?? exports?.exports ?? [] };
}

/* -------------------------------------------------------------------------- */
/* -------------------------------------------------------------------------- */
/* Document AI: asynchronous Sarvam Vision parse job                         */
/* -------------------------------------------------------------------------- */

interface DocumentJobResponse {
  job_id?: string;
  status?: string;
}

interface DocumentStatusResponse {
  job_id?: string;
  status?: string;
  error?: string;
  error_message?: string;
}

function collectDocumentText(value: unknown, output: string[] = [], depth = 0): string[] {
  if (depth > 12 || value === null || value === undefined) return output;
  if (Array.isArray(value)) {
    for (const item of value) collectDocumentText(item, output, depth + 1);
    return output;
  }
  if (typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (key === "text" && typeof item === "string" && item.trim()) output.push(item.trim());
      else collectDocumentText(item, output, depth + 1);
    }
  }
  return output;
}

export async function extractDocumentText(
  file: File,
  language = "indic",
): Promise<string> {
  const form = new FormData();
  form.append("file", file, file.name || "statement.pdf");
  form.append("language", language);
  form.append("output_format", "md");
  form.append("content_type", "printed");
  if (config.sarvam.visionModel) form.append("model", config.sarvam.visionModel);

  const job = await request<DocumentJobResponse>({
    path: "/doc-ai/v1/job/parse",
    formData: form,
    bearerAuth: false,
  });
  if (!job.job_id) throw new SarvamError("Document AI did not return a job ID");

  const terminal = new Set(["completed", "partially_completed", "failed", "rejected"]);
  let status: DocumentStatusResponse | undefined;
  for (let attempt = 0; attempt < 24; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1250));
    status = await request<DocumentStatusResponse>({
      path: `/doc-ai/v1/job/${encodeURIComponent(job.job_id)}/status`,
      method: "GET",
      bearerAuth: false,
      timeoutMs: 5_000,
    });
    if (status.status && terminal.has(status.status)) break;
  }

  if (!status?.status || !terminal.has(status.status)) {
    throw new SarvamError("Document AI job is still processing. Retry the document request shortly.", 408);
  }
  if (status.status !== "completed" && status.status !== "partially_completed") {
    throw new SarvamError(status.error_message ?? status.error ?? "Sarvam Document AI could not parse this document");
  }

  const result = await request<unknown>({
    path: `/doc-ai/v1/job/${encodeURIComponent(job.job_id)}/results`,
    method: "GET",
    bearerAuth: false,
  });
  const blocks = [...new Set(collectDocumentText(result))];
  if (blocks.length === 0) throw new SarvamError("Document AI returned no readable text");
  return blocks.join("\n");
}
