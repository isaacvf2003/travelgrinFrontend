import { NextRequest, NextResponse } from "next/server";
import { getBackendApiUrl } from "@/app/api/admin/auth/_lib/backend";
import {
  buildRotatingTitleSuggestions,
  sanitizeSuggestionText,
} from "@/app/lib/smartSearchScraping";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 180_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 90;

const globalFrontSugStore = globalThis as typeof globalThis & {
  __travelgrinFrontPubsCache?: { data: any[]; timestamp: number };
  __travelgrinFrontRateMap?: Map<string, { count: number; resetAt: number }>;
};

function checkFrontRateLimit(req: NextRequest, key: string, maxRequests: number): NextResponse | null {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (!globalFrontSugStore.__travelgrinFrontRateMap) {
    globalFrontSugStore.__travelgrinFrontRateMap = new Map();
  }
  const map = globalFrontSugStore.__travelgrinFrontRateMap;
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
      { ok: false, items: [], error: "Demasiadas consultas. Intenta en unos segundos." },
      { status: 429 }
    );
  }
  return null;
}

async function loadPublicationsFallback(): Promise<any[]> {
  const now = Date.now();
  const cached = globalFrontSugStore.__travelgrinFrontPubsCache;
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const backendUrl = getBackendApiUrl();
  if (!backendUrl) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${backendUrl}/api/publications?status=active&perPage=300`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const items = Array.isArray(data?.items) ? data.items : Array.isArray(data?.data) ? data.data : [];
    globalFrontSugStore.__travelgrinFrontPubsCache = { data: items, timestamp: now };
    return items;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function GET(req: NextRequest) {
  const limited = checkFrontRateLimit(req, "front-smart-sug", RATE_LIMIT);
  if (limited) return limited;

  const url = req.nextUrl;
  const q = sanitizeSuggestionText(url.searchParams.get("q") ?? "", 200);
  const locale = sanitizeSuggestionText(url.searchParams.get("locale") ?? "es", 5).toLowerCase();
  const destinationCountry = sanitizeSuggestionText(url.searchParams.get("destinationCountry") ?? "", 60);
  const rotateRaw = Number(url.searchParams.get("rotate") ?? "0");
  const rotateSeed = Number.isFinite(rotateRaw) ? Math.trunc(rotateRaw) : 0;
  const defaultLimit = q ? 8 : 48;
  const limitRaw = Number(url.searchParams.get("limit") ?? String(defaultLimit));
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 60)
    : defaultLimit;

  const cacheHeader = !q
    ? "public, max-age=180, s-maxage=600, stale-while-revalidate=900"
    : "no-store";

  // 1. Prefer backend endpoint when available
  const backendUrl = getBackendApiUrl();
  if (backendUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const qs = new URLSearchParams({
        q,
        locale,
        destinationCountry,
        rotate: !q ? "0" : String(rotateSeed),
        limit: String(limit),
      });
      const upstream = await fetch(`${backendUrl}/api/smart-search/suggestions?${qs.toString()}`, {
        ...(!q ? { next: { revalidate: 300 } } : { cache: "no-store" as const }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (upstream.ok) {
        const json = await upstream.json().catch(() => null);
        if (json && json.ok && Array.isArray(json.items)) {
          return NextResponse.json(json, { headers: { "Cache-Control": cacheHeader } });
        }
      }
    } catch {
      clearTimeout(timer);
    }
  }

  // 2. Fallback: compute locally from active publications
  const publications = await loadPublicationsFallback();
  const items = buildRotatingTitleSuggestions(publications, {
    locale,
    query: q,
    destinationCountry,
    rotateSeed,
    limit,
  });

  return NextResponse.json(
    { ok: true, items, rotatedAt: Date.now() },
    { headers: { "Cache-Control": cacheHeader } }
  );
}

