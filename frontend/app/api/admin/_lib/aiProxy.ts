import { NextResponse } from "next/server";
import { getBackendApiUrl, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";

export async function forwardAdminPost(req: Request, backendPath: string) {
  const backendApiUrl = getBackendApiUrl();
  if (!backendApiUrl) return missingBackendResponse();

  try {
    const upstreamHeaders = new Headers();
    const contentType = req.headers.get("content-type") || "application/json";
    upstreamHeaders.set("content-type", contentType);
    const cookie = req.headers.get("cookie");
    if (cookie) upstreamHeaders.set("cookie", cookie);
    const authorization = req.headers.get("authorization");
    if (authorization) upstreamHeaders.set("authorization", authorization);

    const body = await req.arrayBuffer();
    const response = await fetch(`${backendApiUrl}${backendPath}`, {
      method: "POST",
      headers: upstreamHeaders,
      body,
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Error al comunicarse con el backend" },
      { status: 500 },
    );
  }
}
