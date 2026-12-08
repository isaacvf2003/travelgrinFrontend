"use client";

import { useSmartSearchPreview } from "@/app/hooks/useSmartSearchPreview";
import SmartSearchVerification from "@/components/SmartSearchVerification";
import { useSmartSearchSuggestions } from "@/app/hooks/useSmartSearchSuggestions";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import ButtonSolid from "@/components/ButtonSolid";
import DestinationSelect from "@/components/DestinationSelect";
import { useTranslation } from "@/app/hooks/useTranslation";
import { useCountry } from "@/app/context/CountryProvider";
import { readStoredDestination, writeStoredDestination } from "@/app/lib/destinationStore";
import { useSearchNavigation } from "./SearchNavigationContext";
import {
  detectCategoryAndSubcategoriesFromQuery,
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

const NEUTRAL_PLACEHOLDER_BY_LOCALE: Record<string, string> = {
  es: "Búsqueda inteligente con IA...",
  en: "Smart AI search...",
  pt: "Busca inteligente com IA...",
  it: "Ricerca intelligente con IA...",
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
  const { params, applySearchParams, isSearching } = useSearchNavigation();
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
    params.get("destinationCountry") || ""
  );
  const destinationEdited = useRef(false);
  const [destinationError, setDestinationError] = useState(false);
  const [searchValue, setSearchValue] = useState(params.get("q") || "");
  const [isFocused, setIsFocused] = useState(false);
  const preview = useSmartSearchPreview(searchValue,isFocused,locale,destinationCountry,selectedCountry || params.get("country") || "");

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ignoreScrollUntilRef = useRef<number>(0);
  const scrollStartYRef = useRef<number>(0);

  const [allCategories, setAllCategories] = useState<CategoryLite[]>([]);

  // Sync external changes to params (e.g., when compact search executes)
  useEffect(() => {
    const qParam = params.get("q") || "";
    if (qParam !== searchValue && document.activeElement !== inputRef.current) {
      setSearchValue(qParam);
    }
  }, [params]);
  const committedDestination = params.get("destinationCountry");
  useEffect(() => {
    if (committedDestination !== null) {
      setDestinationCountry(committedDestination);
      writeStoredDestination(committedDestination);
    } else if (!destinationEdited.current) {
      setDestinationCountry(readStoredDestination());
    }
  }, [committedDestination]);

  const changeDestination = (country:string) => {
    destinationEdited.current = true;
    setDestinationCountry(country);
    writeStoredDestination(country);
    setDestinationError(false);
    applySearchParams(next => {
      if (country.trim()) next.set("destinationCountry",country.trim());
      else next.delete("destinationCountry");
      if(next.get("autoCategory")==="1")next.delete("category");
      next.delete("autoCategory");
      next.delete("page");
      next.delete("prestacionesPage");
    }, "context");
  };

  // Sync passport selected in NavBar (from any page) with /buscar ?country= param
  useEffect(() => {
    if (!isCountryHydrated) return;
    const desiredPassport = selectedCountry.trim();
    const currentUrlPassport = (params.get("country") || "").trim();
    const savedDestination = committedDestination === null && !destinationEdited.current ? readStoredDestination() : "";
    if (currentUrlPassport.toLowerCase() === desiredPassport.toLowerCase() && !savedDestination) return;

    applySearchParams((next) => {
      if(desiredPassport)next.set("country", desiredPassport);else next.delete("country");
      if (savedDestination && !next.has("destinationCountry")) next.set("destinationCountry",savedDestination);
      next.delete("page");
      next.delete("prestacionesPage");
    }, "context");
  }, [isCountryHydrated, selectedCountry, params, applySearchParams, committedDestination]);

  // Store explicit changes only; hydration must not erase a saved destination.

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

  // Typewriter effect state: strictly driven by live active offers in titlePool
  const titlePool = useSmartSearchSuggestions(locale, destinationCountry, selectedCountry || params.get("country") || "");
  const contextualPool = useSmartSearchSuggestions(locale, destinationCountry, selectedCountry || params.get("country") || "", searchValue, isFocused && Boolean(searchValue.trim()));
  const typewriterPhrases = useMemo(() => {
    const intro = NEUTRAL_PLACEHOLDER_BY_LOCALE[locale] ?? NEUTRAL_PLACEHOLDER_BY_LOCALE.es;
    const seen = new Set<string>();
    const livePhrases: string[] = [];
    for (const item of titlePool) {
      const title = String(item.title || "").trim();
      const key = normalizeTypoText(title);
      if (key && !seen.has(key)) {
        seen.add(key);
        livePhrases.push(title);
        if (livePhrases.length >= 8) break;
      }
    }
    return livePhrases.length > 0 ? [intro, ...livePhrases] : [intro];
  }, [locale, titlePool]);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [typewriterText, setTypewriterText] = useState("");

  useEffect(() => {
    setPhraseIdx(0);
    setCharIdx(0);
    setIsDeleting(false);
    setTypewriterText("");
  }, [typewriterPhrases]);

  useEffect(() => {
    if (searchValue) {
      setTypewriterText("");
      return;
    }

    if (typewriterPhrases.length <= 1) {
      setTypewriterText(typewriterPhrases[0] || "");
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

  // Click/tap outside listener for suggestions popover
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  // Coordinate mobile floating buttons + auto-close suggestions when user scrolls away on mobile
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isFocused) {
      document.documentElement.dataset.tgMobileSearchOpen = "true";
    } else {
      delete document.documentElement.dataset.tgMobileSearchOpen;
    }
    window.dispatchEvent(new Event("tg:mobile-search-ui"));

    if (!isFocused || window.innerWidth >= 768) return;

    const settleTimer = window.setTimeout(() => {
      scrollStartYRef.current = window.scrollY;
    }, 520);

    const onWindowScroll = () => {
      if (Date.now() < ignoreScrollUntilRef.current) {
        scrollStartYRef.current = window.scrollY;
        return;
      }
      if (Math.abs(window.scrollY - scrollStartYRef.current) >= 24) {
        setIsFocused(false);
        inputRef.current?.blur();
      }
    };

    window.addEventListener("scroll", onWindowScroll, { passive: true });
    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener("scroll", onWindowScroll);
    };
  }, [isFocused]);

  useEffect(() => {
    return () => {
      if (typeof document !== "undefined") {
        delete document.documentElement.dataset.tgMobileSearchOpen;
        window.dispatchEvent(new Event("tg:mobile-search-ui"));
      }
    };
  }, []);

  const handleMobileFocusPosition = () => {
    setIsFocused(true);
    if (typeof window === "undefined" || window.innerWidth >= 768) return;
    ignoreScrollUntilRef.current = Date.now() + 650;
    scrollStartYRef.current = window.scrollY;
    window.requestAnimationFrame(() => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < 76 || rect.top > 132) {
        const targetY = Math.max(0, window.scrollY + rect.top - 88);
        window.scrollTo({ top: targetY, behavior: "smooth" });
      }
    });
  };

  // Filter and display suggestions strictly from real active catalog offers (never hardcoded nonexistent offers)
  const suggestionsList = useMemo(() => {
    const pool = searchValue.trim() ? contextualPool : titlePool;
    const unique = new Map<string,string>();
    for (const item of pool) {
      const title = String(item.title || "").trim();
      const key = normalizeTypoText(title);
      if (key && !unique.has(key)) unique.set(key,title);
    }
    return Array.from(unique.values()).slice(0,8);
  }, [searchValue, contextualPool, titlePool]);

  const handleSearch = (optionalQuery?: string) => {
    const queryToSearch = (typeof optionalQuery === "string" ? optionalQuery : searchValue).trim();
    const hasDestinationFilter = Boolean(destinationCountry.trim());

    setIsFocused(false);
    destinationEdited.current = true;
    writeStoredDestination(destinationCountry);

    // Detect matching category and subcategories
    const { matchedCategories } = detectCategoryAndSubcategoriesFromQuery(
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
      if (next.get("autoCategory")==="1") next.delete("category");
      next.delete("autoCategory");
      if (queryToSearch) next.set("q", queryToSearch);
      else next.delete("q");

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
    }, "search");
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
        <div
          ref={containerRef}
          data-search-popover-open={isFocused ? "true" : "false"}
          className={`w-full lg:flex-[60] lg:min-w-0 relative group ${isFocused ? "z-[250]" : "z-[80]"}`}
        >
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
              aria-label={t("buscar")}
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onFocus={handleMobileFocusPosition}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              spellCheck={false}
              placeholder={typewriterText || typewriterPhrases[0]}
              className="w-full bg-transparent text-[16px] md:text-[14.5px] font-medium text-[#273166] outline-none placeholder:text-gray-400 p-0 m-0 border-0"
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
          {isFocused && (suggestionsList.length > 0 || preview.status !== "idle") && (
            <div
              data-search-popover="true"
              className="absolute left-0 right-0 top-full mt-2 z-[260] max-h-[42svh] md:max-h-80 overflow-y-auto overscroll-contain rounded-[12px] bg-white p-3 shadow-2xl border border-gray-100 transition-all animate-in fade-in slide-in-from-top-2 duration-200"
              style={{ overscrollBehavior: "contain" }}
            >
              <SmartSearchVerification preview={preview} locale={locale} onSelect={()=>setIsFocused(false)} />
              {suggestionsList.length > 0 && <>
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
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectSuggestion(item)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] font-medium text-[#3A4559] hover:bg-[#EAF9FB] hover:text-[#14758B] transition-colors"
                  >
                    <Search className="h-3.5 w-3.5 text-[#14A7B8] shrink-0" />
                    <span className="flex-1 truncate">{item}</span>
                  </button>
                ))}
              </div>
              </>}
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
              setDestinationCountry={changeDestination}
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
            title={<span className="inline-flex items-center justify-center gap-2"><Sparkles aria-hidden="true" className="size-4 shrink-0" />{isSearching ? searchingLabel : t("buscar")}</span>}
            hexButton="#15A4AE"
            classStyle="w-full h-[52px] rounded-[12px] font-medium text-white transition-all duration-300 shadow-sm hover:shadow-md flex items-center justify-center text-[15px]"
            hasSubmit={true}
            onSubmit={() => handleSearch()}
            disabled={isSearching}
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
