import { NextRequest, NextResponse } from "next/server";
import { getBackendApiUrl } from "@/app/api/admin/auth/_lib/backend";
import { runLiveSmartSearchPreview } from "@/app/lib/aiSmartSearch";
import { sanitizeSuggestionText } from "@/app/lib/smartSearchScraping";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 45_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 45;

const globalFrontPrevStore = globalThis as typeof globalThis & {
  __travelgrinFrontPubsCache?: { data: any[]; timestamp: number };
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

async function loadPublicationsFallback(): Promise<any[]> {
  const now = Date.now();
  const cached = globalFrontPrevStore.__travelgrinFrontPubsCache;
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const backendUrl = getBackendApiUrl();
  if (!backendUrl) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${backendUrl}/api/publications?status=active&perPage=300`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const items = Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : [];
    globalFrontPrevStore.__travelgrinFrontPubsCache = { data: items, timestamp: now };
    return items;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function POST(req: NextRequest) {
  const limited = checkFrontRateLimit(req, "front-smart-preview", RATE_LIMIT);
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const q = sanitizeSuggestionText(body?.q ?? body?.query ?? "", 450);
    const locale = sanitizeSuggestionText(body?.locale ?? "es", 5).toLowerCase();
    const destinationCountry = sanitizeSuggestionText(body?.destinationCountry ?? "", 60);
    const limitRaw = Number(body?.limit ?? 5);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 8) : 5;

    if (!q || q.length < 2) {
      return NextResponse.json({ ok: true, wantsAddressOrHq: false, userGoalSummary: "", items: [] });
    }

    // 1. Prefer backend endpoint when available
    const backendUrl = getBackendApiUrl();
    if (backendUrl) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const upstream = await fetch(`${backendUrl}/api/smart-search/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q, locale, destinationCountry, limit }),
          cache: "no-store",
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (upstream.ok) {
          const json = await upstream.json().catch(() => null);
          if (json && json.ok && Array.isArray(json.items)) {
            return NextResponse.json(json, { headers: { "Cache-Control": "no-store" } });
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }

    // 2. Fallback: run mini-scrape + official web verification locally
    const publications = await loadPublicationsFallback();
    const result = await runLiveSmartSearchPreview(publications, q, {
      locale,
      destinationCountry,
      limit,
    });

    return NextResponse.json(
      {
        ok: true,
        wantsAddressOrHq: result.wantsAddressOrHq,
        userGoalSummary: result.userGoalSummary,
        items: result.items,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[frontend smart-search/preview] Error:", error);
    return NextResponse.json(
      { ok: false, wantsAddressOrHq: false, items: [], error: "Error en vista previa inteligente." },
      { status: 500 }
    );
  }
}

