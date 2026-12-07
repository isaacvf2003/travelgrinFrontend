import { publicationListResponse } from "@/app/lib/publicationListMedia";
import { toAdminPublicationSummary } from "@/app/lib/adminPublicationSummary";
import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { upsertDashboardPublicationHistory } from "@/app/api/_lib/dashboardHistory";
import { ensureSameOriginRequest } from "@/app/api/_lib/auth";
import { requireAdmin } from "@/app/api/_lib/guard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function syncPublicationHistorySafely(input: Parameters<typeof upsertDashboardPublicationHistory>[0]) {
  try {
    await upsertDashboardPublicationHistory(input);
  } catch (error) {
    console.error("[publications] No se pudo sincronizar el historial del dashboard", input.sourceId, error);
  }
}

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const url = new URL(request.url);
  const view = url.searchParams.get("view");
  const isCompactMedia = url.searchParams.get("media") === "compact";

  if (view === "admin-list") {
    const rawPerPage = url.searchParams.get("perPage");
    const rawPage = url.searchParams.get("page");
    const parsedPerPage = rawPerPage ? Math.trunc(Number(rawPerPage)) : NaN;
    const perPage = Number.isFinite(parsedPerPage) && parsedPerPage > 0
      ? Math.min(1000, Math.max(1, parsedPerPage))
      : null;
    const parsedPage = rawPage ? Math.trunc(Number(rawPage)) : 1;
    const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

    const rows = await prisma.publication.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(perPage ? { skip: (page - 1) * perPage, take: perPage + 1 } : {}),
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        status: true,
        featured: true,
        title: true,
        titleI18n: true,
        description: true,
        descriptionI18n: true,
        primaryGroupKey: true,
        contentLanguage: true,
        publisherName: true,
        category: true,
        categoryI18n: true,
        subcategory: true,
        subcategoryI18n: true,
        country: true,
        headquarterCountry: true,
        city: true,
        currency: true,
        price: true,
        languages: true,
        expiration: true,
        fields: true,
        filterOptions: {
          select: {
            filterOptionId: true,
            filterOption: {
              select: {
                label: true,
                value: true,
              },
            },
          },
        },
      },
    });

    const hasMore = perPage ? rows.length > perPage : false;
    const slicedRows = perPage && hasMore ? rows.slice(0, perPage) : rows;
    const items = slicedRows.map((row) => toAdminPublicationSummary(row as unknown as Record<string, unknown>));
    const payload = perPage
      ? { ok: true, items, page, perPage, hasMore }
      : { ok: true, items };

    if (isCompactMedia) return publicationListResponse(payload);
    return NextResponse.json(payload);
  }

  const items = await prisma.publication.findMany({
    orderBy: [{ createdAt: "desc" }],
    include: {
      filterOptions: {
        include: { filterOption: true },
      },
    },
  });
  if (isCompactMedia) return publicationListResponse({ ok: true, items });
  return NextResponse.json({ ok: true, items });
}

