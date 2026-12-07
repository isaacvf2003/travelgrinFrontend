import { NextResponse } from "next/server";
import { getBackendApiUrl, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  const backendApiUrl = getBackendApiUrl();
  if (!backendApiUrl) return missingBackendResponse();

  try {
    const body = await req.json().catch(() => ({}));
    const response = await fetch(`${backendApiUrl}/api/payments/featured/return`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: req.headers.get("cookie") ?? "", origin: req.headers.get("origin") ?? "" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: "No se pudo consultar el servicio de pagos." },
      { status: 500 },
    );
  }
}
