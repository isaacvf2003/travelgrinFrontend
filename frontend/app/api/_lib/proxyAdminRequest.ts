import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getAdminBackendPath } from "./adminBackendRoutes";
import { forwardApiRequest, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";

// The backend remains responsible for authorization, validation, and database access.
export async function proxyAdminRequest(request: NextRequest, segments: string[]) {
  const path = getAdminBackendPath(segments);
  if (!path) return NextResponse.json({ ok: false, error: "Ruta no encontrada." }, { status: 404 });
  const method = request.method.toUpperCase();
  const headers = new Headers(request.headers);
  for (const key of ["host", "connection", "content-length", "transfer-encoding", "keep-alive", "upgrade"]) headers.delete(key);
  try {
    const response = await forwardApiRequest(`/api/${path}${request.nextUrl.search}`, {
      method, headers,
      body: method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer(),
      redirect: "manual",
    });
    if (!response) return missingBackendResponse();
    const outgoing = new Headers(response.headers);
    for (const key of ["content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive", "set-cookie"]) outgoing.delete(key);
    for (const cookie of response.headers.getSetCookie()) outgoing.append("Set-Cookie", cookie);
    outgoing.set("Cache-Control", "no-store");
    if (response.ok && !["GET", "HEAD", "OPTIONS"].includes(method)) {
      try {
        if (segments[0] === "categories") revalidateTag("categories");
        if (["filters", "filter-groups", "filter-options"].includes(segments[0])) revalidateTag("filters");
        if (segments[0] === "publications") revalidateTag("publications");
      } catch (error) { console.error("[admin-proxy] Revalidation failed", error); }
    }
    const body = [204, 205, 304].includes(response.status) || method === "HEAD" ? null : await response.arrayBuffer();
    return new NextResponse(body, { status: response.status, headers: outgoing });
  } catch (error) {
    console.error("[admin-proxy] Upstream request failed", path, error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ ok: false, error: "No se pudo conectar con el backend." }, { status: 502 });
  }
}
