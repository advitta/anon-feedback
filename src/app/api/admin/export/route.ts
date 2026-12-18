import { db } from "@/db";
import { feedback } from "@/db/schema";
import { desc } from "drizzle-orm";
import { isAdminRequest } from "@/lib/auth";
import { decryptSenderName } from "@/lib/crypto";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

function csvEscape(v: string): string {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (!isAdminRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders(req) });
  try {
    const rows = await db.select().from(feedback).orderBy(desc(feedback.createdAt));
    const header = "id,senderName,recipient,content,status,reported,reportCount,createdAt";
    const lines = rows.map((r) => {
      let sender = "";
      try { sender = decryptSenderName(r.senderEncrypted); } catch {}
      return [
        r.id,
        csvEscape(sender),
        csvEscape(r.recipient),
        csvEscape(r.content),
        r.status,
        String(r.reported),
        String(r.reportCount),
        r.createdAt ? new Date(r.createdAt).toISOString() : "",
      ].join(",");
    });
    const csv = [header, ...lines].join("\n");
    return new Response(csv, {
      headers: {
        ...corsHeaders(req),
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="feedback-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (e) {
    console.error("export error", e);
    return Response.json({ error: "Export failed" }, { status: 500, headers: corsHeaders(req) });
  }
}
