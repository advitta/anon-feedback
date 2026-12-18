import crypto from "crypto";

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  return "unknown";
}

export function hashIp(ip: string): string {
  // Salt with a server-only secret if available so hashes aren't reversible via rainbow tables.
  const salt = process.env.JWT_SECRET || process.env.ENCRYPTION_KEY || "anon-feedback-salt";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
