"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import { getDisplayPrice, type PriceOverride } from "@/app/lib/currency";
import { usePlan } from "@/app/buscar/_components/PlanStore";
import { trackPublicationMetric } from "./PublicationMetricsTracker";
import SharePublicationDialog from "@/components/SharePublicationDialog";

type PublicationSidebarCardProps = {
  className?: string;
  publicationId?: string;
  title?: string | null;
  titleI18n?: I18nRecord | null;
  layout?: "stack" | "split";
  featured?: boolean;
  partner?: boolean;
  publisherName?: string | null;
  providerLogo?: string | null;
  website?: string | null;
  languages?: string[];
  locationCity?: string | null;
  locationCountry?: string | null;
  mapUrl?: string | null;
  primaryGroupTags?: string[];
  filterOptions?: any[];
  primaryGroupId?: string | null;
  categories?: any[];
  category?: string | null;
  categoryI18n?: I18nRecord | null;
  categoryLabels?: string[];
  subcategory?: string | null;
  subcategoryI18n?: I18nRecord | null;
  subcategoryLabels?: string[];
  price?: string | null;
  currency?: string | null;
  pricePeriod?: string | null;
  displayCurrency?: string | null;
  priceOverrides?: PriceOverride[];
  imageUrl?: string | null;
  isInactive?: boolean;
};

