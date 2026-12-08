import { NextRequest, NextResponse } from "next/server";
import { getBackendApiUrl } from "@/app/api/admin/auth/_lib/backend";
import { sanitizeSuggestionText } from "@/app/lib/smartSearchScraping";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 45;

const globalFrontPrevStore = globalThis as typeof globalThis & {
  __travelgrinFrontRateMap?: Map<string, { count: number; resetAt: number }>;
};

function checkFrontRateLimit(req: NextRequest, key: string, maxRequests: number): NextResponse | null {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (!globalFrontPrevStore.__travelgrinFrontRateMap) {
    globalFrontPrevStore.__travelgrinFrontRateMap = new Map();
  }
  const map = globalFrontPrevStore.__travelgrinFrontRateMap;
  const now = Date.now();
  const bucketKey = `${key}:${ip}`;
  const current = map.get(bucketKey);
  if (!current || current.resetAt <= now) {
    map.set(bucketKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return null;
  }
  current.count += 1;
  if (current.count > maxRequests) {
    return NextResponse.json(
      { ok: false, wantsAddressOrHq: false, items: [], error: "Demasiadas consultas. Intenta en unos segundos." },
      { status: 429 }
    );
  }
  return null;
}

export async function POST(req: NextRequest) {
  const limited = checkFrontRateLimit(req, "front-smart-preview", RATE_LIMIT);
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const q = sanitizeSuggestionText(body?.q ?? body?.query ?? "", 450);
    const locale = sanitizeSuggestionText(body?.locale ?? "es", 5).toLowerCase();
    const destinationCountry = sanitizeSuggestionText(body?.destinationCountry ?? "", 60);
    const passportCountry = sanitizeSuggestionText(body?.passportCountry ?? body?.country ?? "", 60);
    const limitRaw = Number(body?.limit ?? 5);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 8) : 5;

    if (!q || q.length < 2) {
      return NextResponse.json({ ok: true, wantsAddressOrHq: false, userGoalSummary: "", items: [] });
    }

    // Centralize publication and website evidence in the backend. Never
    // replace an incomplete verification with a second local ranking.
    const backendUrl = getBackendApiUrl();
    if (!backendUrl) return NextResponse.json({ok:false,items:[],error:"Buscador temporalmente no disponible."},{status:503});
    const upstream = await fetch(`${backendUrl}/api/smart-search/preview`, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({q,locale,destinationCountry,passportCountry,limit}),
      cache:"no-store",
      signal:AbortSignal.timeout(22000),
      redirect:"error",
    });
    const data = await upstream.json().catch(()=>null);
    if (!upstream.ok || !data?.ok || !Array.isArray(data.items)) {
      const headers = new Headers({"Cache-Control":"no-store"});
      const retryAfter = upstream.headers.get("Retry-After");
      if(retryAfter)headers.set("Retry-After",retryAfter);
      return NextResponse.json({ok:false,items:[],error:"No se pudo completar la verificación."},{status:upstream.ok?502:upstream.status,headers});
    }
    return NextResponse.json(data,{headers:{"Cache-Control":"no-store"}});
  } catch (error) {
    console.error("[frontend smart-search/preview] Error:", error);
    return NextResponse.json(
      { ok: false, wantsAddressOrHq: false, items: [], error: "Error en vista previa inteligente." },
      { status: 500 }
    );
  }
}

