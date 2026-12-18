import { ADMIN_COOKIE } from "@/lib/auth";
import { corsHeaders, handleOptions } from "@/lib/cors";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const opt = handleOptions(req);
  if (opt) return opt;
  const cookie = `${ADMIN_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
  return Response.json({ ok: true }, { headers: { ...corsHeaders(req), "Set-Cookie": cookie } });
}
