// frontend/app/api/generate-description/route.ts
import { NextResponse } from "next/server";
import { getBackendApiUrl, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";

export const maxDuration = 45;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const backendApiUrl = getBackendApiUrl();
  if (!backendApiUrl) return missingBackendResponse();

  try {
    const upstreamHeaders = new Headers();
    upstreamHeaders.set("content-type", "application/json");
    for (const key of ["cookie", "authorization", "x-tg-assistant-context", "origin", "referer", "user-agent", "x-forwarded-for"]) {
      const val = req.headers.get(key);
      if (val) upstreamHeaders.set(key, val);
    }

    const body = await req.text();
    const response = await fetch(`${backendApiUrl}/api/generate-description`, {
      method: "POST",
      headers: upstreamHeaders,
      body,
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Error al comunicarse con el asistente IA" },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed. Use POST." }, { status: 405 });
}
