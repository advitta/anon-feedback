import { db } from "@/db";
import { feedback } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isAdminRequest } from "@/lib/auth";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (!isAdminRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders(req) });
  try {
    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const status = body.status;
    if (!["approved", "hidden", "pending"].includes(status)) {
      return Response.json({ error: "Invalid status" }, { status: 400, headers: corsHeaders(req) });
    }
    const updated = await db
      .update(feedback)
      .set({ status, reported: status === "approved" ? false : undefined })
      .where(eq(feedback.id, id))
      .returning({ id: feedback.id, status: feedback.status });
    if (!updated.length) return Response.json({ error: "Not found" }, { status: 404, headers: corsHeaders(req) });
    return Response.json({ ok: true, ...updated[0] }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("patch feedback error", e);
    return Response.json({ error: "Failed to update" }, { status: 500, headers: corsHeaders(req) });
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (!isAdminRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders(req) });
  try {
    const { id } = await ctx.params;
    await db.delete(feedback).where(eq(feedback.id, id));
    return Response.json({ ok: true }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("delete feedback error", e);
    return Response.json({ error: "Failed to delete" }, { status: 500, headers: corsHeaders(req) });
  }
}