function parseExpirationDate(val: unknown): Date | null {
  if (!val) return null;
  const str = String(val).trim();
  if (!str) return null;
  const date = new Date(str);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export async function POST(req: Request) {
  try {
    await ensureSameOriginRequest();
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await req.json();

    const descriptionText = String(body.description ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim();
    if (!descriptionText || /^sin[\s_-]*datos$/i.test(descriptionText)) {
      return NextResponse.json({ ok: false, error: "Completá la descripción antes de guardar." }, { status: 422 });
    }

    const created = await prisma.publication.create({
      data: {
        title: String(body.title ?? "").trim(),
        titleI18n: body.titleI18n ?? null,
        description: String(body.description ?? "").trim(),
        descriptionI18n: body.descriptionI18n ?? null,
        status: String(body.status ?? "active"),
        featured: Boolean(body.featured),

        category: body.category ?? null,
        categoryI18n: body.categoryI18n ?? null,
        subcategory: body.subcategory ?? null,
        subcategoryI18n: body.subcategoryI18n ?? null,
        primaryGroupKey: body.primaryGroupKey ?? null,
        contentLanguage: body.contentLanguage ?? null,
        publisherName: body.publisherName ?? null,

        country: body.country ?? null,
        headquarterCountry: body.headquarterCountry ?? null,
        city: body.city ?? null,

        currency: body.currency ?? null,
        price: body.price ?? null,

        languages: body.languages ?? null,
        images: body.images ?? null,
        website: body.website ?? null,
        socialLinks: body.socialLinks ?? null,
        expiration: parseExpirationDate(body.expiration),

        fields: body.fields ?? {},
        filterOptions: {
          create: Array.isArray(body.filterOptionIds)
            ? body.filterOptionIds.map((id: string) => ({ filterOptionId: id }))
            : [],
        },
      },
      include: {
        filterOptions: {
          include: { filterOption: true },
        },
      },
    });

    await syncPublicationHistorySafely({
      sourceId: created.id,
      status: created.status,
      isDeleted: false,
      featured: created.featured,
      price: created.price,
      country: created.country,
      headquarterCountry: created.headquarterCountry,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    });

    return NextResponse.json({ ok: true, item: created });
  } catch (e: unknown) {
    const err = e as { message?: string; code?: string; meta?: unknown };
    const details = typeof err?.meta === "object" && err.meta
      ? JSON.stringify(err.meta)
      : "";
    const message = String(err?.message ?? "Error al crear la publicación");
    return NextResponse.json({ ok: false, error: `${message}${details ? ` · ${details}` : ""}` }, { status: 400 });
  }
}

export async function PUT(req: Request) {
  try {
    await ensureSameOriginRequest();
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });
    }
    const body = await req.json();
    const filterOptionIds = Array.isArray(body.filterOptionIds) ? body.filterOptionIds : [];

    const expectedRaw = typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt.trim() : "";
    const expectedVersion = expectedRaw ? new Date(expectedRaw) : null;
    if (expectedVersion && !Number.isFinite(expectedVersion.getTime())) {
      return NextResponse.json({ ok: false, error: "Versión de publicación inválida." }, { status: 400 });
    }

    const updated = await prisma.publication.update({
      where: { id, ...(expectedVersion ? { updatedAt: expectedVersion } : {}) },
      data: {
        title: String(body.title ?? "").trim(),
        titleI18n: body.titleI18n ?? null,
        description: String(body.description ?? "").trim(),
        descriptionI18n: body.descriptionI18n ?? null,
        status: String(body.status ?? "active"),
        featured: Boolean(body.featured),

        category: body.category ?? null,
        categoryI18n: body.categoryI18n ?? null,
        subcategory: body.subcategory ?? null,
        subcategoryI18n: body.subcategoryI18n ?? null,
        primaryGroupKey: body.primaryGroupKey ?? null,
        contentLanguage: body.contentLanguage ?? null,
        publisherName: body.publisherName ?? null,

        country: body.country ?? null,
        headquarterCountry: body.headquarterCountry ?? null,
        city: body.city ?? null,

        currency: body.currency ?? null,
        price: body.price ?? null,

        languages: body.languages ?? null,
        images: body.images ?? null,
        website: body.website ?? null,
        socialLinks: body.socialLinks ?? null,
        expiration: parseExpirationDate(body.expiration),
        fields: body.fields ?? {},

        filterOptions: {
          deleteMany: {},
          create: filterOptionIds.map((filterOptionId: string) => ({ filterOptionId })),
        },
      },
      include: {
        filterOptions: {
          include: { filterOption: true },
        },
      },
    });

    await syncPublicationHistorySafely({
      sourceId: updated.id,
      status: updated.status,
      isDeleted: false,
      featured: updated.featured,
      price: updated.price,
      country: updated.country,
      headquarterCountry: updated.headquarterCountry,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (e: unknown) {
    const err = e as { message?: string; code?: string; meta?: unknown };
    if (err?.code === "P2025") {
      return NextResponse.json({ ok: false, code: "CONFLICT_MODIFIED", error: "La publicación ha cambiado o ya no existe. Tus cambios no se guardaron. Recarga la versión actual antes de volver a editar." }, { status: 409 });
    }
    const details = typeof err?.meta === "object" && err.meta
      ? JSON.stringify(err.meta)
      : "";
    const message = String(err?.message ?? "Error al actualizar la publicación");
    return NextResponse.json({ ok: false, error: `${message}${details ? ` · ${details}` : ""}` }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    await ensureSameOriginRequest();
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await req.json();
    const id = String(body.id ?? "").trim();
    const status = String(body.status ?? "").trim();
    if (!id || !status) {
      return NextResponse.json({ ok: false, error: "Missing id or status" }, { status: 400 });
    }

    const updated = await prisma.publication.update({
      where: { id },
      data: { status },
      include: {
        filterOptions: {
          include: { filterOption: true },
        },
      },
    });

    await syncPublicationHistorySafely({
      sourceId: updated.id,
      status: updated.status,
      isDeleted: false,
      featured: updated.featured,
      price: updated.price,
      country: updated.country,
      headquarterCountry: updated.headquarterCountry,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });

    return NextResponse.json({ ok: true, item: updated });
  } catch (e: unknown) {
    const err = e as { message?: string };
    return NextResponse.json({ ok: false, error: String(err?.message ?? "Error al actualizar estado") }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  await ensureSameOriginRequest();
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });

  const current = await prisma.publication.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      featured: true,
      price: true,
      country: true,
      headquarterCountry: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (current) {
    await syncPublicationHistorySafely({
      sourceId: current.id,
      status: current.status,
      isDeleted: true,
      featured: current.featured,
      price: current.price,
      country: current.country,
      headquarterCountry: current.headquarterCountry,
      createdAt: current.createdAt,
      updatedAt: new Date(),
      deletedAt: new Date(),
    });
  }

  await prisma.publication.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
