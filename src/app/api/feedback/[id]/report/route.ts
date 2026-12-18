import { db } from "@/db";
import { feedback } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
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
    const rl = await checkAndIncrementRateLimit(ip, "report");
    if (!rl.allowed) {
      return Response.json({ error: "Too many reports. Slow down." }, { status: 429, headers: corsHeaders(req) });
    }

    const fb = await db.select({ id: feedback.id }).from(feedback).where(eq(feedback.id, id)).limit(1);
    if (!fb.length) return Response.json({ error: "Not found" }, { status: 404, headers: corsHeaders(req) });

    await db
      .update(feedback)
      .set({ reported: true, reportCount: sql`${feedback.reportCount} + 1` })
      .where(eq(feedback.id, id));

    return Response.json({ ok: true, message: "Reported. Thank you — an admin will review it." }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("report error", e);
    return Response.json({ error: "Failed to report" }, { status: 500, headers: corsHeaders(req) });
  }
}
