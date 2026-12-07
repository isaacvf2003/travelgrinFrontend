import { NextRequest, NextResponse } from "next/server";
import { forwardApiRequest, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";

const routes = [
  "provider-portal/logout",
  "provider-portal/mfa/register",
  "provider-portal/mfa/verify",
  "provider-portal/publications/:id/change-request",
  "provider-portal/renewal",
  "provider-portal/request-access",
  "provider-portal/session",
  "provider-portal/submissions/:id",
  "provider-portal/verify",
  "payments/checkout",
  "payments/featured/checkout",
  "payments/featured/return",
  "payments/featured/recurring",
  "payments/webhook",
  "payments/test-dlocal",
  "admin/auth/test-admin"
] as const;
const hopHeaders = ["host", "connection", "content-length", "transfer-encoding", "keep-alive", "upgrade", "proxy-authenticate", "proxy-authorization", "te", "trailer"];

// Only known backend routes are reachable. Cookies and redirects remain on the public frontend origin.
export async function proxyServiceRequest(request: NextRequest, segments: string[]) {
  const allowed = routes.some(route => {
    const parts = route.split("/");
    return parts.length === segments.length && parts.every((part, index) =>
      part === ":id" ? /^[A-Za-z0-9_-]{1,200}$/.test(segments[index] ?? "") : part === segments[index]
    );
  });
  if (!allowed) return NextResponse.json({ ok: false, error: "Ruta no encontrada." }, { status: 404 });
  const path = segments.map(encodeURIComponent).join("/");
  const method = request.method.toUpperCase();
  const headers = new Headers(request.headers);
  for (const key of hopHeaders) headers.delete(key);
  try {
    let body: ArrayBuffer | undefined;
    if (method !== "GET" && method !== "HEAD") {
      if (path === "payments/webhook" && Number(request.headers.get("content-length") || 0) > 32768) {
        return NextResponse.json({ ok: false }, { status: 413 });
      }
      body = await request.arrayBuffer();
      if (path === "payments/webhook" && body.byteLength > 32768) {
        return NextResponse.json({ ok: false }, { status: 413 });
      }
    }
    const response = await forwardApiRequest(`/api/${path}${request.nextUrl.search}`, { method, headers, body, redirect: "manual" });
    if (!response) return missingBackendResponse();
    const outgoing = new Headers(response.headers);
    for (const key of [...hopHeaders, "content-encoding", "set-cookie"]) outgoing.delete(key);
    // Forward each Set-Cookie separately, including expiry attributes on logout.
    for (const cookie of response.headers.getSetCookie()) outgoing.append("Set-Cookie", cookie);
    outgoing.set("Cache-Control", "no-store");
    const responseBody = [204, 205, 304].includes(response.status) || method === "HEAD" ? null : await response.arrayBuffer();
    return new NextResponse(responseBody, { status: response.status, headers: outgoing });
  } catch (error) {
    // Never include magic links, request query parameters, or credentials in logs.
    console.error("[service-proxy] Upstream request failed", segments[0], error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ ok: false, error: "No se pudo conectar con el backend." }, { status: 502 });
  }
}
