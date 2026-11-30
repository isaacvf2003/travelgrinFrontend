import type { MetadataRoute } from "next";
import { getBaseUrl } from "@/app/lib/baseUrl";
import { publicationPath } from "@/app/lib/publicationSlug";
import { SITE_URL } from "@/app/lib/siteUrl";
import { guides } from "@/app/lib/guides";

export const dynamic = "force-dynamic";

const STATIC_PATHS = ["/", "/buscar", "/quienes-somos", "/term-condicion", "/guias"] as const;

async function fetchSitemapPage(url: string, attempts = 2) {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return (await res.json()) as {
        totalPages?: number;
        items?: Array<{
          id: string;
          title?: string;
          primaryGroupKey?: string | null;
          updatedAt?: string;
          createdAt?: string;
        }>;
      };
      lastError = new Error(`Sitemap API status ${res.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) {
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
  throw lastError ?? new Error("Unable to fetch sitemap page");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    ...STATIC_PATHS,
    ...guides.map((g) => `/guias/${g.slug}`),
  ].map((p) => ({ url: SITE_URL + p }));

  const base = await getBaseUrl();
  const seen = new Set<string>();

  for (let page = 1; page <= 200; page++) {
    let data;
    try {
      data = await fetchSitemapPage(`${base}/api/publications?perPage=50&page=${page}&view=sitemap`);
    } catch (error) {
      console.error(`[sitemap] Failed on page ${page}:`, error);
      break;
    }

    let added = 0;
    for (const item of data.items ?? []) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      added++;
      const date = new Date(item.updatedAt ?? item.createdAt ?? "");
      routes.push({
        url:
          SITE_URL +
          publicationPath(
            item.id,
            item.title ?? "",
            item.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion",
          ),
        ...(Number.isFinite(date.getTime()) ? { lastModified: date } : {}),
      });
    }
    if (page >= (data.totalPages ?? 1) || !added) break;
  }

  return routes;
}