export default function PublicationSidebarCard({
  className = "",
  publicationId,
  title,
  titleI18n,
  isInactive = false,
  layout = "stack",
  featured,
  partner,
  publisherName,
  providerLogo,
  website,
  languages = [],
  locationCity,
  locationCountry,
  mapUrl,
  primaryGroupTags = [],
  filterOptions = [],
  primaryGroupId,
  categories = [],
  category,
  categoryI18n,
  categoryLabels = [],
  subcategory,
  subcategoryI18n,
  subcategoryLabels = [],
  price,
  currency,
  pricePeriod,
  displayCurrency,
  priceOverrides = [],
  imageUrl,
}: PublicationSidebarCardProps) {
  const { t, locale } = useTranslation();
  const { toggle, has } = usePlan();
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const isSaved = publicationId ? has(publicationId) : false;
  const rawTitleLabel = title ? pickI18nText(titleI18n ?? null, locale, title) : "";
  const titleLabel = (!rawTitleLabel || /^(?:sin[-_\s]*datos|no[-_\s]*disponible|n\/?a|untitled|sin[-_\s]*t[ií]tulo)$/i.test(rawTitleLabel.trim()))
    ? (publisherName ? `Propuestas y servicios de ${publisherName.replace(/^Informaci[oó]n\s+de\s+/i, "").split(/\s*[-–—|]\s*/)[0].trim()}` : "")
    : rawTitleLabel;
  const effectiveLogo = providerLogo || (website ? (() => {
    try {
      const host = new URL(website).hostname.replace(/^www\./, "");
      return host ? `https://www.google.com/s2/favicons?domain=${host}&sz=128` : null;
    } catch {
      return null;
    }
  })() : null);
  const knownCommaLabels = (() => {
    const raw: string[] = [];
    if (Array.isArray(categories)) {
      categories.forEach((c: any) => {
        if (c?.description) raw.push(String(c.description).trim());
        if (c?.descriptionI18n && typeof c.descriptionI18n === "object") {
          Object.values(c.descriptionI18n).forEach((v) => {
            if (typeof v === "string" && v.trim()) raw.push(v.trim());
          });
        }
      });
    }
    if (Array.isArray(filterOptions)) {
      filterOptions.forEach((fo: any) => {
        const opt = fo?.filterOption ?? fo;
        if (opt?.label) raw.push(String(opt.label).trim());
        if (opt?.labelI18n && typeof opt.labelI18n === "object") {
          Object.values(opt.labelI18n).forEach((v) => {
            if (typeof v === "string" && v.trim()) raw.push(v.trim());
          });
        }
      });
    }
    [categoryI18n, subcategoryI18n].forEach((i18nObj) => {
      if (i18nObj && typeof i18nObj === "object") {
        Object.values(i18nObj).forEach((v) => {
          if (typeof v === "string" && v.trim()) raw.push(v.trim());
        });
      }
    });
    return Array.from(new Set(raw.filter((label) => label.includes(",")))).sort(
      (a, b) => b.length - a.length
    );
  })();
  const splitCsvWithKnownLabels = (input: string): string[] => {
    if (!input.includes(",") || knownCommaLabels.length === 0) {
      return input.split(",").map((p) => p.trim()).filter(Boolean);
    }
    const lower = input.toLowerCase();
    const out: string[] = [];
    let pos = 0;
    while (pos < input.length) {
      while (pos < input.length && (input[pos] === "," || /\s/.test(input[pos]))) pos++;
      if (pos >= input.length) break;
      const matched = knownCommaLabels.find((label) => {
        const l = label.toLowerCase();
        if (!lower.startsWith(l, pos)) return false;
        const after = pos + label.length;
        return after === input.length || /^\s*,/.test(input.slice(after));
      });
      if (matched) {
        out.push(input.slice(pos, pos + matched.length).trim());
        pos += matched.length;
      } else {
        const nextComma = input.indexOf(",", pos);
        const end = nextComma === -1 ? input.length : nextComma;
        const piece = input.slice(pos, end).trim();
        if (piece) out.push(piece);
        pos = end + 1;
      }
    }
    return out;
  };
  const splitTags = (items: unknown[]): string[] => {
    return items.flatMap((item) => {
      if (!item) return [];
      const s = String(item).trim();
      if (!s) return [];
      if (s.startsWith("[") && s.endsWith("]")) {
        try {
          const parsed = JSON.parse(s);
          if (Array.isArray(parsed)) {
            return parsed.flatMap((p) => splitCsvWithKnownLabels(String(p ?? "").trim())).filter(Boolean);
          }
        } catch {}
      }
      if (s.includes(",") && !s.startsWith("{") && !s.startsWith("[")) {
        return splitCsvWithKnownLabels(s);
      }
      return [s];
    });
  };

  const rawCategoryLabels = (() => {
    const list = Array.from(
      new Set(
        splitTags([
          ...(category ? [category] : []),
          ...(Array.isArray(categoryLabels) ? categoryLabels : []),
        ])
      )
    );
    return list.map((cl) => {
      if (category && cl === category && categoryI18n && (categoryI18n[locale] || categoryI18n.es)) {
        return pickI18nText(categoryI18n, locale, category);
      }
      if (Array.isArray(categories) && categories.length > 0) {
        const found = categories.find(
          (c: any) =>
            String(c.description || "").trim().toLowerCase() === String(cl).trim().toLowerCase() ||
            String(c.id || "") === String(cl)
        );
        if (found) return pickI18nText(found.descriptionI18n ?? null, locale, found.description || cl);
      }
      return cl;
    }).filter(Boolean);
  })();

  const rawSubcategoryLabels = (() => {
    const list = Array.from(
      new Set(
        splitTags([
          ...(subcategory ? [subcategory] : []),
          ...(Array.isArray(subcategoryLabels) ? subcategoryLabels : []),
        ])
      )
    );
    return list.map((sl) => {
      if (subcategory && sl === subcategory && subcategoryI18n && (subcategoryI18n[locale] || subcategoryI18n.es)) {
        return pickI18nText(subcategoryI18n, locale, subcategory);
      }
      if (Array.isArray(categories) && categories.length > 0) {
        const found = categories.find(
          (c: any) =>
            String(c.description || "").trim().toLowerCase() === String(sl).trim().toLowerCase() ||
            String(c.id || "") === String(sl)
        );
        if (found) return pickI18nText(found.descriptionI18n ?? null, locale, found.description || sl);
      }
      return sl;
    }).filter(Boolean);
  })();

  const localizedFilterOptionTags = (() => {
    if (Array.isArray(filterOptions) && filterOptions.length > 0) {
      return filterOptions
        .filter((fo: any) => {
          const group = fo?.filterOption?.group ?? fo?.group;
          const taxonomyType = String(group?.taxonomyType ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .trim();
          const groupKey = String(group?.key ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .trim();
          return !(
            taxonomyType === "idioma" ||
            taxonomyType === "idiomas" ||
            taxonomyType === "language" ||
            taxonomyType === "languages" ||
            groupKey === "idioma" ||
            groupKey === "idiomas" ||
            groupKey === "language" ||
            groupKey === "languages"
          );
        })
        .map((fo: any) =>
          pickI18nText(
            fo?.filterOption?.labelI18n ?? fo?.labelI18n ?? null,
            locale,
            String(fo?.filterOption?.label ?? fo?.label ?? "")
          )
        )
        .filter(Boolean);
    }
    return primaryGroupTags;
  })();

  const normalizeTag = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim();

  const secondaryTags = (() => {
    const seen = new Set<string>();
    const tags: string[] = [];
    [...rawCategoryLabels, ...rawSubcategoryLabels, ...localizedFilterOptionTags].forEach((tag) => {
      const normalized = normalizeTag(tag);
      if (!normalized || seen.has(normalized)) return;
      seen.add(normalized);
      tags.push(tag);
    });
    return tags;
  })();
  const formattedPrice = (() => {
    if (!price) return t("precio_convenir");
    const display = getDisplayPrice(price, currency, displayCurrency, "es-AR", priceOverrides);
    if (!display) return /\d/.test(price) ? t("precio_convenir") : price;
    const formatted = display.formatted;
    const periodLabel =
      pricePeriod === "day"
        ? t("precio_periodo_dia")
        : pricePeriod === "week"
          ? t("precio_periodo_semana")
          : pricePeriod === "year"
            ? t("precio_periodo_ano")
            : pricePeriod === "once"
              ? ""
              : t("precio_periodo_mes");
    return `${formatted}${periodLabel ? ` ${periodLabel}` : ""}`;
  })();
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareTitle = titleLabel || "Travelgrin";

  const cleanLocationText = (value?: string | null, stripCountryCode = false) => {
    let raw = String(value ?? "").trim();
    if (!raw) return "";
    if (stripCountryCode) {
      raw = raw.replace(/^[A-Za-z]{2}\s+/, "").trim();
    }
    if (/^(?:sin[-_\s]*datos|no[-_\s]*disponible|n\/?a|-+)$/i.test(raw)) return "";
    return raw;
  };
  const cleanLocationCity = cleanLocationText(locationCity);
  const cleanLocationCountry = cleanLocationText(locationCountry, true);
  const destinationPlace = cleanLocationCity || cleanLocationCountry;
  const resolvedMapUrl = (() => {
    const raw = String(mapUrl ?? "").trim();
    if (
      !raw ||
      /^(?:sin[-_\s]*datos|no[-_\s]*disponible|no[-_\s]*aplica|ningun[ao]?|n\/?a|-+|online|remoto|virtual)$/i.test(raw)
    ) {
      return null;
    }
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^(?:www\.|(?:maps\.)?google\.|goo\.gl\/|maps\.app\.goo\.gl\/|g\.page\/|openstreetmap\.org\/)/i.test(raw)) {
      return `https://${raw}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
  })();

  const isSplit = layout === "split";

  return (
    <div
      className={`rounded-3xl border border-gray-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.06)] ${className}`}
    >
      <div className={isSplit ? "md:grid md:grid-cols-[1.2fr_1fr] md:gap-4" : ""}>
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {featured ? (
                <span className="inline-flex items-center rounded-md bg-teal-600 px-3 py-1 text-xs font-semibold text-white">
                  ★ {t("destacado_label")}
                </span>
              ) : null}
              {partner ? (
                <span className="inline-flex items-center rounded-md bg-teal-600 px-3 py-1 text-xs font-semibold text-white">
                  🤝 Partner
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2 text-gray-400">
              <button
                type="button"
                className={`rounded-full p-2 transition hover:bg-gray-50 ${
                  isSaved ? "text-[#0B8FA3]" : "text-gray-400"
                }`}
                aria-label={isSaved ? "Quitar de Mi plan" : "Sumar a Mi plan"}
                aria-pressed={isSaved}
                onClick={() => {
                  if (!publicationId) return;
                  trackPublicationMetric(publicationId, "favorite");
                  toggle({
                    publicationId,
                    title: titleLabel,
                    imageUrl,
                    price,
                    currency,
                    pricePeriod,
                  });
                }}
              >
                ❤
              </button>
              <button
                type="button"
                className={`rounded-full p-2 hover:bg-gray-50 ${isInactive ? "opacity-50 cursor-not-allowed" : ""}`}
                aria-label="Compartir"
                title={isInactive ? "Publicación pausada o cancelada (no compartible)" : "Compartir"}
                onClick={() => {
                  if (isInactive) {
                    window.alert("Esta publicación se encuentra pausada o cancelada y no puede compartirse mientras no esté activa.");
                    return;
                  }
                  if (!publicationId) return;
                  trackPublicationMetric(publicationId, "share");
                  setShareMenuOpen(true);
                }}
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2.5 text-sm text-gray-600">
            {effectiveLogo ? (
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={effectiveLogo}
                  alt={publisherName ?? "Logo"}
                  className="h-full w-full object-contain rounded-full"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (website && !target.src.includes("google.com/s2/favicons")) {
                      try {
                        const host = new URL(website).hostname;
                        target.src = `https://www.google.com/s2/favicons?domain=${host}&sz=128`;
                        return;
                      } catch {}
                    }
                    target.style.display = "none";
                  }}
                />
              </div>
            ) : null}
            <span className="font-semibold text-gray-900 leading-snug">
              {publisherName
                ? String(publisherName)
                    .replace(/^Informaci[oó]n\s+de\s+/i, "")
                    .split(/\s*[-–—|]\s*/)[0]
                    .trim()
                : t("oferente_nombre_placeholder")}
            </span>
          </div>

          {titleLabel ? (
            <div className="mt-3 text-xl font-semibold text-[#0B8FA3] md:text-2xl">{titleLabel}</div>
          ) : null}

          {languages.length ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <span>{t("idiomas_atencion")}</span>
              <div className="flex flex-wrap gap-2">
                {languages.map((lang) => (
                  <span
                    key={lang}
                    className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {destinationPlace ? (
            <div className="mt-3 inline-flex flex-wrap items-center gap-2 text-xs text-gray-600">
              <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-teal-700">
                {`${destinationPlace}, ${t("te_espera")}`}
              </span>
              {resolvedMapUrl ? (
                <a
                  className="text-teal-700 underline"
                  href={resolvedMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("ver_mapa")}
                </a>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={isSplit ? "md:border-l md:border-gray-200 md:pl-4" : ""}>
          <div className="mt-4 md:mt-3">
            <div className="flex flex-wrap items-center gap-2">
              {(showAllTags ? secondaryTags : secondaryTags.slice(0, 5)).map((tag) => (
                <span
                  key={tag}
                  className="inline-flex rounded-full bg-[#E8F1FF] px-3 py-1 text-xs text-[#2B4A8C]"
                >
                  {tag}
                </span>
              ))}
              {secondaryTags.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllTags((prev) => !prev)}
                  className="inline-flex items-center rounded-full border border-[#0B8FA3]/30 bg-white px-3 py-1 text-xs font-semibold text-[#0B8FA3] transition hover:bg-[#0B8FA3]/5"
                >
                  {showAllTags ? (locale === "en" ? "Show less" : locale === "it" ? "Mostra meno" : "Ver menos") : (t("ver_mas") || "Ver más")}
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-4 text-sm text-gray-500">{t("precio_label")}</div>
          <div className="mt-1 text-2xl font-semibold text-[#0B8FA3]">{formattedPrice}</div>
        </div>
      </div>
      <SharePublicationDialog
        open={shareMenuOpen}
        onClose={() => setShareMenuOpen(false)}
        shareTitle={shareTitle}
        shareUrl={shareUrl}
      />
    </div>
  );
}

