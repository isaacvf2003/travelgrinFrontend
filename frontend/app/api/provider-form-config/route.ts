import { NextResponse } from "next/server";
import { forwardApiRequest, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const response = await forwardApiRequest("/api/provider-form-config", { method: "GET" });
    if (!response) return missingBackendResponse();
    const data = await response.json();
    return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Configuración no disponible." }, { status: 503, headers: {"Cache-Control":"no-store"} });
  }
}
