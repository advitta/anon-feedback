import jwt from "jsonwebtoken";
import type { NextRequest } from "next/server";

export const ADMIN_COOKIE = "admin_token";

function getSecret(): string {
  const s = process.env.JWT_SECRET || process.env.ENCRYPTION_KEY || "";
  if (!s) throw new Error("JWT_SECRET is not set");
  return s;
}

export function signAdminToken(): string {
  return jwt.sign({ role: "admin", iat: Math.floor(Date.now() / 1000) }, getSecret(), {
    expiresIn: "30m",
  });
}

export function verifyAdminToken(token: string | undefined | null): boolean {
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, getSecret()) as { role?: string };
    return decoded.role === "admin";
  } catch {
    return false;
  }
}

export function getAdminTokenFromRequest(req: NextRequest | Request): string | undefined {
  // Try cookie header manually (works in route handlers)
  const cookieHeader =
    typeof (req as NextRequest).cookies?.get === "function"
      ? (req as NextRequest).cookies.get(ADMIN_COOKIE)?.value
      : undefined;
  if (cookieHeader) return cookieHeader;

  const headers = (req as Request).headers;
  const cookie = headers.get("cookie") || "";
  const match = cookie.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
  if (match) return decodeURIComponent(match.slice(ADMIN_COOKIE.length + 1));

  const auth = headers.get("authorization") || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7);
  return undefined;
}

export function isAdminRequest(req: NextRequest | Request): boolean {
  return verifyAdminToken(getAdminTokenFromRequest(req));
}
