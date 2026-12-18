import { db } from "@/db";
import { feedback, reactions } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { isAdminRequest } from "@/lib/auth";
import { decryptSenderName } from "@/lib/crypto";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (!isAdminRequest(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders(req) });
  }
  try {
    const rows = await db.select().from(feedback).orderBy(desc(feedback.createdAt)).limit(500);
    const reactionRows = await db.select().from(reactions);
    const map = new Map<string, Record<string, number>>();
    for (const r of reactionRows) {
      if (!map.has(r.feedbackId)) map.set(r.feedbackId, {});
      map.get(r.feedbackId)![r.emoji] = r.count;
    }

    const data = rows.map((r) => {
      let senderName = "[decryption failed]";
      try {
        senderName = decryptSenderName(r.senderEncrypted);
      } catch {}
      return {
        id: r.id,
        senderName,
        recipient: r.recipient,
        content: r.content,
        status: r.status,
        reported: r.reported,
        reportCount: r.reportCount,
        createdAt: r.createdAt,
        reactions: map.get(r.id) || {},
      };
    });

    return Response.json({ feedback: data }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("admin feedback error", e);
    return Response.json({ error: "Failed to load admin feedback" }, { status: 500, headers: corsHeaders(req) });
  }
}
