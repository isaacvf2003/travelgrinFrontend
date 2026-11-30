import { headers } from "next/headers";
import { absoluteUrl, DEFAULT_OG_IMAGE, safeJsonLd } from "@/app/lib/siteUrl";
import { publicationMediaUrls } from "@/app/lib/publicationMediaUrls";
import { unpackPublicationList } from "@/app/lib/publicationListMedia";
import NavBar from "@/components/NavBar";
import Footer from "@/components/Footer";

import { getBaseUrl } from "@/app/lib/baseUrl";
import type { Category, FilterGroup, Publication } from "@/app/lib/types";
import { convertAmount, formatCurrency, formatPriceRangeLabel, getDefaultCurrencyForCountry, parseAmount, type CurrencyCode } from "@/app/lib/currency";

import Filters from "./_components/Filters";
import ResultsGrid from "./_components/ResultsGrid";
import { PlanProvider } from "./_components/PlanStore";
import { OnlyAtTopSearchBar, CompactSearchWhenScrolled } from "./_components/ScrollSearchToggles";
import SearchBar from "./_components/SearchBar";
import ClientBottomCards from "./_components/ClientBottomCards";
import MobileFiltersDrawer from "./_components/MobileFiltersDrawer";
import SearchForm from "./_components/SearchForm";
import SearchHeader from "./_components/SearchHeader";
import PaginationControls from "./_components/PaginationControls";
import { SearchNavigationProvider } from "./_components/SearchNavigationContext";
import ServicesPromoPanel from "./_components/ServicesPromoPanel";
import PrestacionesSectionHeader from "./_components/PrestacionesSectionHeader";
import HideOnScroll from "./_components/HideOnScroll";
import ScrollAwareFiltersAside from "./_components/ScrollAwareFiltersAside";
import TranslatedText from "@/components/TranslatedText";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const filtered = Object.values(await searchParams).some(Boolean);
  const title = "Buscar oportunidades para tu viaje | TravelGrin";
  const description = "Encontrá publicaciones y servicios para estudiar, trabajar y preparar tu viaje. Filtrá por destino y tus necesidades.";
  return {
    title,
    description,
    alternates: { canonical: "/buscar" },
    openGraph: {
      title,
      description,
      url: absoluteUrl("/buscar"),
      type: "website",
      images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [DEFAULT_OG_IMAGE],
    },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

function spGet(sp: SearchParams, key: string) {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

function normalizeFilterValue(value: string) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[,\-/_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitCsvValue(value: string) {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function splitCsvWithKnownValues(v: string | null, knownValues: string[]) {
  const raw = String(v ?? "").trim();
  if (!raw) return [];

  const knownByKey = new Map(knownValues.map((value) => [normalizeFilterValue(value), value]));
  const exact = knownByKey.get(normalizeFilterValue(raw));
  if (exact) return [exact];

  const chunks = raw.split(",").map((chunk) => chunk.trim()).filter(Boolean);
  if (chunks.length <= 1 || !knownValues.length) return chunks;

  const values: string[] = [];
  for (let index = 0; index < chunks.length;) {
    let matchedValue = "";
    let matchedEnd = index;

    for (let end = chunks.length - 1; end >= index; end -= 1) {
      const candidate = chunks.slice(index, end + 1).join(", ");
      const known = knownByKey.get(normalizeFilterValue(candidate));
      if (known) {
        matchedValue = known;
        matchedEnd = end;
        break;
      }
    }

    if (matchedValue) {
      values.push(matchedValue);
      index = matchedEnd + 1;
    } else {
      values.push(chunks[index]);
      index += 1;
    }
  }

  return values.filter(Boolean);
}

function humanizeFilterValue(value: string) {
  return String(value ?? "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatPricePresetLabel(rawValue: string, baseLabel: string, selectedCurrency: CurrencyCode) {
  if (selectedCurrency === "ARS" || rawValue === "negotiable") return baseLabel;
  const normalizedValue = String(rawValue ?? "").replace(/\./g, "").replace(/\s+/g, "").trim();
  const rangeMatch = normalizedValue.match(/^(\d+)-(\d+)$/);
  if (rangeMatch) {
    const min = Math.round(convertAmount(Number(rangeMatch[1]), "ARS", selectedCurrency));
    const max = Math.round(convertAmount(Number(rangeMatch[2]), "ARS", selectedCurrency));
    return `${formatCurrency(min, selectedCurrency)} - ${formatCurrency(max, selectedCurrency)}`;
  }
  const openMatch = normalizedValue.match(/^(\d+)\+$/) ?? normalizedValue.match(/^\+(\d+)$/);
  if (openMatch) {
    const min = Math.round(convertAmount(Number(openMatch[1]), "ARS", selectedCurrency));
    return `+ ${formatCurrency(min, selectedCurrency)}`;
  }
  return baseLabel;
}

function buildQuery(sp: SearchParams, overrides: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams();
  const excludedKeys = new Set(Object.entries(overrides).filter(([, value]) => value === undefined).map(([key]) => key));
  for (const [k, v] of Object.entries(sp)) {
    if (excludedKeys.has(k) || Object.prototype.hasOwnProperty.call(overrides, k)) continue;
    if (Array.isArray(v)) {
      v.filter(Boolean).forEach((value) => q.append(k, value));
    } else if (typeof v === "string" && v) {
      q.set(k, v);
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (typeof value === "string" && value) q.set(key, value);
  }
  return q.toString();
}

async function loadCategories() {
  const base = await getBaseUrl();
  const res = await fetch(`${base}/api/categories`, {
    cache: "no-store",
  });
  if (!res.ok) return [] as Category[];
  const data = (await res.json()) as { items?: Category[]; tree?: Category[] };
  // For most UI we want the nested tree (to show subcategories).
  return (data.items ?? data.tree ?? []) as Category[];
}

type PublicationsResponse = {
  items: Publication[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
};

async function loadPublications(sp: SearchParams, overrides: Record<string, string | undefined> = {}): Promise<PublicationsResponse> {
  const base = await getBaseUrl();
  const qs = buildQuery(sp, { ...overrides, smartSearch: spGet(sp, "q")?.trim() ? "1" : undefined });
  const reqHeaders = await headers().catch(() => null);
  const forwardedFor = reqHeaders?.get("x-forwarded-for") || reqHeaders?.get("x-real-ip") || "";
  const hasPriceFilterInQuery = Boolean(
    spGet(sp, "priceMin") || spGet(sp, "priceMax") || spGet(sp, "pricePreset") || spGet(sp, "priceCurrency")
  );
  const res = await fetch(`${base}/api/publications?media=compact&${qs}`, {
    cache: "no-store",
    ...(forwardedFor ? { headers: { "x-forwarded-for": forwardedFor } } : {}),
  });
  if (!res.ok) return { items: [], total: 0, page: 1, perPage: Number(overrides.perPage ?? 12), totalPages: 1 };
  const data = unpackPublicationList(await res.json()) as {
    items?: Publication[];
    data?: Publication[];
    total?: number;
    page?: number;
    perPage?: number;
    totalPages?: number;
  };

  return {
    items: ((data.items ?? data.data ?? []) as Publication[]).map(item => publicationMediaUrls(item, base)),
    total: Number(data.total ?? 0),
    page: Number(data.page ?? 1),
    perPage: Number(data.perPage ?? 12),
    totalPages: Math.max(1, Number(data.totalPages ?? 1)),
  };
}

async function loadFilterGroups() {
  const base = await getBaseUrl();
  const res = await fetch(`${base}/api/filters`, { cache: "no-store" });
  if (!res.ok) return [] as FilterGroup[];
  const data = (await res.json()) as { ok?: boolean; groups?: FilterGroup[] };
  return data.groups ?? [];
}

function hasSelectedPrestacionFilter(sp: SearchParams, filterGroups: FilterGroup[]) {
  const aliases = new Set(["prestacion", "prestaciones", "service", "services"]);
  filterGroups.forEach((group) => {
    const key = normalizeFilterValue(group.key);
    const label = normalizeFilterValue(group.label);
    const taxonomyType = normalizeFilterValue(String(group.taxonomyType ?? ""));
    if (aliases.has(key) || aliases.has(label) || aliases.has(taxonomyType)) aliases.add(group.key);
  });

  return Array.from(aliases).some((key) => Boolean(spGet(sp, key)));
}
function priceToNumber(p: Publication) {
  if (!p?.price) return null;
  return parseAmount(p.price);
}

function normalizeText(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasKeyword(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

function publicationTextSignals(item: Publication) {
  const fields = ((item as any)?.fields ?? {}) as Record<string, unknown>;
  const filterOptionLabels = (item.filterOptions ?? []).flatMap((entry) => [
    String((entry as any)?.filterOption?.label ?? ""),
    String((entry as any)?.filterOption?.value ?? ""),
    String((entry as any)?.filterOption?.group?.label ?? ""),
    String((entry as any)?.filterOption?.group?.key ?? ""),
  ]);
  const categorySelections = Array.isArray(fields.categorySelections) ? fields.categorySelections : [];
  const subcategorySelections = Array.isArray(fields.subcategorySelections) ? fields.subcategorySelections : [];

  return normalizeText(
    [
      item.category,
      item.subcategory,
      item.primaryGroupKey,
      ...filterOptionLabels,
      ...categorySelections,
      ...subcategorySelections,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function publicationFilterValues(item: Publication, knownLabels: string[] = []) {
  const fields = ((item as any)?.fields && typeof (item as any).fields === "object" ? (item as any).fields : {}) as Record<string, unknown>;
  const parseSelections = (val: unknown): string[] => {
    if (Array.isArray(val)) return val.flatMap((v) => splitCsvWithKnownValues(String(v ?? ""), knownLabels));
    if (typeof val === "string" && val.trim()) return splitCsvWithKnownValues(val, knownLabels);
    return [];
  };
  const categorySelections = parseSelections(fields.categorySelections);
  const subcategorySelections = parseSelections(fields.subcategorySelections);
  const extraCategories = [
    ...parseSelections(fields.category),
    ...parseSelections(fields.categories),
  ];
  const extraSubcategories = [
    ...parseSelections(fields.subcategory),
    ...parseSelections(fields.subcategories),
  ];
  const NON_CATEGORY_TAX = new Set(["actividad", "actividades", "tipo", "tipos", "modalidad", "modalidades", "idioma", "idiomas"]);
  const filterOptionLabels = (item.filterOptions ?? [])
    .filter((entry) => {
      const tf = normalizeFilterValue(String((entry as any)?.filterOption?.group?.taxonomyType ?? ""));
      return !NON_CATEGORY_TAX.has(tf);
    })
    .flatMap((entry) => [
      String((entry as any)?.filterOption?.label ?? ""),
      String((entry as any)?.filterOption?.value ?? ""),
    ]);

  return Array.from(
    new Set(
      [
        ...splitCsvWithKnownValues(String(item.category ?? ""), knownLabels),
        ...splitCsvWithKnownValues(String(item.subcategory ?? ""), knownLabels),
        ...extraCategories,
        ...extraSubcategories,
        ...categorySelections,
        ...subcategorySelections,
        ...filterOptionLabels,
      ]
        .map((value) => normalizeFilterValue(String(value ?? "")))
        .filter(Boolean)
    )
  );
}

function filterItemsByAllSelectedCategories(items: Publication[], rawCategory: string, categories: Category[]) {
  const knownLabels = categories.map((c) => c.description).filter(Boolean);
  const selected = splitCsvWithKnownValues(rawCategory, knownLabels).map(normalizeFilterValue).filter(Boolean);
  if (selected.length <= 1) return items;

  const categoryByLabel = new Map(categories.map((category) => [normalizeFilterValue(category.description), category]));
  const childrenByParent = new Map<string, Category[]>();
  categories.forEach((category) => {
    if (!category.parentId) return;
    childrenByParent.set(category.parentId, [...(childrenByParent.get(category.parentId) ?? []), category]);
  });

  const allowedLabelsFor = (label: string) => {
    const root = categoryByLabel.get(label);
    const allowed = new Set<string>([label]);
    if (!root) return allowed;
    const queue = [root.id];
    const seen = new Set(queue);
    while (queue.length) {
      const current = queue.shift()!;
      (childrenByParent.get(current) ?? []).forEach((child) => {
        if (seen.has(child.id)) return;
        seen.add(child.id);
        allowed.add(normalizeFilterValue(child.description));
        queue.push(child.id);
      });
    }
    return allowed;
  };

  return items.filter((item) => {
    const values = publicationFilterValues(item, knownLabels);
    return selected.every((selectedLabel) => {
      const allowed = allowedLabelsFor(selectedLabel);
      return values.some((value) => allowed.has(value));
    });
  });
}

const SUPPORTED_PRICE_CURRENCIES = new Set<CurrencyCode>([
  "ARS", "USD", "EUR", "BRL", "CLP", "COP", "MXN", "PEN", "UYU", "JPY", "RUB",
]);

function filterItemsByPriceRange(items: Publication[], sp: SearchParams, destinationCountry: string, passportCountry: string) {
  const rawMin = spGet(sp, "priceMin")?.trim() ?? "";
  const rawMax = spGet(sp, "priceMax")?.trim() ?? "";
  const minVal = rawMin ? parseAmount(rawMin) : null;
  const maxVal = rawMax ? parseAmount(rawMax) : null;
  const hasMin = minVal != null && Number.isFinite(minVal);
  const hasMax = maxVal != null && Number.isFinite(maxVal);
  if (!hasMin && !hasMax) return items;

  const rawCurr = String(spGet(sp, "priceCurrency") ?? "").trim().toUpperCase();
  const isAll = rawCurr === "ALL";
  const targetCurrency: CurrencyCode | null = isAll
    ? null
    : SUPPORTED_PRICE_CURRENCIES.has(rawCurr as CurrencyCode)
      ? (rawCurr as CurrencyCode)
      : getDefaultCurrencyForCountry(destinationCountry || passportCountry);

  return items.filter((item) => {
    const priceNum = parseAmount(item.price);
    const mainCurrRaw = String(item.currency ?? "").trim().toUpperCase() as CurrencyCode;
    const mainCurrency = SUPPORTED_PRICE_CURRENCIES.has(mainCurrRaw) ? mainCurrRaw : null;
    const overrides = Array.isArray((item as any).fields?.priceByCurrency) ? (item as any).fields.priceByCurrency : [];
    const overrideMatch = targetCurrency
      ? overrides.find((entry: any) => String(entry?.currency ?? "").trim().toUpperCase() === targetCurrency)
      : null;
    const overrideAmt = overrideMatch ? parseAmount(String(overrideMatch.amount ?? "")) : null;

    let comparable: number | null = null;
    if (targetCurrency && overrideAmt != null && overrideAmt > 0) {
      comparable = overrideAmt;
    } else if (priceNum != null && priceNum > 0 && mainCurrency) {
      comparable =
        !targetCurrency || mainCurrency === targetCurrency
          ? priceNum
          : Math.round(convertAmount(priceNum, mainCurrency, targetCurrency) * 100) / 100;
    }

    if (comparable == null || !Number.isFinite(comparable) || comparable <= 0) return false;
    if (hasMin && comparable < minVal!) return false;
    if (hasMax && comparable > maxVal!) return false;
    return true;
  });
}

function isFeaturedPublication(item: Publication) {
  const fromRoot = Boolean((item as any)?.featured);
  const signalText = publicationTextSignals(item);
  const byText = hasKeyword(signalText, ["destacado", "destaque", "featured", "top"]);
  return fromRoot || byText;
}

function publicationPriority(item: Publication) {
  const featured = isFeaturedPublication(item) ? 1 : 0;
  if (featured) return 1;
  return 0;
}

function sortPublications(list: Publication[], sort?: string, priceCurrency?: string, prioritizeCurrency = false, shouldShuffle = false) {
  const arr = [...list];
  const effectiveSort = sort === "featured" ? "relevance" : sort;

  if (shouldShuffle && effectiveSort === "relevance") {
    const seed = new Date().getDate();
    let seedState = seed;
    const random = () => {
      const x = Math.sin(seedState++) * 10000;
      return x - Math.floor(x);
    };

    const itemsWithScores = arr.map((item) => ({
      item,
      priority: publicationPriority(item),
      score: random(),
    }));

    itemsWithScores.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.score - b.score;
    });

    return itemsWithScores.map((x) => x.item);
  }

  // precio: menor a mayor
  if (effectiveSort === "priceAsc") {
    arr.sort((a, b) => {
      const pa = priceToNumber(a);
      const pb = priceToNumber(b);
      const aWithoutNumericPrice = pa == null;
      const bWithoutNumericPrice = pb == null;

      if (aWithoutNumericPrice && bWithoutNumericPrice) {
        const paPriority = publicationPriority(a);
        const pbPriority = publicationPriority(b);
        if (pbPriority !== paPriority) return pbPriority - paPriority;
        return 0;
      }

      if (aWithoutNumericPrice) return -1;
      if (bWithoutNumericPrice) return 1;

      return pa - pb;
    });
    return arr;
  }


  // precio: mayor a menor
  if (effectiveSort === "priceDesc") {
    arr.sort((a, b) => {
      const pa = priceToNumber(a);
      const pb = priceToNumber(b);
      const aWithoutNumericPrice = pa == null;
      const bWithoutNumericPrice = pb == null;

      if (aWithoutNumericPrice && bWithoutNumericPrice) return 0;
      if (aWithoutNumericPrice) return 1;
      if (bWithoutNumericPrice) return -1;

      return pb - pa;
    });
    return arr;
  }

  // relevance/default/featured: prioridad por badges, luego más nuevos
  arr.sort((a, b) => {
    const paPriority = publicationPriority(a);
    const pbPriority = publicationPriority(b);
    if (pbPriority !== paPriority) return pbPriority - paPriority;

    if (priceCurrency && prioritizeCurrency) {
      const hasCurrency = (item: Publication) => {
        const main = String(item.currency ?? "").trim().toUpperCase() === priceCurrency.toUpperCase();
        const fields = (item.fields ?? {}) as Record<string, unknown>;
        const priceByCurrency = Array.isArray(fields.priceByCurrency) ? fields.priceByCurrency : [];
        const extra = priceByCurrency
          .map((entry) => (entry && typeof entry === "object" ? String((entry as { currency?: unknown }).currency ?? "").trim().toUpperCase() : ""))
          .filter(Boolean)
          .includes(priceCurrency.toUpperCase());
        return main || extra;
      };
      const pa = priceToNumber(a);
      const pb = priceToNumber(b);
      if (pa == null && pb != null) return -1;
      if (pb == null && pa != null) return 1;
      const aMatches = hasCurrency(a) ? 1 : 0;
      const bMatches = hasCurrency(b) ? 1 : 0;
      if (bMatches !== aMatches) return bMatches - aMatches;
    }

    const da = new Date(a?.createdAt ?? 0).getTime() || 0;
    const db = new Date(b?.createdAt ?? 0).getTime() || 0;
    return db - da;
  });

  return arr;
}

export default async function BuscarPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await Promise.resolve(searchParams);
  const destinationCountry = spGet(sp, "destinationCountry") ?? "";
  const hasDestinationSelected = Boolean(destinationCountry.trim());
  const hasUsefulSearchFilters = Boolean(
    [
      "q",
      "city",
      "category",
      "subcategory",
      "prestacion",
      "primaryGroupKey",
      "taxonomyType",
      "browse",
    ].some((key) => {
      const value = spGet(sp, key);
      return typeof value === "string" && Boolean(value.trim());
    })
  );
  const shouldActivateResults = true;
  const [categories, filterGroups] = await Promise.all([
    loadCategories(),
    loadFilterGroups(),
  ]);
  const hasPrestacionFilter = hasSelectedPrestacionFilter(sp, filterGroups);
  const normalPage = spGet(sp, "page") ?? "1";
  const prestacionesPage = spGet(sp, "prestacionesPage") ?? "1";
  const q = spGet(sp, "q")?.trim() ?? "";
  const [publicationsPayload, prestacionesPayload] = (hasPrestacionFilter || q)
    ? [await loadPublications(sp, { page: normalPage, perPage: "15", prestacionesPage: undefined }), null]
    : await Promise.all([
        loadPublications(sp, { page: normalPage, perPage: "15", excludePrimaryGroupKey: "prestacion", prestacionesPage: undefined }),
        loadPublications(sp, { page: prestacionesPage, perPage: "10", primaryGroupKey: "prestacion", prestacionesPage: undefined }),
      ]);
  const visibleBlockIds = new Set(filterGroups.map((group) => group.id));
  const publicCategories = categories.filter(
    (category) => category.isPublicVisible !== false && (!category.blockId || visibleBlockIds.has(category.blockId))
  );
  const { items, total, page, perPage, totalPages } = publicationsPayload;
  const city = spGet(sp, "city") ?? "";
  const categoryId = spGet(sp, "category") ?? "";
  const sort = spGet(sp, "sort") ?? "relevance";
  const priceCurrency = spGet(sp, "priceCurrency") ?? "";
  const hasActivePriceFilter = Boolean(
    spGet(sp, "pricePreset") || spGet(sp, "priceMin") || spGet(sp, "priceMax")
  );
  const shouldShuffle = !hasDestinationSelected && !hasUsefulSearchFilters;
  const sortedItems = q && sort === "relevance" ? items : sortPublications(items, sort, priceCurrency, hasActivePriceFilter, shouldShuffle);
  const passportCountry = spGet(sp, "country")?.trim() || "";
  const hasRangePriceFilter = Boolean(spGet(sp, "priceMin")?.trim() || spGet(sp, "priceMax")?.trim());
  const visibleSortedItems = filterItemsByPriceRange(
    filterItemsByAllSelectedCategories(sortedItems, categoryId, publicCategories),
    sp,
    destinationCountry,
    passportCountry
  );
  const prestacionesItems = prestacionesPayload ? sortPublications(prestacionesPayload.items, sort, priceCurrency, hasActivePriceFilter, shouldShuffle) : [];
  const visiblePrestacionesItems = filterItemsByPriceRange(
    filterItemsByAllSelectedCategories(prestacionesItems, categoryId, publicCategories),
    sp,
    destinationCountry,
    passportCountry
  );
  const selectedCategoryList = splitCsvWithKnownValues(
    categoryId,
    publicCategories.map((c) => c.description).filter(Boolean)
  );
  const locallyNarrowed = (!q && categoryId && selectedCategoryList.length > 1) || (hasRangePriceFilter && visibleSortedItems.length < sortedItems.length);
  const visibleTotal = locallyNarrowed ? visibleSortedItems.length : total;
  const visibleTotalPages = locallyNarrowed
    ? Math.max(1, Math.ceil(visibleTotal / perPage))
    : totalPages;

  const subcategoryId = spGet(sp, "subcategory") ?? "";
  const scopePublicationsPayload = await loadPublications(sp, { page: "1", perPage: "120", prestacionesPage: undefined });
  const scopePublications = scopePublicationsPayload.items.length
    ? filterItemsByPriceRange(filterItemsByAllSelectedCategories(scopePublicationsPayload.items, categoryId, publicCategories), sp, destinationCountry, passportCountry)
    : (hasPrestacionFilter ? visibleSortedItems : [...visibleSortedItems, ...visiblePrestacionesItems]);

  const preservedEntries = Object.entries(sp).filter(([key]) => key !== "q");

  const fixSpanishDisplayLabel = (label: string) => {
    const trimmed = String(label ?? "").trim();
    if (!trimmed) return trimmed;
    const norm = trimmed
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/\s+/g, " ");
    if (norm === "que incluye") return "Qué incluye";
    if (norm === "basica") return "Básica";
    if (norm === "ingles") return "Inglés";
    return trimmed;
  };

  const groupQueryKeyFor = (group: { key: string; taxonomyType?: string | null }) => {
    const t = String(group.taxonomyType ?? "").trim().toLowerCase();
    if (t === "actividad") return "actividad";
    if (t === "tipos") return "tipos";
    if (t === "modalidad") return "modalidad";
    if (t === "idiomas") return "idiomas";
    if (t === "prestacion") return "prestacion";
    return group.key;
  };

  const optionLabelMap = new Map<string, string>();
  const knownOptionLabelsByKey = new Map<string, string[]>();
  filterGroups.forEach((group) => {
    const qKey = groupQueryKeyFor(group);
    const registerLabel = (rawVal: string, rawLabel: string) => {
      const display = fixSpanishDisplayLabel(rawLabel);
      const normVal = normalizeFilterValue(rawVal);
      const normLbl = normalizeFilterValue(rawLabel);
      for (const k of new Set([group.key, qKey])) {
        if (!k) continue;
        if (rawVal) optionLabelMap.set(`${k}:${rawVal}`, display);
        if (normVal) optionLabelMap.set(`${k}:${normVal}`, display);
        if (normLbl) optionLabelMap.set(`${k}:${normLbl}`, display);
        if (rawLabel) {
          const list = knownOptionLabelsByKey.get(k) ?? [];
          list.push(rawLabel);
          knownOptionLabelsByKey.set(k, list);
        }
      }
    };
    group.options?.forEach((opt) => {
      registerLabel(String(opt.value ?? ""), String(opt.label ?? opt.value ?? ""));
    });
    publicCategories
      .filter((c) => c.blockId === group.id)
      .forEach((cat) => {
        registerLabel(cat.description, cat.description);
      });
  });

  const selectedFilters: string[] = [];
  if (q) selectedFilters.push(`“${q}”`);
  if (categoryId) {
    const matchedCategory = publicCategories.find(
      (category) => normalizeFilterValue(category.description) === normalizeFilterValue(categoryId)
    );
    selectedFilters.push(fixSpanishDisplayLabel(matchedCategory?.description ?? humanizeFilterValue(categoryId)));
  }
  if (subcategoryId) {
    const matchedSubcategory = publicCategories.find(
      (category) => normalizeFilterValue(category.description) === normalizeFilterValue(subcategoryId)
    );
    selectedFilters.push(fixSpanishDisplayLabel(matchedSubcategory?.description ?? humanizeFilterValue(subcategoryId)));
  }

  for (const [key, value] of Object.entries(sp)) {
    if (
      ["q", "country", "destinationCountry", "city", "category", "subcategory", "page", "prestacionesPage", "sort", "priceCurrency", "browse"].includes(key)
    )
      continue;
    const knownForKey = knownOptionLabelsByKey.get(key) ?? [];
    const rawValues = Array.isArray(value)
      ? value.filter(Boolean).flatMap((v) => splitCsvWithKnownValues(String(v), knownForKey))
      : typeof value === "string" && value
        ? splitCsvWithKnownValues(value, knownForKey)
        : [];

    if (key === "pricePreset") {
      const selectedCurrency = (
        priceCurrency && priceCurrency.toUpperCase() !== "ALL"
          ? priceCurrency.toUpperCase()
          : getDefaultCurrencyForCountry(destinationCountry || passportCountry)
      ) as CurrencyCode;
      rawValues.forEach((v) => {
        const baseLabel =
          optionLabelMap.get(`${key}:${v}`) ??
          optionLabelMap.get(`${key}:${normalizeFilterValue(String(v))}`) ??
          humanizeFilterValue(String(v));
        selectedFilters.push(formatPricePresetLabel(String(v), baseLabel, selectedCurrency));
      });
      continue;
    }

    if (key === "priceMin" || key === "priceMax") {
      continue;
    }

    rawValues.forEach((v) =>
      selectedFilters.push(
        fixSpanishDisplayLabel(
          optionLabelMap.get(`${key}:${v}`) ??
            optionLabelMap.get(`${key}:${normalizeFilterValue(String(v))}`) ??
            humanizeFilterValue(String(v))
        )
      )
    );
  }

  const rawPriceMin = spGet(sp, "priceMin")?.trim() || null;
  const rawPriceMax = spGet(sp, "priceMax")?.trim() || null;
  if (rawPriceMin || rawPriceMax) {
    const isAllCurrencies = priceCurrency.toUpperCase() === "ALL";
    const effectivePriceCurrency: CurrencyCode | "" = isAllCurrencies
      ? ""
      : ((priceCurrency ? priceCurrency.toUpperCase() : getDefaultCurrencyForCountry(destinationCountry || passportCountry)) as CurrencyCode);
    const combinedPriceLabel = formatPriceRangeLabel(rawPriceMin, rawPriceMax, effectivePriceCurrency);
    if (combinedPriceLabel) selectedFilters.push(combinedPriceLabel);
  }

  const normalizedSeen = new Set<string>();
  const dedupedFilters = selectedFilters.filter((value) => {
    const key = value
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "");
    if (normalizedSeen.has(key)) return false;
    normalizedSeen.add(key);
    return true;
  });

  const buscarJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Buscar", item: absoluteUrl("/buscar") },
        ],
      },
      {
        "@type": "CollectionPage",
        name: "Buscar oportunidades para tu viaje",
        url: absoluteUrl("/buscar"),
        inLanguage: "es",
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(buscarJsonLd) }} />
      <main className="min-h-screen bg-white">
        <PlanProvider>
          <SearchNavigationProvider>
          {/* Header full width */}
          <div id="home">
            <NavBar />
          </div>

            <div className="mx-auto max-w-6xl px-4 pb-12 pt-5">
              {/* Título + Buscador Inteligente + Breadcrumbs/Ordenar */}
              <HideOnScroll
                className="relative z-30 bg-white py-3 md:sticky md:top-[5rem]"
                threshold={80}
                mobileThreshold={80}
                mobileRevealOnScrollUp={true}
              >
                <SearchHeader passport={passportCountry} destination={destinationCountry} city={city} dedupedFilters={dedupedFilters}>
                  <OnlyAtTopSearchBar>
                    <SearchBar />
                  </OnlyAtTopSearchBar>
                </SearchHeader>
              </HideOnScroll>

              <div className="grid grid-cols-1 gap-7 md:grid-cols-[320px_1fr] items-start">
                {/* Desktop/Tablet: filtros visibles */}
                <ScrollAwareFiltersAside>
                  <Filters categories={publicCategories} filterGroups={filterGroups} scopePublications={scopePublications} />
                </ScrollAwareFiltersAside>

                <section id="resultados" className="min-w-0">
                  {shouldActivateResults ? (
                    <HideOnScroll
                      className="sticky top-[var(--tg-mobile-nav-offset,5rem)] z-20 -mx-2 mb-6 flow-root bg-white px-2 pt-2 pb-3 md:top-[var(--tg-search-sticky-top,186px)] [overflow-anchor:none] md:before:pointer-events-none md:before:absolute md:before:inset-x-0 md:before:bottom-full md:before:h-28 md:before:bg-white md:before:content-['']"
                      hiddenClassName="-translate-y-full opacity-0 pointer-events-none md:-translate-y-8"
                      threshold={80}
                      mobileThresholdVh={0.65}
                      mobileRevealOnScrollUp={true}
                    >
                      <div className="min-w-0 bg-white">
                        <ServicesPromoPanel filterGroups={filterGroups} publications={hasPrestacionFilter ? visibleSortedItems : [...visibleSortedItems, ...visiblePrestacionesItems]} />
                      </div>
                      <CompactSearchWhenScrolled>
                        <SearchForm q={q} preservedEntries={preservedEntries} />
                      </CompactSearchWhenScrolled>
                    </HideOnScroll>
                  ) : null}

                <div>
                  {shouldActivateResults ? (
                  <>
                  <div id="publicaciones-normales">
                  <ResultsGrid items={visibleSortedItems} categories={publicCategories} filterGroups={filterGroups} />

                  <PaginationControls
                    currentPage={page}
                    totalPages={visibleTotalPages}
                    totalItems={visibleTotal}
                    pageSize={perPage}
                    searchParams={sp}
                    pageParam="page"
                    anchor="publicaciones-normales"
                    label={hasPrestacionFilter ? "Paginación general de publicaciones" : "Paginación de publicaciones normales"}
                    clearParams={hasPrestacionFilter ? ["prestacionesPage"] : []}
                  />
                </div>

                {/* These two cards are always shown below the results (Figma) */}
                <ClientBottomCards emptyState={!visibleSortedItems.length && !visiblePrestacionesItems.length} />

                {!hasPrestacionFilter && prestacionesPayload ? (
                  <section id="publicaciones-prestaciones" className="mt-8">
                    {visiblePrestacionesItems.length ? <PrestacionesSectionHeader /> : null}

                    <ResultsGrid items={visiblePrestacionesItems} categories={publicCategories} filterGroups={filterGroups} />

                    <PaginationControls
                      currentPage={prestacionesPayload.page}
                      totalPages={prestacionesPayload.totalPages}
                      totalItems={prestacionesPayload.total}
                      pageSize={prestacionesPayload.perPage}
                      searchParams={sp}
                      pageParam="prestacionesPage"
                      anchor="publicaciones-prestaciones"
                      label="Paginación de publicaciones de prestaciones"
                    />
                  </section>
                ) : null}
                  </>
                  ) : (
                    <div className="rounded-3xl border border-[#BDECF2] bg-[#EFFBFD] p-6 text-center text-[#0B6B7A] shadow-sm">
                      <h2 className="text-lg font-semibold"><TranslatedText id="elegir_destino_para_oportunidades" /></h2>
                      <p className="mt-2 text-sm text-slate-600">
                        <TranslatedText id="destino_activa_publicaciones" />
                      </p>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>

          {/* Mobile: botón flotante + drawer */}
            <MobileFiltersDrawer categories={publicCategories} filterGroups={filterGroups} scopePublications={scopePublications} />

          </SearchNavigationProvider>
        </PlanProvider>

        <footer>
          <Footer />
        </footer>
      </main>
    </>
  );
}
