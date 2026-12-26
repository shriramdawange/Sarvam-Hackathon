import { createHmac, timingSafeEqual } from "node:crypto";
import { config, isDubbingStatusSigningConfigured } from "@/lib/config";

interface DubbingTokenPayload {
  userId: string;
  jobId: string;
  expiresAt: number;
}

function signature(payload: string) {
  if (!isDubbingStatusSigningConfigured()) throw new Error("DARK_SIGNING_SECRET must contain at least 32 characters.");
  return createHmac("sha256", config.security.dubbingTokenSecret).update(payload).digest("base64url");
}

export function createDubbingStatusToken(userId: string, jobId: string) {
  const payload: DubbingTokenPayload = {
    userId,
    jobId,
    expiresAt: Date.now() + 2 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function verifyDubbingStatusToken(token: string) {
  const [encoded, suppliedSignature, extra] = token.split(".");
  if (!encoded || !suppliedSignature || extra) return null;
  const expected = signature(encoded);
  const supplied = Buffer.from(suppliedSignature);
  const correct = Buffer.from(expected);
  if (supplied.length !== correct.length || !timingSafeEqual(supplied, correct)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as DubbingTokenPayload;
    if (
      typeof payload.userId !== "string" ||
      typeof payload.jobId !== "string" ||
      typeof payload.expiresAt !== "number" ||
      payload.expiresAt < Date.now()
    ) return null;
    return payload;
  } catch {
    return null;
  }
}
