import { db } from "@/db";
import { settings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isAdminRequest } from "@/lib/auth";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (!isAdminRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders(req) });
  const rows = await db.select().from(settings).where(eq(settings.key, "requireApproval")).limit(1);
  return Response.json({ requireApproval: rows[0]?.value === "true" }, { headers: corsHeaders(req) });
}

export async function PATCH(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (!isAdminRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders(req) });
  try {
    const body = await req.json().catch(() => ({}));
    const val = body.requireApproval ? "true" : "false";
    await db
      .insert(settings)
      .values({ key: "requireApproval", value: val, updatedAt: new Date() })
      .onConflictDoUpdate({ target: settings.key, set: { value: val, updatedAt: new Date() } });
    return Response.json({ ok: true, requireApproval: val === "true" }, { headers: corsHeaders(req) });
  } catch (e) {
    console.error("settings error", e);
    return Response.json({ error: "Failed to update settings" }, { status: 500, headers: corsHeaders(req) });
  }
}
