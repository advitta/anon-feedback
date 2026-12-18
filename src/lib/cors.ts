/**
 * CORS restricted to ALLOWED_ORIGIN (comma-separated list in env).
 * Same-origin requests (no Origin header) are always allowed.
 */
export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGIN || process.env.NEXT_PUBLIC_SITE_URL || "";
  if (!raw) return [];
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = getAllowedOrigins();
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
  if (origin) {
    if (allowed.length === 0 || allowed.includes(origin) || allowed.includes("*")) {
      headers["Access-Control-Allow-Origin"] = origin;
    }
    // If origin not allowed, we simply don't set Allow-Origin — browser will block.
  }
  return headers;
}

export function handleOptions(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  return null;
}
