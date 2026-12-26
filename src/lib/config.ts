/**
 * Centralised environment configuration.
 *
 * NEXT_PUBLIC_* values use literal process.env access for Next.js browser inlining.
 * Secrets such as SARVAM_API_KEY remain server-only.
 */
function value(raw: string | undefined, fallback = ""): string {
  return (raw ?? fallback).trim();
}

function boundedInteger(raw: string | undefined, fallback: number, maximum: number): number {
  const parsed = Number(raw ?? fallback);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= maximum ? parsed : fallback;
}

export const config = {
  app: {
    name: value(process.env.NEXT_PUBLIC_APP_NAME, "DARK"),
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
    tokenFactoryModel: value(process.env.SARVAM_TOKEN_FACTORY_MODEL, "glm5.3"),
    voiceAgentOrgId: value(process.env.SARVAM_VOICE_ORG_ID),
    voiceAgentWorkspaceId: value(process.env.SARVAM_VOICE_WORKSPACE_ID),
    voiceAgentAppId: value(process.env.SARVAM_VOICE_APP_ID),
    sttModel: value(process.env.SARVAM_STT_MODEL, "saaras:v4"),
    ttsModel: value(process.env.SARVAM_TTS_MODEL, "bulbul:v4-flash"),
    translateModel: value(process.env.SARVAM_TRANSLATE_MODEL, "mayura:v1"),
    visionModel: value(process.env.SARVAM_VISION_MODEL, "sarvam-vision-v1"),
    timeoutMs: Number(process.env.SARVAM_TIMEOUT_MS ?? 30_000),
  },
  security: {
    dubbingTokenSecret: value(process.env.DARK_SIGNING_SECRET),
  },
  limits: {
    aiPerHour: boundedInteger(process.env.AI_RATE_LIMIT_PER_HOUR, 60, 60),
    importPerHour: boundedInteger(process.env.IMPORT_RATE_LIMIT_PER_HOUR, 20, 20),
    dubbingStatusPerHour: boundedInteger(process.env.DUBBING_STATUS_RATE_LIMIT_PER_HOUR, 240, 240),
    maxImportFileMb: boundedInteger(process.env.MAX_IMPORT_FILE_MB, 10, 50),
  },
  flags: {
    aiDemoMode: (process.env.NEXT_PUBLIC_AI_DEMO_MODE ?? "true") === "true",
  },
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(config.supabase.url && config.supabase.publishableKey);
}

export function isDubbingStatusSigningConfigured(): boolean {
  return config.security.dubbingTokenSecret.length >= 32;
}

export function isSarvamVoiceAgentConfigured(): boolean {
  return Boolean(
    config.sarvam.apiKey &&
    config.sarvam.voiceAgentOrgId &&
    config.sarvam.voiceAgentWorkspaceId &&
    config.sarvam.voiceAgentAppId,
  );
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
