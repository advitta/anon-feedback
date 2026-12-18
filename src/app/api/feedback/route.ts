import { db } from "@/db";
import { feedback, reactions, settings } from "@/db/schema";
import { eq, desc, ilike, and, sql } from "drizzle-orm";
import { encryptSenderName } from "@/lib/crypto";
import { validateFeedback } from "@/lib/sanitize";
import { getClientIp } from "@/lib/ip";
import { checkAndIncrementRateLimit } from "@/lib/rateLimit";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function OPTIONS(req: Request) {
  return handleOptions(req) ?? new Response(null, { status: 204, headers: corsHeaders(req) });
}

// GET /api/feedback — PUBLIC. Never returns sender name.
export async function GET(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().slice(0, 60);

    const where = q
      ? and(eq(feedback.status, "approved"), ilike(feedback.recipient, `%${q}%`))
      : eq(feedback.status, "approved");

    const rows = await db
      .select({
        id: feedback.id,
        recipient: feedback.recipient,
        content: feedback.content,
        createdAt: feedback.createdAt,
        reported: feedback.reported,
      })
      .from(feedback)
      .where(where)
      .orderBy(desc(feedback.createdAt))
      .limit(200);

    // Attach reactions
    const reactionRows = await db.select().from(reactions);
    const map = new Map<string, Record<string, number>>();
    for (const r of reactionRows) {
      if (!map.has(r.feedbackId)) map.set(r.feedbackId, {});
      map.get(r.feedbackId)![r.emoji] = r.count;
    }

    const data = rows.map((r) => ({
      id: r.id,
      recipient: r.recipient,
      content: r.content,
      // Date only is formatted client-side; we send ISO but client strips time.
      // To be extra safe for anonymity, we could truncate server-side:
      date: r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : "",
      reactions: map.get(r.id) || {},
    }));

    return Response.json({ feedback: data }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("GET /api/feedback error", e);
    return Response.json({ error: "Failed to load feedback" }, { status: 500, headers: corsHeaders(req) });
  }
}

// POST /api/feedback — PUBLIC submit
export async function POST(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  try {
    const ip = getClientIp(req);
    const rl = await checkAndIncrementRateLimit(ip, "feedback");
    if (!rl.allowed) {
      return Response.json(
        { error: `Too many submissions. Please try again in ${rl.retryAfterSeconds ?? 60} seconds.` },
        { status: 429, headers: { ...corsHeaders(req), "Retry-After": String(rl.retryAfterSeconds ?? 60) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = validateFeedback({
      senderName: body.senderName,
      recipient: body.recipient,
      content: body.content,
      honeypot: body.website ?? body.company ?? body.honeypot,
    });

    if (result.honeypotTriggered) {
      // Silently pretend success to bots
      return Response.json({ ok: true }, { headers: corsHeaders(req) });
    }
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: 400, headers: corsHeaders(req) });
    }

    // Check approval setting
    const settingRows = await db.select().from(settings).where(eq(settings.key, "requireApproval")).limit(1);
    const requireApproval = settingRows[0]?.value === "true";
    const status = requireApproval ? "pending" : "approved";

    const senderEncrypted = encryptSenderName(result.senderName!);

    const inserted = await db
      .insert(feedback)
      .values({
        senderEncrypted,
        recipient: result.recipient!,
        content: result.content!,
        status,
      })
      .returning({ id: feedback.id });

    return Response.json(
      { ok: true, id: inserted[0]?.id, status, message: requireApproval ? "Received! It will appear after admin approval." : "Feedback sent successfully." },
      { headers: corsHeaders(req) }
    );
  } catch (e) {
    console.error("POST /api/feedback error", e);
    return Response.json({ error: "Failed to send feedback" }, { status: 500, headers: corsHeaders(req) });
  }
}
