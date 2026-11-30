import "server-only";
import { cookies } from "next/headers";
import { getAdminFromCookie } from "@/app/api/_lib/auth";
import { getBaseUrl } from "@/app/lib/baseUrl";
import { extractPublicationIdFromParam } from "@/app/lib/publicationSlug";
import type { Publication } from "@/app/lib/types";

export async function loadAdminPublicationPreview(id: string): Promise<Publication | null> {
  if (!await getAdminFromCookie()) return null;
  const token = (await cookies()).get("tg_admin")?.value;
  const resolvedId = extractPublicationIdFromParam(id) || String(id ?? "").trim();
  if (!resolvedId) return null;

  try {
    const base = await getBaseUrl();
    const res = await fetch(`${base}/api/publications/${encodeURIComponent(resolvedId)}`, {
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}`, Cookie: `tg_admin=${token}` } : {},
    });
    if (res.ok) {
      const payload = (await res.json()) as { item?: Publication } | Publication;
      const item = ("item" in payload ? payload.item : payload) as Publication | undefined;
      if (item) return item;
    }
  } catch {
    // Fallback below if local DATABASE_URL is configured
  }

  if (process.env.DATABASE_URL) {
    try {
      const { prisma } = await import("@/app/lib/prisma");
      const item = await prisma.publication.findUnique({
        where: { id: resolvedId },
        include: {
          filterOptions: {
            include: { filterOption: { include: { group: { select: { taxonomyType: true } } } } },
          },
        },
      });
      return item ? JSON.parse(JSON.stringify(item)) : null;
    } catch {
      return null;
    }
  }

  return null;
}
