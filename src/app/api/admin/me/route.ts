import { isAdminRequest } from "@/lib/auth";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  const admin = isAdminRequest(req);
  if (!admin) return Response.json({ admin: false }, { status: 401, headers: corsHeaders(req) });
  return Response.json({ admin: true }, { headers: corsHeaders(req) });
}
