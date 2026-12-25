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
}

async function request<T>(opts: RequestOptions): Promise<T> {
  if (!config.sarvam.apiKey) {
    throw new SarvamError("SARVAM_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? config.sarvam.timeoutMs);

  try {
    const headers: Record<string, string> = {
      "api-subscription-key": config.sarvam.apiKey,
      Authorization: `Bearer ${config.sarvam.apiKey}`,
    };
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
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<ChatCompletionResult> {
  const body: Record<string, unknown> = {
    model: config.sarvam.chatModel,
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
/* Vision / document understanding                                            */
/* -------------------------------------------------------------------------- */

interface VisionResponse {
  choices?: { message?: { content?: string } }[];
}

export async function extractDocumentText(imageBase64: string, mimeType = "image/png"): Promise<string> {
  const res = await request<VisionResponse>({
    path: "/v1/chat/completions",
    body: {
      model: config.sarvam.visionModel,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Extract every transaction from this bank statement as JSON lines with fields date, description, amount, debit_or_credit. Return only JSON lines, no prose.",
            },
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ],
        },
      ],
    },
  });
  const content = res.choices?.[0]?.message?.content ?? "";
  if (!content) throw new SarvamError("Sarvam Vision returned no content");
  return content;
}
