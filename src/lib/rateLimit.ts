import { db } from "@/db";
import { rateLimits } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { hashIp } from "./ip";

type Kind = "feedback" | "login" | "reaction" | "report";

interface RateResult {
  allowed: boolean;
  retryAfterSeconds?: number;
  locked?: boolean;
}

export async function checkAndIncrementRateLimit(ip: string, kind: Exclude<Kind, "login">): Promise<RateResult> {
  const ipHash = hashIp(ip);
  const now = new Date();
  const windowMs = 10 * 60 * 1000;
  const limits: Record<Exclude<Kind, "login">, number> = {
    feedback: 500,
    reaction: 30,
    report: 10,
  };
  const max = limits[kind];

  const rows = await db
    .select()
    .from(rateLimits)
    .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, kind)))
    .limit(1);

  if (!rows.length) {
    await db.insert(rateLimits).values({
      ipHash,
      kind,
      count: 1,
      windowStart: now,
      updatedAt: now,
    });
    return { allowed: true };
  }

  const row = rows[0];
  const windowAge = now.getTime() - new Date(row.windowStart).getTime();
  if (windowAge > windowMs) {
    await db
      .update(rateLimits)
      .set({ count: 1, windowStart: now, lockedUntil: null, updatedAt: now })
      .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, kind)));
    return { allowed: true };
  }

  if (row.count >= max) {
    const retry = Math.ceil((windowMs - windowAge) / 1000);
    return { allowed: false, retryAfterSeconds: retry };
  }

  await db
    .update(rateLimits)
    .set({ count: row.count + 1, updatedAt: now })
    .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, kind)));

  return { allowed: true };
}

export async function checkLoginLockout(ip: string): Promise<RateResult> {
  const ipHash = hashIp(ip);
  const now = new Date();
  const rows = await db
    .select()
    .from(rateLimits)
    .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, "login")))
    .limit(1);
  if (!rows.length) return { allowed: true };
  const row = rows[0];
  if (row.lockedUntil && row.lockedUntil > now) {
    return {
      allowed: false,
      locked: true,
      retryAfterSeconds: Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000),
    };
  }
  // If lockout expired, clear it
  if (row.lockedUntil && row.lockedUntil <= now) {
    await db
      .update(rateLimits)
      .set({ count: 0, lockedUntil: null, windowStart: now, updatedAt: now })
      .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, "login")));
  }
  return { allowed: true };
}

export async function recordLoginFailure(ip: string): Promise<{ locked: boolean; retryAfterSeconds?: number; attempts: number }> {
  const ipHash = hashIp(ip);
  const now = new Date();
  const rows = await db
    .select()
    .from(rateLimits)
    .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, "login")))
    .limit(1);

  if (!rows.length) {
    await db.insert(rateLimits).values({
      ipHash,
      kind: "login",
      count: 1,
      windowStart: now,
      updatedAt: now,
    });
    return { locked: false, attempts: 1 };
  }

  const row = rows[0];
  const newCount = row.count + 1;
  if (newCount >= 5) {
    const lockedUntil = new Date(now.getTime() + 15 * 60 * 1000);
    await db
      .update(rateLimits)
      .set({ count: newCount, lockedUntil, updatedAt: now })
      .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, "login")));
    return { locked: true, retryAfterSeconds: 15 * 60, attempts: newCount };
  }

  await db
    .update(rateLimits)
    .set({ count: newCount, updatedAt: now })
    .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, "login")));
  return { locked: false, attempts: newCount };
}

export async function resetLoginAttempts(ip: string) {
  const ipHash = hashIp(ip);
  await db
    .delete(rateLimits)
    .where(and(eq(rateLimits.ipHash, ipHash), eq(rateLimits.kind, "login")));
}
