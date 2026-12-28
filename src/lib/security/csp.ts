/**
 * Content Security Policy for HTML documents.
 *
 * Scripts are allowed only when they carry the per-request nonce that Next.js applies to its own
 * inline bootstrap scripts (see middleware.ts). There are no third-party scripts, fonts or
 * frames in the app, so every other directive is restricted to 'self' and the Supabase origin.
 *
 * Known trade-off: style-src allows 'unsafe-inline' because React and Radix set inline style
 * attributes at runtime. Inline styles cannot run script, so the risk is limited to styling.
 */

export interface CspOptions {
  nonce: string;
  /** Supabase project URL, e.g. https://abcdefgh.supabase.co. Empty when not configured. */
  supabaseUrl: string;
  isDevelopment: boolean;
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy({ nonce, supabaseUrl, isDevelopment }: CspOptions): string {
  const supabaseOrigin = originOf(supabaseUrl);
  const connect = ["'self'"];
  if (supabaseOrigin) {
    connect.push(supabaseOrigin);
    // Supabase Realtime uses a WebSocket on the same host.
    connect.push(supabaseOrigin.replace(/^https:/, "wss:"));
  }
  if (isDevelopment) {
    // Next.js dev server: hot reload socket and eval-based source maps.
    connect.push("ws:", "wss:");
  }

  const scriptSrc = [`'self'`, `'nonce-${nonce}'`, `'strict-dynamic'`];
  if (isDevelopment) scriptSrc.push(`'unsafe-eval'`);

  const directives: Record<string, string[]> = {
    "default-src": [`'self'`],
    "script-src": scriptSrc,
    "style-src": [`'self'`, `'unsafe-inline'`],
    "img-src": [`'self'`, "data:", "blob:"],
    "font-src": [`'self'`, "data:"],
    "media-src": [`'self'`, "blob:", "data:"],
    "connect-src": connect,
    "worker-src": [`'self'`, "blob:"],
    "manifest-src": [`'self'`],
    "object-src": [`'none'`],
    "frame-src": [`'none'`],
    "frame-ancestors": [`'none'`],
    "base-uri": [`'self'`],
    "form-action": [`'self'`],
  };
  if (!isDevelopment) directives["upgrade-insecure-requests"] = [];

  return Object.entries(directives)
    .map(([name, values]) => (values.length ? `${name} ${values.join(" ")}` : name))
    .join("; ");
}

/** A base64 nonce from 16 random bytes. Web Crypto works in the Edge and Node runtimes. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
