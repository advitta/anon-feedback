import { db } from "@/db";
import { feedback, reactions } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { isAllowedEmoji } from "@/lib/sanitize";
import { getClientIp } from "@/lib/ip";
import { checkAndIncrementRateLimit } from "@/lib/rateLimit";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const opt = handleOptions(req);
  if (opt) return opt;
  try {
    const { id } = await ctx.params;
    const ip = getClientIp(req);
    const rl = await checkAndIncrementRateLimit(ip, "reaction");
    if (!rl.allowed) {
      return Response.json({ error: "Too many reactions. Slow down." }, { status: 429, headers: corsHeaders(req) });
    }

    const body = await req.json().catch(() => ({}));
    if (!isAllowedEmoji(body.emoji)) {
      return Response.json({ error: "Invalid emoji" }, { status: 400, headers: corsHeaders(req) });
    }

    const fb = await db.select({ id: feedback.id, status: feedback.status }).from(feedback).where(eq(feedback.id, id)).limit(1);
    if (!fb.length || fb[0].status !== "approved") {
      return Response.json({ error: "Feedback not found" }, { status: 404, headers: corsHeaders(req) });
    }

    // Upsert increment
    await db
      .insert(reactions)
      .values({ feedbackId: id, emoji: body.emoji, count: 1 })
      .onConflictDoUpdate({
        target: [reactions.feedbackId, reactions.emoji],
        set: { count: sql`${reactions.count} + 1`, updatedAt: new Date() },
      });

    const all = await db.select().from(reactions).where(eq(reactions.feedbackId, id));
    const map: Record<string, number> = {};
    for (const r of all) map[r.emoji] = r.count;

    return Response.json({ ok: true, reactions: map }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("react error", e);
    return Response.json({ error: "Failed to react" }, { status: 500, headers: corsHeaders(req) });
  }
}
