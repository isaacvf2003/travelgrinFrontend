"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import ButtonSolid from "@/components/ButtonSolid";
import DestinationSelect from "@/components/DestinationSelect";
import { useTranslation } from "@/app/hooks/useTranslation";
import { useCountry } from "@/app/context/CountryProvider";
import { readStoredDestination, writeStoredDestination } from "@/app/lib/destinationStore";
import { useSearchNavigation } from "./SearchNavigationContext";
import {
  toCasualConversationalSuggestion,
  detectCategoryAndSubcategoriesFromQuery,
  type SanitizedSuggestionItem,
} from "@/app/lib/smartSearchClient";

type CategoryLite = {
  id: string;
  parentId?: string | null;
  blockId?: string | null;
  order?: number;
  description: string;
  descriptionI18n?: Record<string, string> | null;
  iconImageUrl?: string | null;
  isPublicVisible?: boolean;
  isPrimaryCategory?: boolean;
  visibleInCard?: boolean;
};

const TYPEWRITER_PHRASES: Record<string, string[]> = {
  es: [
    "Búsqueda inteligente con IA (ej: estudiar medicina en Mendoza y cobertura móvil)",
    "Quiero estudiar medicina en Córdoba",
    "Busco visa de trabajo y residencia en Argentina",
    "Necesito eSIM y chip prepago con internet para viajar",
    "Busco alquiler de departamento o alojamiento amoblado",
    "Pasantías profesionales en Buenos Aires",
    "Entrenar en clubes de fútbol de Argentina",
    "Asistencia legal y asesoría migratoria",
  ],
  en: [
    "Smart AI search (e.g. study medicine in Mendoza and mobile data)",
    "I want to study medicine in Córdoba",
    "Looking for work visa and residency in Argentina",
    "Need an eSIM with data for travel",
    "Apartment rental and student housing in Buenos Aires",
    "Professional internships in Argentina",
  ],
  pt: [
    "Busca inteligente com IA (ex: estudar medicina em Mendoza e cobertura móvel)",
    "Quero estudar medicina em Córdoba",
    "Preciso de visto de trabalho e residência na Argentina",
    "Quero eSIM e chip com internet para viajar",
    "Aluguel de apartamento e acomodação estudantil",
  ],
  it: [
    "Ricerca intelligente con IA (es: studiare medicina a Mendoza e dati mobili)",
    "Vorrei studiare medicina a Córdoba",
    "Cerco visto di lavoro e residenza in Argentina",
    "Ho bisogno di una eSIM per viaggiare",
  ],
};

const FALLBACK_DEFAULT_SUGGESTIONS: Record<string, string[]> = {
  es: [
    "Estudiar medicina en Mendoza",
    "Cobertura de celular e internet en Argentina",
    "Trámite de visa y residencia",
    "Obra social y centros médicos en Córdoba",
    "Alquiler de departamentos amoblados",
    "Pasantías profesionales en Buenos Aires",
    "Negocios y red de emprendedores",
    "Entrenar en clubes de fútbol de Argentina",
  ],
  en: [
    "Study medicine in Mendoza",
    "Mobile data and eSIM in Argentina",
    "Work visa and residence permit",
    "Health insurance and medical centers in Córdoba",
    "Furnished apartment rentals",
    "Professional internships in Buenos Aires",
  ],
  pt: [
    "Estudar medicina em Mendoza",
    "eSIM e chip com internet na Argentina",
    "Visto de trabalho e residência",
    "Seguro saúde e centros médicos em Córdoba",
    "Aluguel de apartamentos mobiliados",
  ],
  it: [
    "Studiare medicina a Mendoza",
    "eSIM e dati mobili in Argentina",
    "Visto di lavoro e residenza",
    "Assicurazione sanitaria e centri medici",
    "Affitto di appartamenti arredati",
  ],
};

