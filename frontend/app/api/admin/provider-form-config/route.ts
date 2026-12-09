import { type NextRequest } from "next/server";
import { proxyAdminRequest } from "@/app/api/_lib/proxyAdminRequest";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) { return proxyAdminRequest(request, ["provider-form-config"]); }
export async function PUT(request: NextRequest) {
  if (Number(request.headers.get("content-length") || 0) > 131072) return new Response(JSON.stringify({ok:false,error:"Configuración demasiado extensa."}), {status:413,headers:{"content-type":"application/json"}});
  return proxyAdminRequest(request, ["provider-form-config"]);
}
