import { type NextRequest, NextResponse } from "next/server";
import { adminBackendProxySegment, getAdminBackendPath } from "@/app/api/_lib/adminBackendRoutes";
import { forwardApiRequest, missingBackendResponse } from "@/app/api/admin/auth/_lib/backend";
import { revalidateTag } from "next/cache";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const HOP_BY_HOP_HEADERS = [
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
];

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const requestPath = path[0] === adminBackendProxySegment
    ? getAdminBackendPath(path.slice(1))
    : path.join("/");
  if (requestPath === null) {
    return NextResponse.json({ ok: false, error: "Ruta no encontrada." }, { status: 404 });
  }
  const search = request.nextUrl.search || "";
  const method = request.method.toUpperCase();
  const upstreamHeaders = new Headers(request.headers);
  for (const key of HOP_BY_HOP_HEADERS) upstreamHeaders.delete(key);

  let backendResponse: Response | null;
  try {
    backendResponse = await forwardApiRequest(`/api/${requestPath}${search}`, {
      method,
      headers: upstreamHeaders,
      body: method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer(),
      redirect: "manual",
    });
  } catch (error) {
    console.error("[api-proxy] Upstream request failed", requestPath, error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ ok: false, error: "No se pudo conectar con el backend." }, { status: 502 });
  }

  if (!backendResponse) return missingBackendResponse();

  const headers = new Headers(backendResponse.headers);
  for (const key of [...HOP_BY_HOP_HEADERS, "content-encoding", "set-cookie"]) {
    headers.delete(key);
  }
  // Preserve every Set-Cookie header individually (e.g. signed checkout cookies).
  for (const cookie of backendResponse.headers.getSetCookie()) {
    headers.append("Set-Cookie", cookie);
  }

  const body =
    [204, 205, 304].includes(backendResponse.status) || method === "HEAD"
      ? null
      : await backendResponse.arrayBuffer();

  if (backendResponse.status >= 200 && backendResponse.status < 300) {
    if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
      const lowerPath = requestPath.toLowerCase();
      try {
        if (lowerPath.includes("categories") || lowerPath.includes("category")) {
          revalidateTag("categories");
        }
        if (lowerPath.includes("filters") || lowerPath.includes("filter-groups") || lowerPath.includes("filter-options")) {
          revalidateTag("filters");
        }
        if (lowerPath.includes("publications") || lowerPath.includes("travel-services") || lowerPath.includes("provider-portal")) {
          revalidateTag("publications");
        }
      } catch (err) {
        console.error("[Proxy Revalidate] Error during proxy cache revalidation:", err);
      }
    }
  }

  return new NextResponse(body, {
    status: backendResponse.status,
    statusText: backendResponse.statusText,
    headers,
  });
}

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}
