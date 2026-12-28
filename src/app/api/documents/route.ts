import { isSupabaseConfigured } from "@/lib/config";
import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { checkRateLimit, rateLimitRouteResponse, RATE_LIMITS } from "@/lib/security/rate-limit";
import { extractDocumentText } from "@/lib/sarvam/client";
import { isSarvamConfigured, config } from "@/lib/config";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED = new Set(["application/pdf", "image/png", "image/jpeg"]);

/**
 * Extracts text from an uploaded statement or receipt using Sarvam document understanding.
 * Server-side only. The file is processed in memory and never stored. Returns text for review;
 * nothing is written to the ledger from this route.
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const limited = rateLimitRouteResponse(await checkRateLimit(ctx.supabase, RATE_LIMITS.documents));
  if (limited) return limited;

  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "Document extraction is not configured. Set SARVAM_API_KEY." },
      { status: 503 },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ error: "Upload a PDF, PNG or JPEG file." }, { status: 415 });
  }
  if (file.size > config.limits.maxImportFileMb * 1024 * 1024) {
    return NextResponse.json({ error: `File is larger than ${config.limits.maxImportFileMb} MB.` }, { status: 413 });
  }

  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  try {
    const text = await extractDocumentText(base64, file.type);
    return NextResponse.json({ text, fileName: file.name });
  } catch {
    return NextResponse.json(
      { error: "Could not read this document. Try a clearer file or paste the text instead." },
      { status: 502 },
    );
  }
}