function normalizeTypoText(input: unknown): string {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function SearchBar() {
  const { params, applySearchParams, isNavigating } = useSearchNavigation();
  const { t, locale } = useTranslation();
  const { selectedCountry, isCountryHydrated } = useCountry();

  const searchingLabel =
    locale === "en"
      ? "Searching..."
      : locale === "pt"
        ? "Buscando..."
        : locale === "it"
          ? "Ricerca in corso..."
          : "Buscando...";

  const [destinationCountry, setDestinationCountry] = useState(
    params.get("destinationCountry") || readStoredDestination() || ""
  );
  const [destinationError, setDestinationError] = useState(false);
  const [searchValue, setSearchValue] = useState(params.get("q") || "");
  const [isFocused, setIsFocused] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [allCategories, setAllCategories] = useState<CategoryLite[]>([]);
  const [titlePool, setTitlePool] = useState<SanitizedSuggestionItem[]>([]);

  // Sync external changes to params (e.g., when compact search executes)
  useEffect(() => {
    const qParam = params.get("q") || "";
    if (qParam !== searchValue && document.activeElement !== inputRef.current) {
      setSearchValue(qParam);
    }
    const destParam = params.get("destinationCountry") || "";
    if (destParam && destParam !== destinationCountry) {
      setDestinationCountry(destParam);
      writeStoredDestination(destParam);
    }
  }, [params]);

  useEffect(() => {
    if (destinationCountry.trim()) {
      writeStoredDestination(destinationCountry);
      setDestinationError(false);
    }
  }, [destinationCountry]);

  // Load categories taxonomy
  useEffect(() => {
    let active = true;
    fetch("/api/categories")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        const items: CategoryLite[] = Array.isArray(data?.items) ? data.items : [];
        setAllCategories(items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Typewriter effect state
  const typewriterPhrases = useMemo(
    () => TYPEWRITER_PHRASES[locale] ?? TYPEWRITER_PHRASES.es,
    [locale]
  );
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [typewriterText, setTypewriterText] = useState("");

  useEffect(() => {
    if (searchValue) {
      setTypewriterText("");
      return;
    }

    const currentPhrase = typewriterPhrases[phraseIdx % typewriterPhrases.length] || "";
    let timer: NodeJS.Timeout;

    if (!isDeleting) {
      if (charIdx < currentPhrase.length) {
        timer = setTimeout(() => {
          setCharIdx((prev) => prev + 1);
          setTypewriterText(currentPhrase.slice(0, charIdx + 1));
        }, 55);
      } else {
        timer = setTimeout(() => {
          setIsDeleting(true);
        }, 2200);
      }
    } else {
      if (charIdx > 0) {
        timer = setTimeout(() => {
          setCharIdx((prev) => prev - 1);
          setTypewriterText(currentPhrase.slice(0, charIdx - 1));
        }, 30);
      } else {
        setIsDeleting(false);
        setPhraseIdx((prev) => (prev + 1) % typewriterPhrases.length);
        timer = setTimeout(() => {}, 400);
      }
    }

    return () => clearTimeout(timer);
  }, [charIdx, isDeleting, phraseIdx, typewriterPhrases, searchValue]);

  const humanizePool = useCallback(
    (items: SanitizedSuggestionItem[]): SanitizedSuggestionItem[] => {
      return items.map((item) => {
        const casual = toCasualConversationalSuggestion(
          item.originalTitle || item.title,
          locale,
          {
            city: item.city,
            country: item.country || destinationCountry || "Argentina",
            category: item.category,
            primaryGroupKey: item.primaryGroupKey,
          }
        );
        return {
          ...item,
          title: casual,
        };
      });
    },
    [locale, destinationCountry]
  );

  // Load real publication suggestions pool rotated every 24-48 hours
  useEffect(() => {
    const cacheKey = `tg_sug_pool_v7:${locale}:${destinationCountry || "all"}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTitlePool(humanizePool(parsed));
          return;
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }

    const controller = new AbortController();
    const url = destinationCountry
      ? `/api/publications?destinationCountry=${encodeURIComponent(destinationCountry)}&limit=40`
      : `/api/publications?limit=40`;

    fetch(url, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const rawItems = Array.isArray(data?.items) ? data.items : [];
        const sanitized: SanitizedSuggestionItem[] = rawItems
          .map((p: any) => ({
            id: String(p.id || ""),
            title: String(p.title || ""),
            originalTitle: String(p.title || ""),
            city: p.city || null,
            country: p.country || null,
            category: p.category || null,
            primaryGroupKey: p.primaryGroupKey || null,
          }))
          .filter((p) => p.title.length >= 3);

        if (sanitized.length > 0) {
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(sanitized));
          } catch {
            // Ignore quota exceeded
          }
          setTitlePool(humanizePool(sanitized));
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [destinationCountry, locale, humanizePool]);

  // Click outside listener for suggestions popover
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter and display suggestions (rotating every 24h via daySeed)
  const suggestionsList = useMemo(() => {
    const norm = normalizeTypoText(searchValue);
    const fallbackList = FALLBACK_DEFAULT_SUGGESTIONS[locale] ?? FALLBACK_DEFAULT_SUGGESTIONS.es;

    if (titlePool.length > 0) {
      const uniqueTitles: string[] = [];
      const seen = new Set<string>();
      for (const item of titlePool) {
        const key = normalizeTypoText(item.title || "");
        if (key && !seen.has(key)) {
          seen.add(key);
          uniqueTitles.push(item.title);
        }
      }

      if (!norm) {
        const daySeed = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
        const count = Math.min(8, uniqueTitles.length);
        const startIndex = (daySeed * 3) % uniqueTitles.length;
        const rotated: string[] = [];
        for (let i = 0; i < count; i++) {
          rotated.push(uniqueTitles[(startIndex + i) % uniqueTitles.length]);
        }
        return Array.from(new Set(rotated)).slice(0, 8);
      }

      const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
      const matched = uniqueTitles.filter((title) => {
        const normTitle = normalizeTypoText(title);
        return tokens.some((token) => normTitle.includes(token));
      });

      if (matched.length > 0) {
        return Array.from(new Set(matched)).slice(0, 8);
      }
      return uniqueTitles.slice(0, 8);
    }

    if (!norm) return fallbackList;
    const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
    const matched = fallbackList.filter((item) => {
      const normItem = normalizeTypoText(item);
      return tokens.some((token) => normItem.includes(token));
    });
    return (matched.length > 0 ? matched : fallbackList).slice(0, 8);
  }, [searchValue, titlePool, locale]);

  const handleSearch = (optionalQuery?: string) => {
    const queryToSearch = (typeof optionalQuery === "string" ? optionalQuery : searchValue).trim();
    const hasDestinationFilter = Boolean(destinationCountry.trim());

    setIsFocused(false);

    // Detect matching category and subcategories
    const { matchedCategories, matchedSubcategories } = detectCategoryAndSubcategoriesFromQuery(
      queryToSearch,
      allCategories
    );

    if (hasDestinationFilter) {
      fetch("/api/destination-searches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationCountry: destinationCountry.trim(),
          passportCountry: selectedCountry || "",
          category: matchedCategories[0] || "",
          source: "buscar-top-search",
        }),
        keepalive: true,
      }).catch(() => null);
    }

    applySearchParams((next) => {
      if (queryToSearch) next.set("q", queryToSearch);
      else next.delete("q");

      if (matchedCategories.length > 0) {
        next.set("category", matchedCategories.join(","));
      } else {
        next.delete("category");
      }

      if (matchedSubcategories.length > 0) {
        next.set("subcategory", matchedSubcategories.join(","));
      } else {
        next.delete("subcategory");
      }

      if (hasDestinationFilter) {
        next.set("destinationCountry", destinationCountry.trim());
      } else {
        next.delete("destinationCountry");
      }

      if (selectedCountry) {
        next.set("country", selectedCountry);
      } else if (isCountryHydrated) {
        next.delete("country");
      }

      next.delete("page");
      next.delete("prestacionesPage");
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSearch();
    } else if (e.key === "Escape") {
      setIsFocused(false);
    }
  };

  const handleSelectSuggestion = (suggestion: string) => {
    setSearchValue(suggestion);
    setIsFocused(false);
    handleSearch(suggestion);
  };

  const handleClear = () => {
    setSearchValue("");
    if (inputRef.current) inputRef.current.value = "";
    handleSearch("");
  };

  return (
    <div className="relative isolate z-[85] w-full max-w-6xl mx-auto">
      {/* Distribución exacta: 60% buscador, 24% destino, 16% botón, con 16px (gap-4) de separación */}
      <div className="flex w-full flex-col lg:flex-row gap-4 items-center justify-between">
        {/* Smart AI Search Bar (≈ 60%): alto 52px, radio 12px */}
        <div ref={containerRef} data-search-popover-open={isFocused ? "true" : "false"} className="w-full lg:flex-[60] lg:min-w-0 relative z-[80] group">
          {/* Rotating neon light border */}
          <div className="pointer-events-none absolute -inset-[1px] rounded-[12px] overflow-hidden z-0">
            <div
              className="absolute -inset-[200%] m-auto"
              style={{
                background: `conic-gradient(from 0deg, 
                  transparent 0%, 
                  rgba(255, 255, 255, 0.6) 15%, 
                  #00d4ff 25%, 
                  rgba(255, 255, 255, 0.8) 35%, 
                  transparent 45%, 
                  transparent 55%, 
                  rgba(255, 255, 255, 0.6) 65%, 
                  #00d4ff 75%, 
                  rgba(255, 255, 255, 0.8) 85%, 
                  transparent 100%)`,
                animation: "spin 4s linear infinite",
              }}
            />
          </div>

          {/* Clean white inner mask */}
          <div
            className="pointer-events-none absolute inset-[1.5px] rounded-[10.5px] bg-white z-[1]"
            style={{
              boxShadow: "0 0 10px rgba(0,212,255,0.2)",
            }}
          />

          {/* Input field container: h-[52px] */}
          <div className="relative z-10 flex items-center h-[52px] px-4 w-full bg-transparent rounded-[12px] shadow-sm hover:shadow-md transition-all duration-300">
            <Search className="h-4.5 w-4.5 text-[#14A7B8] shrink-0 mr-3" />
            <input
              ref={inputRef}
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              spellCheck={false}
              placeholder={typewriterText || typewriterPhrases[0]}
              className="w-full bg-transparent text-[14px] md:text-[14.5px] font-medium text-[#273166] outline-none placeholder:text-gray-400 p-0 m-0 border-0"
            />
            {searchValue ? (
              <button
                type="button"
                onClick={handleClear}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition ml-2"
                title="Limpiar búsqueda"
              >
                <X className="h-3 w-3" />
              </button>
            ) : null}
          </div>

          {/* Contextual Suggestions Popover */}
          {isFocused && (
            <div
              className="absolute left-0 right-0 top-full mt-2 z-30 max-h-80 overflow-y-auto overscroll-contain rounded-[12px] bg-white p-3 shadow-2xl border border-gray-100 transition-all animate-in fade-in slide-in-from-top-2 duration-200"
              style={{ overscrollBehavior: "contain" }}
            >
              <div className="sticky top-0 z-20 -mt-1 mb-2.5 flex items-center justify-between bg-white/95 pb-1 pt-1 backdrop-blur-md px-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#14A7B8]" />
                  {t("sugerencias_necesidades") || "Sugerencias basadas en tus necesidades"}
                </span>
                <span className="text-[10px] text-slate-400 font-normal">Travelgrin AI</span>
              </div>

              <div className="space-y-1">
                {suggestionsList.map((item, idx) => (
                  <button
                    key={`searchbar-sug-${idx}-${item}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(item);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] font-medium text-[#3A4559] hover:bg-[#EAF9FB] hover:text-[#14758B] transition-colors"
                  >
                    <Search className="h-3.5 w-3.5 text-[#14A7B8] shrink-0" />
                    <span className="flex-1 truncate">{item}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Destination selector (≈ 24%): alto 52px, radio 12px */}
        <div
          style={{ backgroundColor: "#F6F6F6" }}
          className="rounded-[12px] w-full lg:flex-[24] lg:min-w-0 text-black relative h-[52px] shadow-sm hover:shadow-md transition-all duration-300"
        >
          <div className="relative z-[70]">
            <DestinationSelect
              destinationCountry={destinationCountry}
              setDestinationCountry={setDestinationCountry}
              label={t("lugar_de_destino")}
              customClass="mb-0 text-black pb-0"
              labelStyle="top-[16px] left-9 text-[13.5px]"
              buttonClass="h-[52px] pl-9 text-[14px] rounded-[12px]"
              isInModal={false}
              textBuscarPais={t("buscar_pais")}
              noHayPaises={t("no_hay_paises")}
              publishedOnly={true}
              error={destinationError}
            />
          </div>
        </div>

        {/* Submit button (≈ 16%): alto 52px, radio 12px */}
        <div className="relative z-[60] w-full lg:flex-[16] lg:min-w-0">
          <ButtonSolid
            title={isNavigating ? searchingLabel : t("buscar")}
            hexButton="#15A4AE"
            classStyle="w-full h-[52px] rounded-[12px] font-medium text-white transition-all duration-300 shadow-sm hover:shadow-md flex items-center justify-center text-[15px]"
            hasSubmit={true}
            onSubmit={() => handleSearch()}
            disabled={isNavigating}
          />
        </div>
      </div>

      <style jsx>{`
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}
