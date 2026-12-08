"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { publicationPath } from "@/app/lib/publicationSlug";
import { Compass, Share2 } from "lucide-react";
import SharePublicationDialog from "@/components/SharePublicationDialog";

import type { Publication, Category, FilterGroup } from "@/app/lib/types";
import { usePlan } from "./PlanStore";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import { getDisplayPrice, type PriceOverride } from "@/app/lib/currency";

const FALLBACK_CARD_IMAGE = "https://i.ibb.co/VmrmGrx/sin-foto.jpg";

function collectCardImages(p: Publication, preferredImage?: string | null): string[] {
  const candidates: string[] = [];
  const pushUrl = (raw: unknown) => {
    const url = String(raw ?? "").trim();
    if (!url || candidates.includes(url)) return;
    candidates.push(url);
  };

  pushUrl(preferredImage);

  const imgs = (p.images as unknown) ?? [];
  if (Array.isArray(imgs)) {
    imgs.forEach(pushUrl);
  } else if (typeof imgs === "string") {
    imgs.split(/[\r\n]+/).forEach(pushUrl);
  }

  const assets = (p as any)?.fields?.imageAssets;
  if (Array.isArray(assets)) {
    assets.forEach((asset: any) => {
      if (typeof asset === "string") pushUrl(asset);
      else if (asset && typeof asset === "object") {
        pushUrl(asset.url);
        pushUrl(asset.secureUrl);
        pushUrl(asset.secure_url);
        pushUrl(asset.rawUrl);
      }
    });
  }

  pushUrl(FALLBACK_CARD_IMAGE);
  return candidates;
}



