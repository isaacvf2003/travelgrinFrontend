"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";

import type { Category, FilterGroup, FilterOption, Publication } from "@/app/lib/types";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText } from "@/app/lib/i18nContent";
import {
  convertAmount,
  formatCommittedPriceForInput,
  formatCurrency,
  formatCurrencyOptionLabel,
  formatPriceInputDisplay,
  formatPriceRangeLabel,
  getCurrencySign,
  getDefaultCurrencyForCountry,
  normalizePriceInputForQuery,
  parseAmount,
  type CurrencyCode,
} from "@/app/lib/currency";
import { useSearchNavigation } from "./SearchNavigationContext";

function joinCsv(values: string[]) {
  return [...new Set(values)].filter(Boolean).join(",");
}

function splitCsv(v: string | null) {
  if (!v) return [];
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

function splitCsvWithKnownValues(v: string | null, knownValues: string[]) {
  const raw = String(v ?? "").trim();
  if (!raw) return [];

  const knownByKey = new Map(knownValues.map((value) => [normKey(value), value]));
  const exact = knownByKey.get(normKey(raw));
  if (exact) return [exact];

  const chunks = raw.split(",").map((chunk) => chunk.trim()).filter(Boolean);
  if (chunks.length <= 1 || !knownValues.length) return chunks;

  const values: string[] = [];
  for (let index = 0; index < chunks.length;) {
    let matchedValue = "";
    let matchedEnd = index;

    for (let end = chunks.length - 1; end >= index; end -= 1) {
      const candidate = chunks.slice(index, end + 1).join(", ");
      const known = knownByKey.get(normKey(candidate));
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

function hasCsvValue(list: string[], value: string) {
  const needle = normKey(value);
  return list.some((entry) => normKey(entry) === needle);
}

function mergeCsvValue(list: string[], value: string, checked: boolean) {
  const needle = normKey(value);
  if (checked) {
    if (list.some((entry) => normKey(entry) === needle)) return list;
    return [...list, value];
  }
  return list.filter((entry) => normKey(entry) !== needle);
}

function normKey(value: string) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[,\-/_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugifyOptionValue(value: string) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function fixSpanishFilterAccents(text: string, locale: string) {
  if (locale && locale !== "es") return text;
  const trimmed = String(text ?? "").trim();
  const key = normKey(trimmed);
  if (key === "que incluye") return "Qué incluye";
  if (key === "basica") return "Básica";
  if (key === "ingles") return "Inglés";
  return trimmed.replace(/^(¿|¡)(\p{L})/u, (_, mark, letter) => mark + letter.toUpperCase());
}

const HIDDEN_PUBLIC_PUBLICATION_TYPES = new Set(["partner", "recurso complementario"]);

function isHiddenPublicFilterOption(group: FilterGroup, valueOrLabel: string) {
  const gKey = normKey(group.key);
  const gLabel = normKey(group.label);
  if (gKey !== "tipo de publicacion" && gLabel !== "tipo de publicacion") return false;
  return HIDDEN_PUBLIC_PUBLICATION_TYPES.has(normKey(valueOrLabel));
}

function normalizeTaxonomyBucket(raw: unknown): "actividad" | "tipos" | "modalidad" | "idiomas" | "prestacion" | "category" {
  const tf = normKey(String(raw ?? ""));
  if (tf === "actividad" || tf === "actividades") return "actividad";
  if (tf === "tipo" || tf === "tipos") return "tipos";
  if (tf === "modalidad" || tf === "modalidades") return "modalidad";
  if (tf === "idioma" || tf === "idiomas") return "idiomas";
  if (tf === "prestacion" || tf === "prestaciones" || tf === "service" || tf === "services") return "prestacion";
  return "category";
}

type TaxonomyBuckets = {
  category: Set<string>;
  actividad: Set<string>;
  tipos: Set<string>;
  modalidad: Set<string>;
  idiomas: Set<string>;
  prestacion: Set<string>;
};

function addPublicationToTaxonomyBuckets(
  item: Publication,
  buckets: TaxonomyBuckets,
  knownCategoryLabels: string[],
  categoryByNormKey: Map<string, Category>,
  categoryById: Map<string, Category>
) {
  const fields = ((item as any)?.fields && typeof (item as any).fields === "object" ? (item as any).fields : {}) as Record<string, unknown>;
  const parseSelections = (val: unknown): string[] => {
    if (Array.isArray(val)) return val.flatMap((v) => splitCsvWithKnownValues(String(v ?? ""), knownCategoryLabels));
    if (typeof val === "string" && val.trim()) return splitCsvWithKnownValues(val, knownCategoryLabels);
    return [];
  };

  const addWithCategoryAncestors = (target: Set<string>, rawValues: string[], includeAncestors = false) => {
    for (const raw of rawValues) {
      const k = normKey(raw);
      if (!k) continue;
      target.add(k);
      const cat = categoryByNormKey.get(k);
      if (cat) {
        target.add(normKey(cat.description));
        target.add(normKey(cat.id));
        if (includeAncestors) {
          const seen = new Set<string>([cat.id]);
          let parentId = cat.parentId;
          while (parentId && !seen.has(parentId)) {
            seen.add(parentId);
            const parent = categoryById.get(parentId);
            if (!parent) break;
            target.add(normKey(parent.description));
            target.add(normKey(parent.id));
            parentId = parent.parentId;
          }
        }
      }
    }
  };

  // Strict per-taxonomy extraction so e.g. providerActivities ("Comercio y atención al público")
  // never cross-matches category subcategories ("Empleos temporales")
  const catRaw = [
    ...splitCsvWithKnownValues(item.category, knownCategoryLabels),
    ...splitCsvWithKnownValues(item.subcategory, knownCategoryLabels),
    ...parseSelections(fields.category),
    ...parseSelections(fields.categories),
    ...parseSelections(fields.subcategory),
    ...parseSelections(fields.subcategories),
    ...parseSelections(fields.categorySelections),
    ...parseSelections(fields.subcategorySelections),
  ];
  addWithCategoryAncestors(buckets.category, catRaw, true);

  addWithCategoryAncestors(
    buckets.actividad,
    [...parseSelections(fields.providerActivities), ...parseSelections(fields.providerActivity)],
    false
  );
  addWithCategoryAncestors(
    buckets.tipos,
    [...parseSelections(fields.providerTypes), ...parseSelections(fields.providerType)],
    false
  );
  addWithCategoryAncestors(
    buckets.modalidad,
    [...parseSelections(fields.providerModalities), ...parseSelections(fields.providerModality)],
    false
  );
  addWithCategoryAncestors(
    buckets.idiomas,
    [...parseSelections(fields.languages), ...parseSelections(item.languages)],
    false
  );
  addWithCategoryAncestors(
    buckets.prestacion,
    [
      ...parseSelections(fields.prestaciones),
      ...(String((item as any)?.primaryGroupKey ?? "") === "prestacion"
        ? [...splitCsvWithKnownValues(item.category, knownCategoryLabels), ...splitCsvWithKnownValues(item.subcategory, knownCategoryLabels)]
        : []),
    ],
    false
  );

  for (const entry of (item.filterOptions ?? []) as any[]) {
    const bucketKey = normalizeTaxonomyBucket(entry?.filterOption?.group?.taxonomyType);
    const vals = [
      String(entry?.filterOption?.label ?? ""),
      String(entry?.filterOption?.value ?? ""),
      String(entry?.filterOptionId ?? ""),
    ].filter(Boolean);
    addWithCategoryAncestors(buckets[bucketKey], vals, bucketKey === "category");
  }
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

function pricePresetIdentity(rawValue: string, rawLabel: string) {
  const compactValue = String(rawValue || rawLabel || "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, "")
    .trim();
  const labelKey = normKey(rawLabel);

  if (compactValue === "negotiable" || labelKey === "precio a convenir") return "negotiable";

  const rangeMatch = compactValue.match(/^(\d+)-(\d+)$/);
  if (rangeMatch) return `range:${rangeMatch[1]}-${rangeMatch[2]}`;

  const openMatch = compactValue.match(/^(\d+)\+$/) ?? compactValue.match(/^\+(\d+)$/);
  if (openMatch) return `open:${openMatch[1]}`;

  return normKey(rawValue || rawLabel);
}

const SUPPORTED_CURRENCIES = new Set<CurrencyCode>([
  "ARS",
  "USD",
  "EUR",
  "BRL",
  "CLP",
  "COP",
  "MXN",
  "PEN",
  "UYU",
  "JPY",
  "RUB",
]);

function toCurrencyCode(value: string | null | undefined): CurrencyCode | null {
  const code = String(value ?? "").trim().toUpperCase() as CurrencyCode;
  return SUPPORTED_CURRENCIES.has(code) ? code : null;
}

function parseMoney(value: string | null | undefined) {
  const parsed = parseAmount(value);
  return parsed == null ? NaN : parsed;
}

function getComparablePublicationPrice(item: Publication, selectedCurrency: CurrencyCode) {
  const priceNum = parseMoney((item as any).price);
  const mainCurrency = toCurrencyCode((item as any).currency);
  const targetCurrency = toCurrencyCode(selectedCurrency);
  const overrides = Array.isArray((item as any).fields?.priceByCurrency)
    ? (item as any).fields.priceByCurrency
    : [];
  const overrideForTarget = targetCurrency
    ? overrides.find((entry: any) => toCurrencyCode(entry?.currency) === targetCurrency)
    : null;
  const overrideAmount = parseMoney(String(overrideForTarget?.amount ?? ""));

  if (targetCurrency && Number.isFinite(overrideAmount)) return overrideAmount;
  if (!targetCurrency) return priceNum;
  if (!Number.isFinite(priceNum) || !mainCurrency) return priceNum;
  if (mainCurrency === targetCurrency) return priceNum;
  return Math.round(convertAmount(priceNum, mainCurrency, targetCurrency));
}

function publicationMatchesPricePreset(
  item: Publication,
  rawValue: string,
  baseLabel: string,
  selectedCurrency: CurrencyCode
) {
  const comparablePrice = getComparablePublicationPrice(item, selectedCurrency);
  const isNumeric = Number.isFinite(comparablePrice);
  const presetId = pricePresetIdentity(rawValue, baseLabel);
  const targetCurrency = toCurrencyCode(selectedCurrency);

  if (presetId === "negotiable") return !isNumeric;

  if (presetId.startsWith("range:")) {
    if (!isNumeric) return false;
    const [minStr, maxStr] = presetId.slice("range:".length).split("-");
    const rawMin = Number(minStr);
    const rawMax = Number(maxStr);
    const min = targetCurrency ? Math.round(convertAmount(rawMin, "ARS", targetCurrency)) : rawMin;
    const max = targetCurrency ? Math.round(convertAmount(rawMax, "ARS", targetCurrency)) : rawMax;
    return comparablePrice >= min && comparablePrice <= max;
  }

  if (presetId.startsWith("open:")) {
    if (!isNumeric) return false;
    const rawMin = Number(presetId.slice("open:".length));
    const min = targetCurrency ? Math.round(convertAmount(rawMin, "ARS", targetCurrency)) : rawMin;
    return comparablePrice >= min;
  }

  return false;
}

function toSentenceCase(text: string) {
  if (!text) return "";
  return text.replace(/^(¿?¡?)(\p{L})/u, (_, prefix, letter) => prefix + letter.toUpperCase());
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-black/10 py-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-sm font-semibold text-[#0B2B30]">{title}</span>
        <span className="grid h-8 w-8 place-items-center text-[#0097B4] transition">
          {open ? <ChevronDown className="h-[22px] w-[22px]" strokeWidth={2.4} /> : <ChevronRight className="h-[22px] w-[22px]" strokeWidth={2.4} />}
        </span>
      </button>
      {open ? <div className="mt-3 space-y-2">{children}</div> : null}
    </div>
  );
}

function OptionRow({
  checked,
  label,
  onChange,
  indent = false,
  hasChildren = false,
  childrenOpen = false,
  onToggleChildren,
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
  indent?: boolean;
  hasChildren?: boolean;
  childrenOpen?: boolean;
  onToggleChildren?: () => void;
}) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-2 text-sm text-[#4B5C60] ${
        indent ? "pl-5" : ""
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-black/20 accent-[#00A9C6]"
      />
      <span className="flex-1">{label}</span>
      {hasChildren ? (
        <button
          type="button"
          aria-label={childrenOpen ? "Ocultar subcategorias" : "Mostrar subcategorias"}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggleChildren?.();
          }}
          className="grid h-8 w-8 shrink-0 place-items-center text-[#0097B4] transition"
        >
          {childrenOpen ? <ChevronDown className="h-[22px] w-[22px]" strokeWidth={2.4} /> : <ChevronRight className="h-[22px] w-[22px]" strokeWidth={2.4} />}
        </button>
      ) : null}
    </label>
  );
}

function taxonomyTypeQueryKey(group: FilterGroup) {
  const tf = normKey(String(group.taxonomyType ?? ""));
  const aliasMap: Record<string, string> = {
    actividad: "actividad",
    tipo: "tipos",
    tipos: "tipos",
    modalidad: "modalidad",
    modalidades: "modalidad",
    idioma: "idiomas",
    idiomas: "idiomas",
    prestacion: "prestacion",
    prestaciones: "prestacion",
    categoria: "categoria",
    categorias: "categoria",
  };
  return aliasMap[tf] ?? group.key;
}


function relatedQueryKeys(key: string) {
  const normalized = normKey(key);
  if (normalized === "idioma" || normalized === "idiomas") return ["idioma", "idiomas"];
  if (normalized === "tipo" || normalized === "tipos") return ["tipo", "tipos"];
  if (normalized === "categoria" || normalized === "categorias") return ["categoria", "categorias"];
  if (normalized === "prestacion" || normalized === "prestaciones") return ["prestacion", "prestaciones"];
  if (normalized === "modalidad" || normalized === "modalidades") return ["modalidad", "modalidades"];
  return [key];
}


function isPrestacionesGroup(group: FilterGroup) {
  const key = normKey(group.key);
  const label = normKey(group.label);
  const taxonomy = normKey(String(group.taxonomyType ?? ""));
  return ["prestacion", "prestaciones", "service", "services"].includes(key)
    || ["prestacion", "prestaciones", "service", "services"].includes(label)
    || ["prestacion", "prestaciones", "service", "services"].includes(taxonomy);
}

function isCategoryGroup(group: FilterGroup) {
  const key = normKey(group.key);
  if (key === "price") return false;

  const label = normKey(group.label);
  const taxonomy = normKey(String(group.taxonomyType ?? ""));
  return ["category", "categories", "categoria", "categorias"].includes(key)
    || ["category", "categories", "categoria", "categorias"].includes(label)
    || ["category", "categories", "categoria", "categorias"].includes(taxonomy);
}

function buildTree(options: FilterOption[]) {
  const byParent = new Map<string | null, FilterOption[]>();
  for (const o of options) {
    const k = o.parentId ?? null;
    byParent.set(k, [...(byParent.get(k) ?? []), o]);
  }
  const sort = (arr: FilterOption[]) => arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label));
  for (const [k, v] of byParent) byParent.set(k, sort(v));
  return byParent;
}

export default function Filters({
  categories,
  filterGroups,
  scopePublications,
}: {
  categories: Category[];
  filterGroups: FilterGroup[];
  scopePublications?: Publication[];
}) {
  const { locale, t } = useTranslation();
  const { params: optimisticParams, applySearchParams, isNavigating } = useSearchNavigation();
  const [expandedCategoryGroups, setExpandedCategoryGroups] = useState<Record<string, boolean>>({});
  const [expandedFilterGroups, setExpandedFilterGroups] = useState<Record<string, boolean>>({});
  const [expandedSubcategoryRows, setExpandedSubcategoryRows] = useState<Record<string, boolean>>({});
  const [expandedFilterChildrenRows, setExpandedFilterChildrenRows] = useState<Record<string, boolean>>({});
  const [showAllFilterBlocks, setShowAllFilterBlocks] = useState(true);
  const [rangeDrafts, setRangeDrafts] = useState<Record<string, string>>({});
  const rangeTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const focusedRangeKeyRef = useRef<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      Object.values(rangeTimersRef.current).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    setRangeDrafts((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const fieldKey of Object.keys(next)) {
        if (focusedRangeKeyRef.current === fieldKey) continue;
        if (rangeTimersRef.current[fieldKey]) continue;
        const committed = optimisticParams.get(fieldKey) ?? "";
        if (next[fieldKey] !== committed) {
          delete next[fieldKey];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [optimisticParams]);

  useEffect(() => {
    const cardEl = cardRef.current;
    if (!cardEl) return;

    const handleWheel = (e: WheelEvent) => {
      const scrollEl = scrollContainerRef.current;
      if (!scrollEl) return;
      const canScroll = scrollEl.scrollHeight > scrollEl.clientHeight;
      if (!canScroll) return;

      const target = e.target as Node | null;
      const isInsideScroll = target ? scrollEl.contains(target) : false;

      if (!isInsideScroll) {
        e.preventDefault();
        e.stopPropagation();
        scrollEl.scrollTop += e.deltaY;
        return;
      }

      const atTop = scrollEl.scrollTop <= 0 && e.deltaY < 0;
      const atBottom = scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 1 && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    cardEl.addEventListener("wheel", handleWheel, { passive: false });
    return () => cardEl.removeEventListener("wheel", handleWheel);
  }, []);

  const isApplying = isNavigating;
  const categoryLabels = useMemo(() => categories.map((category) => category.description).filter(Boolean), [categories]);
  const splitCategoryCsv = (value: string | null) => splitCsvWithKnownValues(value, categoryLabels);

  const hasActiveFacetFilter = useMemo(() => {
    const nonFacetKeys = new Set(["country", "page", "prestacionesPage", "sort", "priceCurrency", "autoCategory", "facets"]);
    for (const [key, value] of optimisticParams.entries()) {
      if (!nonFacetKeys.has(key) && String(value ?? "").trim()) return true;
    }
    return false;
  }, [optimisticParams]);

  const availableBuckets = useMemo((): TaxonomyBuckets | null => {
    if (!scopePublications) return null;
    const buckets: TaxonomyBuckets = {
      category: new Set<string>(),
      actividad: new Set<string>(),
      tipos: new Set<string>(),
      modalidad: new Set<string>(),
      idiomas: new Set<string>(),
      prestacion: new Set<string>(),
    };
    const categoryById = new Map<string, Category>(categories.map((c) => [c.id, c]));
    const categoryByNormKey = new Map<string, Category>();
    for (const c of categories) {
      if (c.description) categoryByNormKey.set(normKey(c.description), c);
      if (c.id) categoryByNormKey.set(normKey(c.id), c);
      if (c.descriptionI18n && typeof c.descriptionI18n === "object") {
        Object.values(c.descriptionI18n).forEach((v) => {
          if (typeof v === "string" && v.trim()) categoryByNormKey.set(normKey(v), c);
        });
      }
    }

    for (const pub of scopePublications) {
      addPublicationToTaxonomyBuckets(pub, buckets, categoryLabels, categoryByNormKey, categoryById);
    }
    return buckets;
  }, [scopePublications, categories, categoryLabels]);

  const getAvailableSetForGroup = (group: FilterGroup): Set<string> | null => {
    if (!availableBuckets) return null;
    const bucketKey = normalizeTaxonomyBucket(group.taxonomyType);
    const gKey = normKey(group.key);
    const gLabel = normKey(group.label);
    // "Qué incluye" (recursos-complementarios-incluidos) holds prestaciones-type categories even if block taxonomy is categoria
    if (
      bucketKey === "prestacion" ||
      gKey.includes("recurso") ||
      gKey.includes("incluy") ||
      gLabel.includes("incluy")
    ) {
      return new Set<string>([...availableBuckets.prestacion, ...availableBuckets.category]);
    }
    return availableBuckets[bucketKey];
  };

  // Only URL-backed selections are applied filters. AI intent is used for ranking, not checkbox state.
  const activeCategoryList = useMemo(() => splitCategoryCsv(optimisticParams.get("category")), [optimisticParams, categoryLabels]);
  const activeSubcategoryList = useMemo(() => splitCategoryCsv(optimisticParams.get("subcategory")), [optimisticParams, categoryLabels]);

  const setParamCsv = (key: string, value: string, checked: boolean) => {
    applySearchParams((next) => {
      const aliases = relatedQueryKeys(key);
      const isCat = key === "category";
      const isSub = key === "subcategory";
      if (isCat || isSub) next.set("autoCategory","off");
      const mergedCurrentValues = aliases.flatMap((alias) => {
        if (alias === "category") return isCat ? activeCategoryList : splitCategoryCsv(next.get(alias));
        if (alias === "subcategory") return isSub ? activeSubcategoryList : splitCategoryCsv(next.get(alias));
        return splitCsv(next.get(alias));
      });
      const nextValues = joinCsv(mergeCsvValue(mergedCurrentValues, value, checked));

      aliases.forEach((alias) => next.delete(alias));

      if (nextValues) next.set(key, nextValues);
      else next.delete(key);
      next.delete("page");
      next.delete("prestacionesPage");
    });
  };

  const setParam = (key: string, value: string) => {
    if (rangeTimersRef.current[key]) {
      clearTimeout(rangeTimersRef.current[key]);
      delete rangeTimersRef.current[key];
    }
    setRangeDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    applySearchParams((next) => {
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
      next.delete("prestacionesPage");
    });
  };

  const activePriceCurrency = useMemo((): CurrencyCode | "" => {
    const raw = String(optimisticParams.get("priceCurrency") ?? "").trim().toUpperCase();
    if (raw === "ALL") return "";
    if (raw && SUPPORTED_CURRENCIES.has(raw as CurrencyCode)) return raw as CurrencyCode;
    return getDefaultCurrencyForCountry(
      optimisticParams.get("destinationCountry") || optimisticParams.get("country")
    );
  }, [optimisticParams]);

  const getRangeValue = (key: string) => {
    if (key in rangeDrafts) return rangeDrafts[key];
    const committed = optimisticParams.get(key) ?? "";
    if (key === "priceMin" || key === "priceMax") {
      return formatCommittedPriceForInput(committed);
    }
    return committed;
  };

  const commitRangeParam = (key: string, rawValue: string) => {
    if (rangeTimersRef.current[key]) {
      clearTimeout(rangeTimersRef.current[key]);
      delete rangeTimersRef.current[key];
    }
    const isPriceKey = key === "priceMin" || key === "priceMax";
    const clean = isPriceKey ? normalizePriceInputForQuery(rawValue) : rawValue.replace(/[^\d]/g, "");
    const committed = optimisticParams.get(key) ?? "";
    const shouldSyncCurrency = isPriceKey && Boolean(clean) && Boolean(activePriceCurrency) && !optimisticParams.get("priceCurrency");
    if (clean === committed && !shouldSyncCurrency) {
      setRangeDrafts((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    applySearchParams((next) => {
      if (clean) {
        next.set(key, clean);
        if (isPriceKey && activePriceCurrency && !next.get("priceCurrency")) {
          next.set("priceCurrency", activePriceCurrency);
        }
      } else {
        next.delete(key);
      }
      next.delete("page");
      next.delete("prestacionesPage");
    });
  };

  const handleRangeChange = (key: string, rawValue: string) => {
    const isPriceKey = key === "priceMin" || key === "priceMax";
    const displayValue = isPriceKey ? formatPriceInputDisplay(rawValue) : rawValue.replace(/[^\d]/g, "");
    setRangeDrafts((prev) => ({ ...prev, [key]: displayValue }));
    if (rangeTimersRef.current[key]) {
      clearTimeout(rangeTimersRef.current[key]);
    }
    rangeTimersRef.current[key] = setTimeout(() => {
      delete rangeTimersRef.current[key];
      commitRangeParam(key, displayValue);
    }, 550);
  };

  const clearAll = () => {
    Object.values(rangeTimersRef.current).forEach((timer) => clearTimeout(timer));
    rangeTimersRef.current = {};
    setRangeDrafts({});
    applySearchParams((current) => {
      const preserveKeys = new Set(["country", "destinationCountry"]);
      const preserved = new URLSearchParams();

      current.forEach((value, key) => {
        if (!preserveKeys.has(key)) return;
        if (!value) return;
        preserved.set(key, value);
      });

      Array.from(current.keys()).forEach((key) => current.delete(key));
      preserved.forEach((value, key) => current.set(key, value));
      current.delete("page");
      current.delete("prestacionesPage");
    });
  };

  const categoryTreeByBlock = useMemo(() => {
    const map = new Map<string, { roots: Category[]; childrenBy: Map<string, Category[]> }>();
    const visibleCategories = categories.filter((c) => c.isPublicVisible !== false && c.blockId);
    const grouped = new Map<string, Category[]>();
    visibleCategories.forEach((category) => {
      const blockId = String(category.blockId);
      grouped.set(blockId, [...(grouped.get(blockId) ?? []), category]);
    });
    grouped.forEach((blockCategories, blockId) => {
      const roots = blockCategories
        .filter((category) => !category.parentId)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
      const childrenBy = new Map<string, Category[]>();
      blockCategories.forEach((category) => {
        if (!category.parentId) return;
        childrenBy.set(category.parentId, [...(childrenBy.get(category.parentId) ?? []), category]);
      });
      childrenBy.forEach((children, key) => {
        childrenBy.set(
          key,
          [...children].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""))
        );
      });
      map.set(blockId, { roots, childrenBy });
    });
    return map;
  }, [categories]);

  const buildMergedOptionsForGroup = (group: FilterGroup): FilterOption[] => {
    const rawOptions = group.options ?? [];
    const catTree = categoryTreeByBlock.get(group.id);
    if (!catTree?.roots.length) return rawOptions;

    const existingByNorm = new Map<string, FilterOption>();
    rawOptions.forEach((opt) => {
      const kVal = normKey(opt.value);
      const kLbl = normKey(opt.label);
      if (kVal) existingByNorm.set(kVal, opt);
      if (kLbl) existingByNorm.set(kLbl, opt);
    });

    const merged: FilterOption[] = [];
    const seenKeys = new Set<string>();
    const pushUnique = (opt: FilterOption) => {
      const k = normKey(opt.label || opt.value);
      if (!k || seenKeys.has(k)) return;
      seenKeys.add(k);
      merged.push(opt);
    };

    catTree.roots.forEach((root, rIdx) => {
      const matchedOpt = existingByNorm.get(normKey(root.description));
      const safeValue = matchedOpt?.value || slugifyOptionValue(root.description) || root.description;
      const rootId = matchedOpt?.id || root.id;
      pushUnique({
        id: rootId,
        groupId: group.id,
        label: root.description,
        labelI18n: root.descriptionI18n ?? matchedOpt?.labelI18n ?? null,
        value: safeValue,
        order: root.order ?? matchedOpt?.order ?? rIdx,
        parentId: null,
      });

      const children = catTree.childrenBy.get(root.id) ?? [];
      children.forEach((child, cIdx) => {
        const matchedChild = existingByNorm.get(normKey(child.description));
        pushUnique({
          id: matchedChild?.id || child.id,
          groupId: group.id,
          label: child.description,
          labelI18n: child.descriptionI18n ?? matchedChild?.labelI18n ?? null,
          value: matchedChild?.value || slugifyOptionValue(child.description) || child.description,
          order: child.order ?? matchedChild?.order ?? cIdx,
          parentId: rootId,
        });
      });
    });

    rawOptions.forEach((opt) => pushUnique(opt));
    return merged;
  };

  const selectedChips = useMemo(() => {
    const chips: { label: string; key: string; value?: string }[] = [];
    activeCategoryList.forEach((value) => {
      const match = categories.find((c) => normKey(c.description) === normKey(value));
      const label = fixSpanishFilterAccents(match ? pickI18nText(match.descriptionI18n ?? null, locale, value) : value, locale);
      chips.push({ label, key: "category", value });
    });
    activeSubcategoryList.forEach((value) => {
      const match = categories.find((c) => normKey(c.description) === normKey(value));
      const label = fixSpanishFilterAccents(match ? pickI18nText(match.descriptionI18n ?? null, locale, value) : value, locale);
      chips.push({ label, key: "subcategory", value });
    });

    filterGroups.forEach((group) => {
      if (group.key === "price") {
        const selectedCurrency = activePriceCurrency;
        const presetCurrency = (selectedCurrency || "ARS") as CurrencyCode;
        const pricePresets = splitCsv(optimisticParams.get("pricePreset"));
        pricePresets.forEach((value) => {
          const matched = group.options?.find((opt) => opt.value === value);
          const baseLabel = matched ? pickI18nText(matched.labelI18n ?? null, locale, matched.label) : value;
          const label = formatPricePresetLabel(String(value), baseLabel, presetCurrency);
          chips.push({ label, key: "pricePreset", value });
        });
        const priceMin = optimisticParams.get("priceMin");
        const priceMax = optimisticParams.get("priceMax");
        if (priceMin && priceMax) {
          const rangeLabel = formatPriceRangeLabel(priceMin, priceMax, selectedCurrency, {
            minPrefix: t("precio_minimo_label"),
            maxPrefix: t("precio_maximo_label"),
          });
          if (rangeLabel) chips.push({ label: rangeLabel, key: "priceRange" });
        } else if (priceMin) {
          const minLabel = formatPriceRangeLabel(priceMin, null, selectedCurrency, {
            minPrefix: t("precio_minimo_label"),
            maxPrefix: t("precio_maximo_label"),
          });
          if (minLabel) chips.push({ label: minLabel, key: "priceMin" });
        } else if (priceMax) {
          const maxLabel = formatPriceRangeLabel(null, priceMax, selectedCurrency, {
            minPrefix: t("precio_minimo_label"),
            maxPrefix: t("precio_maximo_label"),
          });
          if (maxLabel) chips.push({ label: maxLabel, key: "priceMax" });
        }
        return;
      }

      if (group.type === "range") {
        const minKey = `${group.key}Min`;
        const maxKey = `${group.key}Max`;
        const minVal = optimisticParams.get(minKey);
        const maxVal = optimisticParams.get(maxKey);
        const groupLabel = pickI18nText(group.labelI18n ?? null, locale, group.label);
        if (minVal) chips.push({ label: `${groupLabel} mín: ${minVal}`, key: minKey });
        if (maxVal) chips.push({ label: `${groupLabel} máx: ${maxVal}`, key: maxKey });
        return;
      }

      const queryKey = taxonomyTypeQueryKey(group);
      const mergedOpts = buildMergedOptionsForGroup(group);
      const values = splitCsvWithKnownValues(optimisticParams.get(queryKey), mergedOpts.map((o) => o.label));
      values.forEach((value) => {
        const matched = mergedOpts.find((opt) => normKey(opt.value) === normKey(value) || normKey(opt.label) === normKey(value));
        const label = fixSpanishFilterAccents(
          matched ? pickI18nText(matched.labelI18n ?? null, locale, matched.label) : value,
          locale
        );
        chips.push({ label, key: queryKey, value });
      });
    });

    const seen = new Set<string>();
    return chips.filter((chip) => {
      const key = chip.label
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [optimisticParams, filterGroups, categories, categoryTreeByBlock, locale, t, activeCategoryList, activeSubcategoryList]);

  const orderedGroups = useMemo(() => {
    return [...filterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [filterGroups]);

  const groupsForSidebar = useMemo(() => {
    return orderedGroups
      .filter((group) => {
        if (group.key === "price") return false;
        const groupAvail = getAvailableSetForGroup(group);
        if (isCategoryGroup(group)) {
          const tree = categoryTreeByBlock.get(group.id);
          if (!tree?.roots.length) return false;
          const selectedRootDescriptions = [...activeCategoryList.map(normKey), ...tree.roots.filter(root => (tree.childrenBy.get(root.id) ?? []).some(child=>hasCsvValue(activeSubcategoryList,child.description))).map(root=>normKey(root.description))];
          const visibleRoots = tree.roots.filter(
            (r) =>
              selectedRootDescriptions.includes(normKey(r.description)) ||
              !isHiddenPublicFilterOption(group, r.description)
          );
          if (!visibleRoots.length) return false;
          if (!groupAvail) return true;
          return visibleRoots.some(
            (r) =>
              selectedRootDescriptions.includes(normKey(r.description)) ||
              selectedRootDescriptions.includes(normKey(r.id)) ||
              groupAvail.has(normKey(r.description)) ||
              groupAvail.has(normKey(r.id))
          );
        }
        if (group.type === "range" || group.key === "price") return Boolean(scopePublications?.length || optimisticParams.get(`${group.key}Min`) || optimisticParams.get(`${group.key}Max`) || !availableBuckets);
        const mergedOptions = buildMergedOptionsForGroup(group);
        if (!mergedOptions.length) return false;
        const queryKey = taxonomyTypeQueryKey(group);
        const selectedValues = splitCsvWithKnownValues(
          optimisticParams.get(queryKey),
          mergedOptions.map((o) => o.label)
        ).map(normKey);
        const visibleOpts = mergedOptions.filter(
          (o) =>
            selectedValues.includes(normKey(o.value)) ||
            selectedValues.includes(normKey(o.label)) ||
            (!isHiddenPublicFilterOption(group, o.value) && !isHiddenPublicFilterOption(group, o.label))
        );
        if (!visibleOpts.length) return false;
        if (!groupAvail) return true;
        if (selectedValues.length) return true;
        return visibleOpts.some(
          (o) =>
            groupAvail.has(normKey(o.value)) ||
            groupAvail.has(normKey(o.label)) ||
            groupAvail.has(normKey(o.id))
        );
      });
  }, [orderedGroups, categoryTreeByBlock, availableBuckets, optimisticParams, activeCategoryList, activeSubcategoryList, scopePublications]);

  const visibleSidebarGroups = useMemo(() => {
    if (showAllFilterBlocks) return groupsForSidebar;
    return groupsForSidebar.filter((group, idx) => {
      if (idx < 3) return true;
      if (isCategoryGroup(group)) {
        const tree = categoryTreeByBlock.get(group.id);
        return tree?.roots.some((r) => hasCsvValue(activeCategoryList, r.description)) || false;
      }
      const qKey = taxonomyTypeQueryKey(group);
      const vals = splitCsv(optimisticParams.get(qKey));
      return vals.length > 0;
    });
  }, [showAllFilterBlocks, groupsForSidebar, categoryTreeByBlock, activeCategoryList, optimisticParams]);

  const hiddenSidebarGroupsCount = Math.max(groupsForSidebar.length - 3, 0);
  const applyingFiltersLabel =
    locale === "en"
      ? "Applying filters…"
      : locale === "pt"
        ? "Aplicando filtros…"
        : locale === "it"
          ? "Applicazione filtri…"
          : "Aplicando filtros…";
  const showMoreLabel =
    locale === "en"
      ? `Show more filters (${hiddenSidebarGroupsCount})`
      : locale === "pt"
        ? `Ver mais filtros (${hiddenSidebarGroupsCount})`
        : locale === "it"
          ? `Mostra più filtri (${hiddenSidebarGroupsCount})`
          : `Ver más filtros (${hiddenSidebarGroupsCount})`;
  const showLessLabel =
    locale === "en"
      ? "Show fewer filters"
      : locale === "pt"
        ? "Ver menos filtros"
        : locale === "it"
          ? "Mostra meno filtri"
          : "Ver menos filtros";


  return (
    <div
      ref={cardRef}
      className="flex max-h-[calc(100svh-7rem)] md:max-h-[var(--filters-max-h,calc(100dvh-15rem))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_14px_50px_rgba(0,0,0,0.06)] overscroll-contain"
    >
      <div className="shrink-0 border-b border-[#D8E2E5] bg-white p-5 pb-4">
        <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-[#00A9C6]">{toSentenceCase(t("filtros_label"))}</div>
          {selectedChips.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedChips.map((chip) => (
                <button
                  key={`${chip.key}-${chip.value ?? chip.label}`}
                  type="button"
                  onClick={() => {
                    if (chip.key === "priceRange") {
                      ["priceMin", "priceMax"].forEach((k) => {
                        if (rangeTimersRef.current[k]) {
                          clearTimeout(rangeTimersRef.current[k]);
                          delete rangeTimersRef.current[k];
                        }
                      });
                      setRangeDrafts((prev) => {
                        const next = { ...prev };
                        delete next.priceMin;
                        delete next.priceMax;
                        return next;
                      });
                      applySearchParams((next) => {
                        next.delete("priceMin");
                        next.delete("priceMax");
                        next.delete("page");
                        next.delete("prestacionesPage");
                      });
                    } else if (chip.value) {
                      setParamCsv(chip.key, chip.value, false);
                    } else {
                      setParam(chip.key, "");
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-[#00A9C6]/30 bg-[#00A9C6]/10 px-3 py-1 text-xs text-[#0B2B30] transition hover:bg-[#00A9C6]/20"
                >
                  <span>{chip.label}</span>
                  <span className="text-[#00A9C6]">×</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={clearAll}
          className="rounded-full border border-[#00A9C6] px-4 py-1 text-sm text-[#00A9C6] hover:bg-[#00A9C6]/10"
        >
          {t("limpiar")}
        </button>
        </div>
      </div>
      <div
        ref={scrollContainerRef}
        dir="rtl"
        className="min-h-0 flex-1 pb-5 pt-4 overflow-y-auto overscroll-contain transition-all pl-2 pr-5 [scrollbar-width:thin] [scrollbar-color:#00A9C680_transparent] [&::-webkit-scrollbar]:w-[3px] [&::-webkit-scrollbar-track]:my-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#00A9C6]/60 hover:[&::-webkit-scrollbar-thumb]:bg-[#00A9C6]"
      >
      <div dir="ltr" className="space-y-4">
      {isApplying ? (
        <div className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-[#00A9C6]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {applyingFiltersLabel}
        </div>
      ) : null}

      {/* Grupos dinámicos (DB) */}
      {visibleSidebarGroups.map((group) => {
        const key = group.key;
        const queryKey = taxonomyTypeQueryKey(group);
        const options = group.options ?? [];

        if (isCategoryGroup(group)) {
          const tree = categoryTreeByBlock.get(group.id);
          if (!tree?.roots.length) return null;
          const groupAvail = getAvailableSetForGroup(group);

          const selectedRootDescriptions = [...activeCategoryList.map(normKey), ...tree.roots.filter(root => (tree.childrenBy.get(root.id) ?? []).some(child=>hasCsvValue(activeSubcategoryList,child.description))).map(root=>normKey(root.description))];
          let availableRoots = tree.roots.filter(
            (r) =>
              selectedRootDescriptions.includes(normKey(r.description)) ||
              !isHiddenPublicFilterOption(group, r.description)
          );

          if (groupAvail) {
            const selectedRoots = availableRoots.filter((r) =>
              selectedRootDescriptions.includes(normKey(r.description)) || selectedRootDescriptions.includes(normKey(r.id))
            );
            const matchingRoots = availableRoots.filter((r) => {
              const isSel = selectedRootDescriptions.includes(normKey(r.description)) || selectedRootDescriptions.includes(normKey(r.id));
              if (isSel) return false;
              return groupAvail.has(normKey(r.description)) || groupAvail.has(normKey(r.id));
            });
            availableRoots = [...selectedRoots, ...matchingRoots];
          }

          if (!availableRoots.length) return null;

          const isExpanded = expandedCategoryGroups[group.id] === true || availableRoots.some((root) => hasCsvValue(activeCategoryList, root.description));
          const visibleRoots = isExpanded ? availableRoots : availableRoots.slice(0, 3);
          return (
            <Section
              key={group.id}
              title={toSentenceCase(fixSpanishFilterAccents(pickI18nText(group.labelI18n ?? null, locale, group.label), locale))}
              defaultOpen
            >
              {visibleRoots.map((root) => {
                const rootSelected = hasCsvValue(activeCategoryList, root.description);
                const childOptions = tree.childrenBy.get(root.id) ?? [];
                const filteredChildOptions = groupAvail
                  ? childOptions.filter((child) => {
                      const childSelected = hasCsvValue(activeSubcategoryList, child.description);
                      return childSelected || groupAvail.has(normKey(child.description)) || groupAvail.has(normKey(child.id));
                    })
                  : childOptions;
                const rootHasChildren = filteredChildOptions.length > 0;
                const childSelections = filteredChildOptions.filter((child) =>
                  hasCsvValue(activeSubcategoryList, child.description)
                );
                const subRowKey = `${group.id}:${root.id}`;
                const isSubExpanded = expandedSubcategoryRows[subRowKey] === true;
                const showChildren = rootSelected || childSelections.length > 0 || isSubExpanded;
                const visibleChildren = isSubExpanded ? filteredChildOptions : filteredChildOptions.slice(0, 2);
                return (
                  <div key={root.id} className="space-y-2">
                    <OptionRow
                      checked={rootSelected}
                      label={fixSpanishFilterAccents(pickI18nText(root.descriptionI18n ?? null, locale, root.description), locale)}
                      hasChildren={rootHasChildren}
                      childrenOpen={showChildren}
                      onToggleChildren={() => setExpandedSubcategoryRows((prev) => ({ ...prev, [subRowKey]: !isSubExpanded }))}
                      onChange={(ck) => setParamCsv("category", root.description, ck)}
                    />
                    {showChildren
                      ? visibleChildren.map((child) => {
                          const childSelected = hasCsvValue(activeSubcategoryList, child.description);
                          return (
                            <OptionRow
                              key={child.id}
                              indent
                              checked={childSelected}
                              label={fixSpanishFilterAccents(pickI18nText(child.descriptionI18n ?? null, locale, child.description), locale)}
                              onChange={(ck) => setParamCsv("subcategory", child.description, ck)}
                            />
                          );
                        })
                      : null}
                    {showChildren && filteredChildOptions.length > 2 ? (
                      <button
                        type="button"
                        onClick={() => setExpandedSubcategoryRows((prev) => ({ ...prev, [subRowKey]: !isSubExpanded }))}
                        className="ml-5 text-xs font-semibold text-[#00A9C6] hover:underline"
                      >
                        {isSubExpanded ? "Ver menos subcategorías" : `Ver más subcategorías (${filteredChildOptions.length - 2})`}
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {availableRoots.length > 3 ? (
                <button
                  type="button"
                  onClick={() => setExpandedCategoryGroups((prev) => ({ ...prev, [group.id]: !isExpanded }))}
                  className="mt-1 text-xs font-semibold text-[#00A9C6] hover:underline"
                >
                  {isExpanded ? "Ver menos" : `Ver más (${availableRoots.length - 3})`}
                </button>
              ) : null}
            </Section>
          );
        }

        // Precio (configurable desde el admin).
        if (key === "price") {
          const selectedCurrency = activePriceCurrency;
          const presetCurrency = (selectedCurrency || "ARS") as CurrencyCode;
          const currencyPrefix = selectedCurrency
            ? `${selectedCurrency} ${getCurrencySign(selectedCurrency)}`
            : "$";
          const basePresets = options
            .filter((opt) => !String(opt.value ?? "").toLowerCase().startsWith("currency:"))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          const fallbackPresets = [
            { value: "150000-250000", label: "ARS $150.000 - ARS $250.000" },
            { value: "250000-350000", label: "ARS $250.000 - ARS $350.000" },
            { value: "350000-650000", label: "ARS $350.000 - ARS $650.000" },
            { value: "800000+", label: "+ ARS $800.000" },
            { value: "negotiable", label: "Precio a convenir" },
          ];
          const seenPresetKeys = new Set<string>();
          const uniquePresets = (basePresets.length ? basePresets : fallbackPresets).filter((preset) => {
            const raw = String(preset.value ?? "");
            const baseLabel = pickI18nText("labelI18n" in preset ? preset.labelI18n ?? null : null, locale, preset.label ?? raw);
            const presetKey = pricePresetIdentity(raw, baseLabel);
            if (!presetKey || seenPresetKeys.has(presetKey)) return false;
            seenPresetKeys.add(presetKey);
            return true;
          });
          const presets = uniquePresets.map((preset) => {
            const raw = String(preset.value ?? "");
            const baseLabel = pickI18nText("labelI18n" in preset ? preset.labelI18n ?? null : null, locale, preset.label ?? raw);
            return { ...preset, baseLabel, label: formatPricePresetLabel(raw, baseLabel, presetCurrency) };
          });
          const selectedPricePresets = splitCsv(optimisticParams.get("pricePreset"));
          const visiblePresets = hasActiveFacetFilter && scopePublications
            ? presets.filter(
                (p) =>
                  hasCsvValue(selectedPricePresets, p.value) ||
                  scopePublications.some((pub) =>
                    publicationMatchesPricePreset(pub, p.value, p.baseLabel, presetCurrency)
                  )
              )
            : presets;
          const optionCurrencies = options
            .filter((opt) => String(opt.value ?? "").toLowerCase().startsWith("currency:"))
            .map((opt) => String(opt.value).split(":")[1]?.trim().toUpperCase())
            .filter(Boolean) as string[];
          const currencyList = [...new Set(["ARS", "USD", "EUR", "BRL", "CLP", "COP", "MXN", "PEN", "UYU", "JPY", "RUB", ...optionCurrencies])];
          return (
            <Section
              key={group.id}
              title={pickI18nText(group.labelI18n ?? null, locale, group.label)}
              defaultOpen
            >
              {visiblePresets.length ? (
                <div className="space-y-2">
                  {visiblePresets.map((p) => {
                    const selected = hasCsvValue(selectedPricePresets, p.value);
                    return (
                      <OptionRow
                        key={p.value}
                        checked={selected}
                        label={p.label}
                        onChange={(ck) => setParamCsv("pricePreset", p.value, ck)}
                      />
                    );
                  })}
                </div>
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-[#6B7C80]">{t("filtro_minimo")}</div>
                  <div className="mt-1 flex items-center rounded-lg border border-black/10 bg-white px-2.5 focus-within:border-[#00A9C6]">
                    <span className="shrink-0 select-none pr-1.5 text-[11px] font-semibold text-[#6B7C80]">
                      {currencyPrefix}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={getRangeValue("priceMin")}
                      onFocus={() => { focusedRangeKeyRef.current = "priceMin"; }}
                      onChange={(e) => handleRangeChange("priceMin", e.target.value)}
                      onBlur={(e) => {
                        focusedRangeKeyRef.current = null;
                        commitRangeParam("priceMin", e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitRangeParam("priceMin", e.currentTarget.value);
                        }
                      }}
                      placeholder="0"
                      className="min-w-0 w-full bg-transparent py-2 text-sm outline-none"
                    />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#6B7C80]">{t("filtro_maximo")}</div>
                  <div className="mt-1 flex items-center rounded-lg border border-black/10 bg-white px-2.5 focus-within:border-[#00A9C6]">
                    <span className="shrink-0 select-none pr-1.5 text-[11px] font-semibold text-[#6B7C80]">
                      {currencyPrefix}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={getRangeValue("priceMax")}
                      onFocus={() => { focusedRangeKeyRef.current = "priceMax"; }}
                      onChange={(e) => handleRangeChange("priceMax", e.target.value)}
                      onBlur={(e) => {
                        focusedRangeKeyRef.current = null;
                        commitRangeParam("priceMax", e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitRangeParam("priceMax", e.currentTarget.value);
                        }
                      }}
                      placeholder="1.000.000"
                      className="min-w-0 w-full bg-transparent py-2 text-sm outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-xs text-[#6B7C80]">{t("moneda_label")}</div>
                <select
                  value={selectedCurrency}
                  onChange={(e) => setParam("priceCurrency", e.target.value || "ALL")}
                  className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-[#00A9C6]"
                >
                  <option value="">{t("moneda_todas")}</option>
                  {currencyList.map((currency) => (
                    <option key={currency} value={currency}>{formatCurrencyOptionLabel(currency)}</option>
                  ))}
                </select>
              </div>
            </Section>
          );
        }

        if (group.type === "range") {
          const minKey = `${key}Min`;
          const maxKey = `${key}Max`;
          return (
            <Section
              key={group.id}
              title={pickI18nText(group.labelI18n ?? null, locale, group.label)}
              defaultOpen
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-[#6B7C80]">{t("filtro_minimo")}</div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={getRangeValue(minKey)}
                    onFocus={() => { focusedRangeKeyRef.current = minKey; }}
                    onChange={(e) => handleRangeChange(minKey, e.target.value)}
                    onBlur={(e) => {
                      focusedRangeKeyRef.current = null;
                      commitRangeParam(minKey, e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitRangeParam(minKey, e.currentTarget.value);
                      }
                    }}
                    placeholder={String(group.min ?? "")}
                    className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-[#00A9C6]"
                  />
                </div>
                <div>
                  <div className="text-xs text-[#6B7C80]">{t("filtro_maximo")}</div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={getRangeValue(maxKey)}
                    onFocus={() => { focusedRangeKeyRef.current = maxKey; }}
                    onChange={(e) => handleRangeChange(maxKey, e.target.value)}
                    onBlur={(e) => {
                      focusedRangeKeyRef.current = null;
                      commitRangeParam(maxKey, e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitRangeParam(maxKey, e.currentTarget.value);
                      }
                    }}
                    placeholder={String(group.max ?? "")}
                    className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-[#00A9C6]"
                  />
                </div>
              </div>
            </Section>
          );
        }

        const effectiveOptions: FilterOption[] = buildMergedOptionsForGroup(group);
        const tree = buildTree(effectiveOptions);
        const roots = tree.get(null) ?? [];
        const groupAvail = getAvailableSetForGroup(group);
        const rawSelectedList = splitCsvWithKnownValues(
          optimisticParams.get(queryKey),
          effectiveOptions.map((o) => o.label)
        );
        const selectedValues = rawSelectedList.map(normKey);

        let availableRoots = roots.filter((o) => {
          const isSel = selectedValues.includes(normKey(o.value)) || selectedValues.includes(normKey(o.label));
          if (isSel) return true;
          return !isHiddenPublicFilterOption(group, o.value) && !isHiddenPublicFilterOption(group, o.label);
        });
        if (groupAvail) {
          availableRoots = availableRoots.filter((o) => {
            const isSel = selectedValues.includes(normKey(o.value)) || selectedValues.includes(normKey(o.label));
            if (isSel) return true;
            return (
              groupAvail.has(normKey(o.value)) ||
              groupAvail.has(normKey(o.label)) ||
              groupAvail.has(normKey(o.id))
            );
          });
        }
        if (!availableRoots.length) return null;

        const isFilterExpanded = expandedFilterGroups[group.id] === true;
        const visibleRoots = isFilterExpanded ? availableRoots : availableRoots.slice(0, 3);

        return (
          <Section
            key={group.id}
            title={fixSpanishFilterAccents(pickI18nText(group.labelI18n ?? null, locale, group.label), locale)}
            defaultOpen
          >
            {visibleRoots.map((o) => {
              const selected = hasCsvValue(rawSelectedList, o.value) || hasCsvValue(rawSelectedList, o.label);
              const childRowKey = `${group.id}:${o.id}`;
              const children = tree.get(o.id) ?? [];
              const availableChildren = groupAvail
                ? children.filter((child) => {
                    const childSelected = hasCsvValue(rawSelectedList, child.value) || hasCsvValue(rawSelectedList, child.label);
                    return (
                      childSelected ||
                      groupAvail.has(normKey(child.value)) ||
                      groupAvail.has(normKey(child.label)) ||
                      groupAvail.has(normKey(child.id))
                    );
                  })
                : children;
              const hasChildren = availableChildren.length > 0;
              const isChildExpanded = expandedFilterChildrenRows[childRowKey] === true;
              const childSelections = availableChildren.filter((child) => hasCsvValue(rawSelectedList, child.value) || hasCsvValue(rawSelectedList, child.label));
              const showChildren = selected || childSelections.length > 0 || isChildExpanded;
              const visibleChildren = isChildExpanded ? availableChildren : availableChildren.slice(0, 2);
              return (
                <div key={o.id} className="space-y-2">
                  <OptionRow
                    checked={selected}
                    label={fixSpanishFilterAccents(pickI18nText(o.labelI18n ?? null, locale, o.label), locale)}
                    hasChildren={hasChildren}
                    childrenOpen={showChildren}
                    onToggleChildren={() => setExpandedFilterChildrenRows((prev) => ({ ...prev, [childRowKey]: !isChildExpanded }))}
                    onChange={(ck) => setParamCsv(queryKey, o.value, ck)}
                  />
                  {showChildren ? visibleChildren.map((child) => {
                    const childSelected = hasCsvValue(rawSelectedList, child.value) || hasCsvValue(rawSelectedList, child.label);
                    return (
                      <OptionRow
                        key={child.id}
                        indent
                        checked={childSelected}
                        label={fixSpanishFilterAccents(pickI18nText(child.labelI18n ?? null, locale, child.label), locale)}
                        onChange={(ck) => setParamCsv(queryKey, child.value, ck)}
                      />
                    );
                  }) : null}
                  {showChildren && availableChildren.length > 2 ? (
                    <button
                      type="button"
                      onClick={() => setExpandedFilterChildrenRows((prev) => ({ ...prev, [childRowKey]: !isChildExpanded }))}
                      className="ml-5 text-xs font-semibold text-[#00A9C6] hover:underline"
                    >
                      {isChildExpanded ? "Ver menos subcategorías" : `Ver más subcategorías (${availableChildren.length - 2})`}
                    </button>
                  ) : null}
                </div>
              );
            })}
            {availableRoots.length > 3 ? (
              <button
                type="button"
                onClick={() => setExpandedFilterGroups((prev) => ({ ...prev, [group.id]: !isFilterExpanded }))}
                className="mt-1 text-xs font-semibold text-[#00A9C6] hover:underline"
              >
                {isFilterExpanded ? "Ver menos" : `Ver más (${availableRoots.length - 3})`}
              </button>
            ) : null}
          </Section>
        );
      })}

      {hiddenSidebarGroupsCount > 0 ? (
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setShowAllFilterBlocks((prev) => !prev);
          }}
          className="w-full rounded-xl border border-[#00A9C6]/30 bg-[#00A9C6]/8 px-3 py-2 text-sm font-semibold text-[#0B5E6B] transition hover:bg-[#00A9C6]/15"
        >
          {showAllFilterBlocks ? showLessLabel : showMoreLabel}
        </button>
      ) : null}
      </div>
      </div>
    </div>
  );
}
