/**
 * Centralised environment configuration.
 *
 * Rules:
 * - NEXT_PUBLIC_* values are read with literal `process.env.NAME` access. Next.js only inlines
 *   public variables into the browser bundle for literal property access, so do not refactor
 *   these into a dynamic lookup.
 * - Secrets (SARVAM_API_KEY) are only read by server modules. They are never prefixed with
 *   NEXT_PUBLIC_ and so are never inlined into client bundles.
 */

function value(raw: string | undefined, fallback = ""): string {
  return (raw ?? fallback).trim();
}

export const config = {
  app: {
    name: value(process.env.NEXT_PUBLIC_APP_NAME, "PaisaSense AI"),
    url: value(process.env.NEXT_PUBLIC_APP_URL, "http://localhost:3000"),
    authRedirectUrl: value(process.env.NEXT_PUBLIC_AUTH_REDIRECT_URL, "http://localhost:3000/login"),
  },
  supabase: {
    url: value(process.env.NEXT_PUBLIC_SUPABASE_URL),
    publishableKey: value(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  },
  sarvam: {
    apiKey: value(process.env.SARVAM_API_KEY),
    baseUrl: value(process.env.SARVAM_BASE_URL, "https://api.sarvam.ai").replace(/\/$/, ""),
    chatModel: value(process.env.SARVAM_CHAT_MODEL, "sarvam-105b"),
    sttModel: value(process.env.SARVAM_STT_MODEL, "saaras:v4"),
    ttsModel: value(process.env.SARVAM_TTS_MODEL, "bulbul:v4-flash"),
    translateModel: value(process.env.SARVAM_TRANSLATE_MODEL, "mayura:v1"),
    visionModel: value(process.env.SARVAM_VISION_MODEL, "sarvam-vision-v1"),
    timeoutMs: Number(process.env.SARVAM_TIMEOUT_MS ?? 30_000),
  },
  limits: {
    aiPerHour: Number(process.env.AI_RATE_LIMIT_PER_HOUR ?? 60),
    importPerHour: Number(process.env.IMPORT_RATE_LIMIT_PER_HOUR ?? 20),
    importPreviewPerHour: Number(process.env.IMPORT_PREVIEW_RATE_LIMIT_PER_HOUR ?? 100),
    speechPerHour: Number(process.env.SPEECH_RATE_LIMIT_PER_HOUR ?? 120),
    maxImportFileMb: Number(process.env.MAX_IMPORT_FILE_MB ?? 10),
  },
  flags: {
    aiDemoMode: (process.env.NEXT_PUBLIC_AI_DEMO_MODE ?? "true") === "true",
  },
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(config.supabase.url && config.supabase.publishableKey);
}

export function isSarvamConfigured(): boolean {
  return Boolean(config.sarvam.apiKey);
}

export function missingPublicEnv(): string[] {
  const missing: string[] = [];
  if (!config.supabase.url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!config.supabase.publishableKey) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return missing;
}
