// frontend/app/api/generate-description/route.ts
import { NextResponse } from "next/server";
import { getBackendApiUrl } from "@/app/api/admin/auth/_lib/backend";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const backendApiUrl = getBackendApiUrl();
  if (!backendApiUrl) return NextResponse.json({ code: "ASSISTANT_PROXY_NOT_CONFIGURED", error: "Assistant unavailable." }, { status: 503 });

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
      signal: AbortSignal.timeout(50000),
      redirect: "error",
    });

    const data = await response.json().catch(() => null);
    const headers = new Headers({ "Cache-Control": "no-store" });
    const retryAfter = response.headers.get("Retry-After");
    if (retryAfter) headers.set("Retry-After", retryAfter);
    if (!data || typeof data !== "object") {
      return NextResponse.json({ code: "ASSISTANT_UPSTREAM_RESPONSE", error: "Assistant unavailable." }, { status: response.ok ? 502 : response.status, headers });
    }
    if (!response.ok) {
      const code = typeof data.code === "string" && /^ASSISTANT_[A-Z_]+$/.test(data.code) ? data.code : "ASSISTANT_UPSTREAM_ERROR";
      return NextResponse.json({ code, error: "Assistant unavailable." }, { status: response.status, headers });
    }
    return NextResponse.json(data, { status: response.status, headers });
  } catch (error) {
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    console.warn("[assistant-proxy]", timedOut ? "timeout" : "upstream_error");
    return NextResponse.json(
      { code: timedOut ? "ASSISTANT_UPSTREAM_TIMEOUT" : "ASSISTANT_UPSTREAM_ERROR", error: "Assistant unavailable." },
      { status: timedOut ? 504 : 502 },
    );
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed. Use POST." }, { status: 405 });
}
