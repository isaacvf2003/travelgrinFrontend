"use client";

import { unpackPublicationList } from "@/app/lib/publicationListMedia";
import { firstNonEmpty } from "./helpers";
import { type Publication } from "./types";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    if (res.status === 401 && typeof window !== "undefined") {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/tgn-panel-control/login?next=${encodeURIComponent(next)}`;
    }
    throw Object.assign(new Error(data?.error || data?.message || `Error ${res.status}`), { status: res.status, code: data?.code });
  }
  return data as T;
}

export async function fetchFullPublication(pub: Publication, force = false): Promise<Publication> {
  if (!force && !pub.adminListSummary) return pub;
  const response = await api<{ ok?: boolean; item?: Publication }>(
    `/api/admin/publications/${encodeURIComponent(pub.id)}?media=compact`,
  );
  const data = unpackPublicationList(response);
  if (!data?.item) {
    throw new Error("No se pudo cargar el detalle completo de la publicación.");
  }
  return data.item;
}

export async function loadAdminPublicationsList(): Promise<Publication[]> {
  const allItems: Publication[] = [];
  const seenIds = new Set<string>();
  const perPage = 500;
  const maxPages = 50;

  for (let page = 1; page <= maxPages; page += 1) {
    const response = await api<{
      items: Publication[];
      hasMore?: boolean;
    }>(`/api/admin/publications?view=admin-list&media=compact&perPage=${perPage}&page=${page}`);
    const data = unpackPublicationList(response);
    if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
    for (const item of data.items) {
      if (item?.id && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        allItems.push(item);
      }
    }
    if (!data.hasMore) break;
  }

  return allItems;
}

export async function loadCountryCatalog(): Promise<string[]> {
  const res = await fetch("/api/countries");
  const payload = await res.json();
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const names = Array.isArray(items)
    ? items
        .map((entry: any) =>
          firstNonEmpty(
            entry?.translations?.spa?.common,
            entry?.translations?.es?.common,
            entry?.name?.common,
          ),
        )
        .filter(Boolean)
    : [];
  return Array.from(new Set(names.map((name: string) => String(name).trim()))).sort((a, b) => a.localeCompare(b));
}

