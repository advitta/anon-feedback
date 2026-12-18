import bcrypt from "bcryptjs";
import { signAdminToken, ADMIN_COOKIE } from "@/lib/auth";
import { getClientIp } from "@/lib/ip";
import { checkLoginLockout, recordLoginFailure, resetLoginAttempts } from "@/lib/rateLimit";
import { corsHeaders, handleOptions } from "@/lib/cors";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: Request) {
  return handleOptions(req) ?? new Response(null, { status: 204, headers: corsHeaders(req) });
}

async function verifyPassword(candidate: string): Promise<boolean> {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (hash) {
    try {
      return await bcrypt.compare(candidate, hash);
    } catch {
      return false;
    }
  }
  const plain = process.env.ADMIN_PASSWORD;
  if (plain) {
    const a = Buffer.from(candidate);
    const b = Buffer.from(plain);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  return false;
}

export async function POST(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  try {
    const ip = getClientIp(req);

    const lock = await checkLoginLockout(ip);
    if (!lock.allowed && lock.locked) {
      return Response.json(
        { error: `Too many failed attempts. Locked for ${Math.ceil((lock.retryAfterSeconds ?? 900) / 60)} minutes.` },
        { status: 429, headers: { ...corsHeaders(req), "Retry-After": String(lock.retryAfterSeconds ?? 900) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const password = typeof body.password === "string" ? body.password : "";

    if (!password) {
      return Response.json({ error: "Password is required" }, { status: 400, headers: corsHeaders(req) });
    }

    const ok = await verifyPassword(password);
    if (!ok) {
      const res = await recordLoginFailure(ip);
      if (res.locked) {
        return Response.json(
          { error: "Too many failed attempts. Locked for 15 minutes." },
          { status: 429, headers: corsHeaders(req) }
        );
      }
      return Response.json({ error: "Invalid password" }, { status: 401, headers: corsHeaders(req) });
    }

    await resetLoginAttempts(ip);
    const token = signAdminToken();
    const isProd = process.env.NODE_ENV === "production";
    const cookie = `${ADMIN_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=1800; SameSite=Lax${isProd ? "; Secure" : ""}`;

    return Response.json(
      { ok: true, expiresIn: 1800 },
      { headers: { ...corsHeaders(req), "Set-Cookie": cookie } }
    );
  } catch (e) {
    console.error("admin login error", e);
    return Response.json({ error: "Login failed" }, { status: 500, headers: corsHeaders(req) });
  }
}