function normalizeTagKey(value: string) {
  return finalizeVisibleCountryText(String(value ?? ""))
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[,\-/_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveLinkedPrestaciones(item: Publication, locale: "es" | "en" | "pt" | "it") {
  if (item.primaryGroupKey === "prestacion") return [];
  const fields = ((item as any)?.fields ?? {}) as Record<string, unknown>;
  const fromFields = Array.isArray(fields.prestaciones)
    ? fields.prestaciones.map((value) => String(value ?? "").trim()).filter(Boolean)
    : [];
  const fromFilters = (item.filterOptions ?? [])
    .filter((entry) => {
      const taxonomyType = normalizeTaxonomyType((entry as any)?.filterOption?.group?.taxonomyType);
      return taxonomyType === "prestacion" || taxonomyType === "prestaciones";
    })
    .map((entry) => pickI18nText((entry as any)?.filterOption?.labelI18n ?? null, locale, String((entry as any)?.filterOption?.label ?? "").trim()))
    .filter(Boolean);

  const seen = new Set<string>();
  return [...fromFields, ...fromFilters].filter((value) => {
    const key = normalizeTagKey(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeTaxonomyType(value: unknown) {
  const fallback = String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
  return finalizeVisibleCountryText(fallback);
}

function fixSpanishAccentCardText(value: string, locale: "es" | "en" | "pt" | "it" = "es") {
  if (locale !== "es") return value;
  const trimmed = String(value ?? "").trim();
  const lower = trimmed.toLowerCase();
  if (lower === "ingles") return "Inglés";
  if (lower === "basica") return "Básica";
  return value;
}

function resolveLanguages(item: Publication, locale: "es" | "en" | "pt" | "it" = "es") {
  const fromField = Array.isArray(item.languages)
    ? item.languages
    : item.languages
      ? [item.languages]
      : [];

  const fromIdiomaTaxonomyType = (item.filterOptions ?? [])
    .filter((entry) => {
      const taxonomyType = normalizeTaxonomyType((entry as any)?.filterOption?.group?.taxonomyType);
      return taxonomyType === "idioma" || taxonomyType === "idiomas";
    })
    .map((entry) => String((entry as any)?.filterOption?.label ?? "").trim())
    .filter(Boolean);

  const preferred = fromIdiomaTaxonomyType.length ? fromIdiomaTaxonomyType : fromField;

  return Array.from(
    new Set(
      preferred
        .map((lang) => fixSpanishAccentCardText(String(lang).trim(), locale))
        .filter(Boolean)
    )
  );
}

function stripHtml(value: string) {
  if (typeof window !== "undefined") {
    const tmp = document.createElement("div");
    tmp.innerHTML = value;
    return tmp.textContent || tmp.innerText || "";
  }
  return value.replace(/<[^>]*>/g, "");
}

function pickPrestacionResourceData(p: Publication, locale: "es" | "en" | "pt" | "it") {
  if (p.primaryGroupKey !== "prestacion") return null;
  const fields = (p.fields ?? {}) as Record<string, unknown>;
  const heroImage = pickI18nText((fields.prestationHeroImageI18n as I18nRecord | null) ?? null, locale, String(fields.prestationHeroImage ?? "").trim());
  const heroTitle = pickI18nText((fields.prestationHeroTitleI18n as I18nRecord | null) ?? null, locale, String(fields.prestationHeroTitle ?? "").trim());
  const rawHeroSubtitle = pickI18nText((fields.prestationHeroSubtitleI18n as I18nRecord | null) ?? null, locale, String(fields.prestationHeroSubtitle ?? "").trim());
  const heroSubtitle = stripHtml(rawHeroSubtitle);
  const resources = Array.isArray(fields.prestationResources) ? fields.prestationResources : [];
  const first = resources.find((entry) => {
    const r = (entry ?? {}) as Record<string, unknown>;
    return String(r.title ?? "").trim() || String(r.image ?? "").trim();
  }) as Record<string, unknown> | undefined;
  if (!first) return null;

  return {
    image: heroImage || String(first.image ?? "").trim(),
    title: heroTitle || pickI18nText((first.titleI18n as I18nRecord | null) ?? null, locale, String(first.title ?? "").trim()),
    subtitle: heroSubtitle,
  };
}

const COUNTRY_FLAG_MAP: Record<string, string> = {
  ar: "🇦🇷",
  argentina: "🇦🇷",
  cl: "🇨🇱",
  chile: "🇨🇱",
  uy: "🇺🇾",
  uruguay: "🇺🇾",
  py: "🇵🇾",
  paraguay: "🇵🇾",
  br: "🇧🇷",
  brasil: "🇧🇷",
  brazil: "🇧🇷",
  pe: "🇵🇪",
  peru: "🇵🇪",
  perú: "🇵🇪",
  bo: "🇧🇴",
  bolivia: "🇧🇴",
  co: "🇨🇴",
  colombia: "🇨🇴",
  mx: "🇲🇽",
  mexico: "🇲🇽",
  méxico: "🇲🇽",
  es: "🇪🇸",
  espana: "🇪🇸",
  españa: "🇪🇸",
  it: "🇮🇹",
  italia: "🇮🇹",
  fr: "🇫🇷",
  france: "🇫🇷",
  francia: "🇫🇷",
  de: "🇩🇪",
  germany: "🇩🇪",
  alemania: "🇩🇪",
  us: "🇺🇸",
  usa: "🇺🇸",
  "estados unidos": "🇺🇸",
  ca: "🇨🇦",
  canada: "🇨🇦",
  canadà: "🇨🇦",
  canadá: "🇨🇦",
};

const COUNTRY_LABEL_MAP: Record<string, string> = {
  ar: "Argentina",
  cl: "Chile",
  uy: "Uruguay",
  py: "Paraguay",
  br: "Brasil",
  pe: "Perú",
  bo: "Bolivia",
  co: "Colombia",
  mx: "México",
  es: "España",
  it: "Italia",
  fr: "Francia",
  de: "Alemania",
  us: "Estados Unidos",
  ca: "Canadá",
};
const COUNTRY_CODE_MAP: Record<string, string> = {
  ar: "AR",
  argentina: "AR",
  cl: "CL",
  chile: "CL",
  uy: "UY",
  uruguay: "UY",
  py: "PY",
  paraguay: "PY",
  br: "BR",
  brasil: "BR",
  brazil: "BR",
  pe: "PE",
  peru: "PE",
  bo: "BO",
  bolivia: "BO",
  co: "CO",
  colombia: "CO",
  mx: "MX",
  mexico: "MX",
  es: "ES",
  espana: "ES",
  it: "IT",
  italia: "IT",
  fr: "FR",
  francia: "FR",
  de: "DE",
  alemania: "DE",
  us: "US",
  usa: "US",
  canada: "CA",
  ca: "CA",
};

function normalizeCountryKey(country: string) {
  return String(country ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function finalizeVisibleCountryText(value: string) {
  return String(value ?? "")
    .replace(/PerÃº/g, "Perú")
    .replace(/MÃ©xico/g, "México")
    .replace(/EspaÃ±a/g, "España")
    .replace(/CanadÃ¡/g, "Canadá")
    .replace(/canadÃ /gi, "canadá")
    .replace(/Ã¡/g, "á")
    .replace(/Ã©/g, "é")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ãº/g, "ú")
    .replace(/Ã±/g, "ñ")
    .replace(/ðŸ‡¦ðŸ‡·/g, "🇦🇷")
    .replace(/ðŸ‡¨ðŸ‡±/g, "🇨🇱")
    .replace(/ðŸ‡ºðŸ‡¾/g, "🇺🇾")
    .replace(/ðŸ‡µðŸ‡¾/g, "🇵🇾")
    .replace(/ðŸ‡§ðŸ‡·/g, "🇧🇷")
    .replace(/ðŸ‡µðŸ‡ª/g, "🇵🇪")
    .replace(/ðŸ‡§ðŸ‡´/g, "🇧🇴")
    .replace(/ðŸ‡¨ðŸ‡´/g, "🇨🇴")
    .replace(/ðŸ‡²ðŸ‡½/g, "🇲🇽")
    .replace(/ðŸ‡ªðŸ‡¸/g, "🇪🇸")
    .replace(/ðŸ‡®ðŸ‡¹/g, "🇮🇹")
    .replace(/ðŸ‡«ðŸ‡·/g, "🇫🇷")
    .replace(/ðŸ‡©ðŸ‡ª/g, "🇩🇪")
    .replace(/ðŸ‡ºðŸ‡¸/g, "🇺🇸")
    .replace(/ðŸ‡¨ðŸ‡¦/g, "🇨🇦")
    .replace(/ðŸŒŽ/g, "🌎")
    .replace(/ðŸ“/g, "📍");
}

function normalizeVisibleCountryText(value: string) {
  const normalized = String(value ?? "")
    .replace(/PerÃ/g, "Perú")
    .replace(/MÃ/g, "México")
    .replace(/EspaÃ/g, "España")
    .replace(/CanadÃ/g, "Canadá")
    .replace(/Ã¡/g, "á")
    .replace(/Ã©/g, "é")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ãº/g, "ú")
    .replace(/Ã±/g, "ñ")
    .replace(/ðŸ‡¦ðŸ‡·/g, "🇦🇷")
    .replace(/ðŸ‡¨ðŸ‡±/g, "🇨🇱")
    .replace(/ðŸ‡ºðŸ‡¾/g, "🇺🇾")
    .replace(/ðŸ‡µðŸ‡¾/g, "🇵🇾")
    .replace(/ðŸ‡§ðŸ‡·/g, "🇧🇷")
    .replace(/ðŸ‡µðŸ‡ª/g, "🇵🇪")
    .replace(/ðŸ‡§ðŸ‡´/g, "🇧🇴")
    .replace(/ðŸ‡¨ðŸ‡´/g, "🇨🇴")
    .replace(/ðŸ‡²ðŸ‡½/g, "🇲🇽")
    .replace(/ðŸ‡ªðŸ‡¸/g, "🇪🇸")
    .replace(/ðŸ‡®ðŸ‡¹/g, "🇮🇹")
    .replace(/ðŸ‡«ðŸ‡·/g, "🇫🇷")
    .replace(/ðŸ‡©ðŸ‡ª/g, "🇩🇪")
    .replace(/ðŸ‡ºðŸ‡¸/g, "🇺🇸")
    .replace(/ðŸ‡¨ðŸ‡¦/g, "🇨🇦")
    .replace(/ðŸŒŽ/g, "🌎")
    .replace(/ðŸ“/g, "📍");
  if (normalized !== String(value ?? "")) return finalizeVisibleCountryText(normalized);
  return String(value ?? "")
    .replace(/PerÃº/g, "Perú")
    .replace(/MÃ©xico/g, "México")
    .replace(/EspaÃ±a/g, "España")
    .replace(/CanadÃ¡/g, "Canadá")
    .replace(/canadÃ /gi, "canadá")
    .replace(/ðŸ‡¦ðŸ‡·/g, "🇦🇷")
    .replace(/ðŸ‡¨ðŸ‡±/g, "🇨🇱")
    .replace(/ðŸ‡ºðŸ‡¾/g, "🇺🇾")
    .replace(/ðŸ‡µðŸ‡¾/g, "🇵🇾")
    .replace(/ðŸ‡§ðŸ‡·/g, "🇧🇷")
    .replace(/ðŸ‡µðŸ‡ª/g, "🇵🇪")
    .replace(/ðŸ‡§ðŸ‡´/g, "🇧🇴")
    .replace(/ðŸ‡¨ðŸ‡´/g, "🇨🇴")
    .replace(/ðŸ‡²ðŸ‡½/g, "🇲🇽")
    .replace(/ðŸ‡ªðŸ‡¸/g, "🇪🇸")
    .replace(/ðŸ‡®ðŸ‡¹/g, "🇮🇹")
    .replace(/ðŸ‡«ðŸ‡·/g, "🇫🇷")
    .replace(/ðŸ‡©ðŸ‡ª/g, "🇩🇪")
    .replace(/ðŸ‡ºðŸ‡¸/g, "🇺🇸")
    .replace(/ðŸ‡¨ðŸ‡¦/g, "🇨🇦")
    .replace(/ðŸŒŽ/g, "🌎")
    .replace(/ðŸ“/g, "📍");
}

function booleanLike(value: unknown) {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "si", "sí", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off", ""].includes(normalized)) return false;
  }
  return Boolean(value);
}

function flagFromAlpha2Code(alpha2Code: string) {
  const code = alpha2Code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((char) => 127397 + char.charCodeAt(0)));
}

function getCountryFlag(country: string) {
  const raw = String(country ?? "").trim();
  const normalized = normalizeCountryKey(raw);
  const tokenized = raw.split(/\s+/).map((token) => normalizeCountryKey(token));
  const candidates = [normalized, ...tokenized].filter(Boolean);

  for (const key of candidates) {
    const fromCode = flagFromAlpha2Code(key);
    if (fromCode) return fromCode;
    if (COUNTRY_FLAG_MAP[key]) return normalizeVisibleCountryText(COUNTRY_FLAG_MAP[key]);
  }
  return "🏳️";
}

function getCountryCode(country: string) {
  const raw = String(country ?? "").trim();
  const normalized = normalizeCountryKey(raw);
  const tokenized = raw.split(/\s+/).map((token) => normalizeCountryKey(token));
  const candidates = [normalized, ...tokenized].filter(Boolean);
  for (const key of candidates) {
    if (/^[a-z]{2}$/i.test(key)) return key.toUpperCase();
    if (COUNTRY_CODE_MAP[key]) return COUNTRY_CODE_MAP[key];
  }
  return "";
}

function isBlockVisibleInCard(block: FilterGroup | undefined) {
  if (!block) return false;
  const blockMeta = (typeof block.labelI18n === "object" && block.labelI18n !== null ? block.labelI18n : {}) as Record<string, unknown>;
  return block.visibleInCard === true || blockMeta.__visibleInCard === "true" || blockMeta.__visibleInCard === true;
}

function resolveCategoryBlockId(category: Category, categories: Category[]): string | null {
  if (category.blockId) return category.blockId;
  const seen = new Set<string>([category.id]);
  let currentParentId = category.parentId ?? null;
  while (currentParentId && !seen.has(currentParentId)) {
    seen.add(currentParentId);
    const parent = categories.find((c) => c.id === currentParentId);
    if (!parent) break;
    if (parent.blockId) return parent.blockId;
    currentParentId = parent.parentId ?? null;
  }
  return null;
}

function getVisibleCategoryLabelForCard(
  tagText: string | null | undefined,
  categories: Category[] | undefined,
  filterGroups: FilterGroup[] | undefined,
  locale: "es" | "en" | "pt" | "it"
): string | null {
  if (!tagText || typeof tagText !== "string" || !categories || !filterGroups) return null;

  const normTag = tagText.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();

  const matchedCategory = categories.find((c) => {
    if (c.id === tagText) return true;
    const desc = c.description ?? "";
    const normDesc = desc.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
    if (normDesc === normTag) return true;
    if (c.descriptionI18n) {
      return Object.values(c.descriptionI18n).some((val) => {
        const normVal = String(val ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
        return normVal === normTag;
      });
    }
    return false;
  });

  if (!matchedCategory) return null;

  const resolvedBlockId = resolveCategoryBlockId(matchedCategory, categories);
  const block = resolvedBlockId
    ? filterGroups.find((g) => g.id === resolvedBlockId)
    : undefined;
  const isVisible = isBlockVisibleInCard(block) || matchedCategory.isPrimaryCategory === true;
  if (!isVisible) return null;

  return fixSpanishAccentCardText(
    pickI18nText(matchedCategory.descriptionI18n ?? null, locale, matchedCategory.description),
    locale
  );
}

function getVisibleOptionLabelForCard(
  f: any,
  categories: Category[] | undefined,
  filterGroups: FilterGroup[] | undefined,
  locale: "es" | "en" | "pt" | "it"
): string | null {
  if (!filterGroups || !f?.filterOption?.groupId) return null;
  const block = filterGroups.find((g) => g.id === f.filterOption.groupId);
  const optionLabel = fixSpanishAccentCardText(
    pickI18nText(
      f.filterOption.labelI18n ?? null,
      locale,
      String(f.filterOption.label ?? "").trim()
    ),
    locale
  );
  if (!optionLabel) return null;

  if (isBlockVisibleInCard(block)) {
    return optionLabel;
  }

  if (categories) {
    const normOption = String(f.filterOption.label ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim();
    const matchedPrimary = categories.find((c) => {
      if (c.blockId !== f.filterOption.groupId || c.isPrimaryCategory !== true) return false;
      const normDesc = String(c.description ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .trim();
      if (normDesc === normOption) return true;
      if (c.descriptionI18n) {
        return Object.values(c.descriptionI18n).some((val) => {
          const normVal = String(val ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
          return normVal === normOption;
        });
      }
      return false;
    });
    if (matchedPrimary) {
      return optionLabel;
    }
  }

  return null;
}

export function PublicationCard({
  item,
  categories,
  filterGroups,
}: {
  item: Publication;
  categories?: Category[];
  filterGroups?: FilterGroup[];
}) {
  const { toggle, has } = usePlan();
  const isSaved = has(item.id);
  const translation = useTranslation();
  const t = translation.t;
  const locale = translation.locale;
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const targetCurrency = searchParams.get("priceCurrency");

  const onShare = async () => {
    try {
      await fetch("/api/publications/metrics", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publicationId: item.id, metricType: "share" }),
        keepalive: true,
      }).catch(() => null);

      setShareMenuOpen(true);
    } catch {
      // silencioso
    }
  };

  const prestationResource = useMemo(() => pickPrestacionResourceData(item, locale), [item, locale]);
  const imageCandidates = useMemo(
    () => collectCardImages(item, prestationResource?.image ?? null),
    [item, prestationResource]
  );
  const [imageIdx, setImageIdx] = useState(0);
  useEffect(() => {
    setImageIdx(0);
  }, [item.id, imageCandidates]);
  const img = imageCandidates[Math.min(imageIdx, imageCandidates.length - 1)] || FALLBACK_CARD_IMAGE;
  const displayTitle = useMemo(() => prestationResource?.title || pickI18nText(item.titleI18n ?? null, locale, item.title), [item.titleI18n, item.title, locale, prestationResource]);
  const prestationSubtitle = useMemo(() => prestationResource?.subtitle?.trim() || "", [prestationResource]);

  const languages = useMemo(() => resolveLanguages(item, locale), [item, locale]);
  const publisherLabel = useMemo(() => {
    if (item.publisherName) return item.publisherName;
    if (item.primaryGroupKey === "prestacion") return t("taxonomyType_prestacion");
    return t("oferente_nombre_placeholder") || "Nombre completo del oferente";
  }, [item.publisherName, item.primaryGroupKey, t]);
  const isPrestacion = item.primaryGroupKey === "prestacion";
  const isPartner = Boolean((item as any)?.partner ?? (item as any)?.fields?.partner);
  const destinationCity = String(item.matchedLocation?.city || item.city || "").trim();
  const prestacionDestinations = Array.isArray((item as any)?.fields?.travelDestinations) ? (item as any).fields.travelDestinations : [];
  const prestacionDestinationCountry = String(prestacionDestinations[0]?.country ?? "").trim();
  const destinationCountryRaw = item.matchedLocation?.country || (isPrestacion ? prestacionDestinationCountry : "") || item.country?.trim() || "";
  const destinationCountryKey = normalizeCountryKey(destinationCountryRaw);
  const destinationCountry =
    normalizeVisibleCountryText(COUNTRY_LABEL_MAP[destinationCountryKey] || "") ||
    normalizeVisibleCountryText(destinationCountryRaw.replace(/^[A-Za-z]{2}\s+/, "").trim()) ||
    normalizeVisibleCountryText(destinationCountryRaw);
  const destinationFlag = destinationCountry ? getCountryFlag(destinationCountryRaw) : "📍";
  const destinationCode = getCountryCode(destinationCountryRaw);
  const destinationLabel = isPrestacion ? destinationCountry : [destinationCountry, destinationCity].filter(Boolean).join(", ");
  const destinationPrefix = t("taxonomyType_destino") || "Destino";
  const destinationFallbackByLocale: Record<"es" | "en" | "pt" | "it", string> = {
    es: "A confirmar",
    en: "To be confirmed",
    pt: "A confirmar",
    it: "Da confermare",
  };
  const destinationFallback = destinationFallbackByLocale[locale] ?? "A confirmar";
  const cardHighlights = useMemo<string[]>(() => {
    const blocks = Array.isArray((item as any)?.fields?.extraDescriptions) ? (item as any).fields.extraDescriptions : [];
    return blocks
      .filter((block: any) => booleanLike(block?.visibleInCard))
      .map((block: any) => {
        const title = pickI18nText(block?.titleI18n ?? null, locale, String(block?.title ?? "").trim());
        return normalizeTagKey(title) === "lo que incluye" ? t("observaciones_label") : title;
      })
      .filter(Boolean)
      .slice(0, 2);
  }, [item, locale, t]);

  const primaryCategoryLabel = useMemo(() => {
    if (isPrestacion) return "";
    const candidates = [
      item.category ? pickI18nText(item.categoryI18n ?? null, locale, item.category) : "",
      ...(Array.isArray((item as any)?.fields?.categorySelections)
        ? (item as any).fields.categorySelections.map((value: any) => String(value ?? "").trim())
        : []),
    ].filter(Boolean);

    if (categories && categories.length) {
      for (const candidate of candidates) {
        const normCand = normalizeTagKey(candidate);
        const matched = categories.find((c) => {
          if (c.isPrimaryCategory !== true) return false;
          if (normalizeTagKey(c.description) === normCand) return true;
          if (c.descriptionI18n) {
            return Object.values(c.descriptionI18n).some((val) => normalizeTagKey(String(val ?? "")) === normCand);
          }
          return false;
        });
        if (matched) {
          return pickI18nText(matched.descriptionI18n ?? null, locale, matched.description);
        }
      }
    }

    return item.category ? pickI18nText(item.categoryI18n ?? null, locale, item.category).trim() : "";
  }, [isPrestacion, item.category, item.categoryI18n, item.fields, categories, locale]);

  const tags = useMemo(() => {
    const fieldCategoryTags = Array.isArray((item as any)?.fields?.categorySelections)
      ? (item as any).fields.categorySelections.map((value: any) => String(value ?? "").trim()).filter(Boolean)
      : [];
    const fieldSubcategoryTags = Array.isArray((item as any)?.fields?.subcategorySelections)
      ? (item as any).fields.subcategorySelections.map((value: any) => String(value ?? "").trim()).filter(Boolean)
      : [];
    const prestacionFilterTags = (item.filterOptions ?? [])
      .filter((entry) => {
        const taxonomyType = normalizeTaxonomyType((entry as any)?.filterOption?.group?.taxonomyType);
        const isPrestacion = taxonomyType === "prestacion" || taxonomyType === "prestaciones";
        return isPrestacion;
      })
      .map((entry) => getVisibleOptionLabelForCard(entry, categories, filterGroups, locale))
      .filter(Boolean) as string[];

    const raw = (item.primaryGroupKey === "prestacion"
      ? [
        ...(Array.isArray((item as any)?.fields?.prestaciones)
          ? (item as any).fields.prestaciones.map((value: any) => String(value ?? "").trim()).map((v: string) => getVisibleCategoryLabelForCard(v, categories, filterGroups, locale))
          : []),
        ...fieldSubcategoryTags.map((v: string) => getVisibleCategoryLabelForCard(v, categories, filterGroups, locale)),
        ...fieldCategoryTags.map((v: string) => getVisibleCategoryLabelForCard(v, categories, filterGroups, locale)),
        ...prestacionFilterTags,
      ]
      : [
        ...fieldCategoryTags.map((v: string) => getVisibleCategoryLabelForCard(v, categories, filterGroups, locale)),
        item.subcategory
          ? getVisibleCategoryLabelForCard(pickI18nText(item.subcategoryI18n ?? null, locale, item.subcategory), categories, filterGroups, locale)
          : null,
        ...fieldSubcategoryTags.map((v: string) => getVisibleCategoryLabelForCard(v, categories, filterGroups, locale)),
        ...(item.filterOptions ?? []).map((f) => getVisibleOptionLabelForCard(f, categories, filterGroups, locale)),
      ]).filter(Boolean) as string[];

    const primaryNormKey = primaryCategoryLabel ? normalizeTagKey(primaryCategoryLabel) : "";
    const seen = new Set<string>();
    if (primaryNormKey) seen.add(primaryNormKey);
    const out: string[] = [];

    for (const tag of raw) {
      const key = normalizeTagKey(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(tag);
    }
    return out.slice(0, 4);
  }, [item.category, item.subcategory, item.filterOptions, item.fields, locale, categories, filterGroups, primaryCategoryLabel]);

  const friendlyPrice = useMemo(() => {
    if (!item.price) return t("precio_convenir");
    if (/^(?:gratis|gratuit[oa]|sin costo|sin cargo)$/i.test(item.price.trim())) return t("precio_gratis");
    const overrides = (item as any).fields?.priceByCurrency as PriceOverride[] | undefined;
    const display = getDisplayPrice(item.price, item.currency ?? null, targetCurrency, "es-AR", overrides ?? []);
    if (!display) return /\d/.test(item.price) ? t("precio_convenir") : item.price;
    return display.formatted;
  }, [item.price, item.currency, item.fields, targetCurrency, t]);

  const detailUrl = useMemo(() => {
    const basePath = item.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion"
    const qs = new URLSearchParams();
    if (targetCurrency) qs.set("priceCurrency", targetCurrency);
    const currentQuery = searchParams.toString();
    const returnTo = `${pathname}${currentQuery ? `?${currentQuery}` : ""}`;
    if (returnTo) qs.set("returnTo", returnTo);
    if (item.matchedLocation?.key && basePath==="publicacion") qs.set("branch",item.matchedLocation.key);
    if (!qs.toString()) return `/${basePath}/${item.id}`;
    return `/${basePath}/${item.id}?${qs.toString()}`;
  }, [item.id, item.primaryGroupKey, item.matchedLocation?.key, pathname, searchParams, targetCurrency]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}${detailUrl}`;
  }, [detailUrl]);

  return (
    <>
      <Link
        href={detailUrl}
        className={`group relative block overflow-hidden rounded-[14px] border bg-white shadow-[0_14px_38px_rgba(15,23,42,0.12)] transition hover:shadow-[0_18px_46px_rgba(15,23,42,0.16)] md:shadow-[0_8px_30px_rgba(0,0,0,0.06)] md:hover:shadow-[0_14px_40px_rgba(0,0,0,0.08)] ${isPrestacion
            ? "border-[#2C7BE5]/25 bg-gradient-to-r from-[#EEF5FF] via-white to-white ring-1 ring-[#2C7BE5]/20"
            : "border-black/10"
          }`}
        aria-label={`Abrir detalle de ${displayTitle}`}
      >
        {isPrestacion ? (
          <div className="absolute inset-y-0 left-0 z-10 w-1.5 bg-gradient-to-b from-[#2C7BE5] to-[#1A4B8C]" />
        ) : null}
        <div className="flex flex-col md:flex-row md:items-stretch">
          <div className="relative h-[220px] w-full overflow-hidden bg-gray-100 md:h-auto md:w-[280px] md:min-h-[220px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img}
              alt={displayTitle || item.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              onError={() => {
                setImageIdx((prev) => (prev + 1 < imageCandidates.length ? prev + 1 : prev));
              }}
              className="h-full w-full object-cover object-center"
            />

            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
              {item.featured ? (
                <span className="rounded-md bg-[#0B8FA3] px-2 py-1 text-xs font-semibold text-white shadow">
                  ⭐ {t("destacado_label")}
                </span>
              ) : null}
              {isPartner ? (
                <span className="rounded-md bg-[#0B8FA3] px-2 py-1 text-xs font-semibold text-white shadow">
                  🤝 Partner
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex-1 p-4 md:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                {isPrestacion ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#2C7BE5]/20 bg-[#EEF5FF] px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#1A4B8C] shadow-sm">
                    <Compass className="h-3.5 w-3.5 text-[#2563EB]" />
                    {publisherLabel || t("taxonomyType_prestacion")}
                  </span>
                ) : (
                  <p className="text-sm text-black/60">
                    {publisherLabel || "Oferente"}
                  </p>
                )}

                <h3 className={`mt-1 line-clamp-2 font-semibold ${isPrestacion ? "text-[19px] text-[#273166]" : "text-[18px] text-black"}`}>
                  {displayTitle}
                </h3>

                {isPrestacion && prestationSubtitle ? (
                  <p className="mt-1 line-clamp-2 text-sm text-[#355D8C]">
                    {prestationSubtitle}
                  </p>
                ) : null}

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <div className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${isPrestacion ? "bg-[#E3F0FF] text-[#1A4B8C]" : "bg-black/5 text-[#0B2B30]"}`}>
                    {destinationCode ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`https://flagcdn.com/20x15/${destinationCode.toLowerCase()}.png`}
                        alt={destinationCode}
                        className="h-[12px] w-[16px] rounded-[2px] object-cover"
                      />
                    ) : (
                      <span>{destinationFlag}</span>
                    )}
                    <span>{isPrestacion ? (destinationLabel || destinationFallback) : `${destinationPrefix}: ${(destinationLabel || destinationFallback)}`}</span>
                  </div>
                  {primaryCategoryLabel ? (
                    <span className="inline-flex items-center rounded-full bg-[#0B8FA3]/10 px-2.5 py-1 text-xs font-semibold text-[#0B6B7A]">
                      {primaryCategoryLabel}
                    </span>
                  ) : null}
                </div>

                {languages.length ? (
                  <div className="mt-2 flex flex-wrap gap-1 text-[10px] text-black/50">
                    <span>{t("oferente_comunica")}</span>
                    {languages.map((lang) => (
                      <span
                        key={String(lang)}
                        className="rounded-full border border-black/10 px-2 py-0.5"
                      >
                        {String(lang)}
                      </span>
                    ))}
                  </div>
                ) : null}

                {cardHighlights.length ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {cardHighlights.map((highlight: string) => (
                      <span key={highlight} className={`rounded-full border px-2 py-0.5 text-xs ${isPrestacion ? "border-[#2C7BE5]/25 text-[#1A4B8C]" : "border-black/10 text-black/70"}`}>
                        {highlight}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="mt-1 flex items-center gap-2">
                {/* ✅ Compartir con ícono (NO debe navegar) */}
                <button
                  type="button"
                  aria-label="Compartir"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onShare();
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white transition hover:bg-black/5"
                >
                  <Share2 className="h-4 w-4 text-black/50" />
                </button>

                {/* ✅ Favorito / Mi plan (NO debe navegar) */}
                <button
                  type="button"
                  aria-label={isSaved ? "Quitar de Mi plan" : "Sumar a Mi plan"}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggle({
                      publicationId: item.id,
                      title: displayTitle,
                      imageUrl: img,
                      price: item.price,
                      currency: item.currency,
                      pricePeriod: (item as any).fields?.pricePeriod ?? null,
                    });
                  }}
                  className={
                    "inline-flex h-9 w-9 items-center justify-center rounded-full border transition " +
                    (isSaved ? "border-[#0B8FA3] bg-[#0B8FA3]/10" : "border-black/10 bg-white")
                  }
                >
                  <span className={isSaved ? "text-[#0B8FA3]" : "text-black/50"}>♥</span>
                </button>
              </div>
            </div>

            {tags.length > 0 ? (
              <div className={`mt-3 flex flex-wrap gap-2 ${isPrestacion ? "text-[12px]" : "text-[11px]"}`}>
                {tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-black/5 px-2 py-1">
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="mt-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-black/50">{item.price ? "" : ""}</p>
                <p className="text-[15px] font-semibold text-[#0B8FA3]">{friendlyPrice}</p>
              </div>

              {/* Botón visual (no necesario para navegar, pero lo dejamos) */}
              <span className={`inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-white shadow hover:opacity-95 ${isPrestacion ? "bg-[#2C7BE5]" : "bg-[#0B8FA3]"}`}>
                {item.primaryGroupKey === "prestacion" ? t("ver_prestacion") : t("ver_detalle")}
              </span>
            </div>
          </div>
        </div>
      </Link>
      <SharePublicationDialog
        open={shareMenuOpen}
        onClose={() => setShareMenuOpen(false)}
        shareTitle={displayTitle}
        shareUrl={shareUrl}
      />
    </>
  );
}

