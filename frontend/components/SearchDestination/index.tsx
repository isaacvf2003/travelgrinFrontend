"use client";

import { useSmartSearchPreview } from "@/app/hooks/useSmartSearchPreview";
import SmartSearchVerification from "@/components/SmartSearchVerification";
import { useSmartSearchSuggestions } from "@/app/hooks/useSmartSearchSuggestions";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Sparkles, X } from "lucide-react";
import ButtonSolid from "../ButtonSolid";
import DestinationSelect from "../DestinationSelect";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText } from "@/app/lib/i18nContent";
import { useCountry } from "@/app/context/CountryProvider";
import { readStoredDestination, writeStoredDestination } from "@/app/lib/destinationStore";
import {
  detectCategoryAndSubcategoriesFromQuery,
} from "@/app/lib/smartSearchClient";

type FilterGroupLite = {
  id: string;
  key?: string;
  label?: string;
  labelI18n?: Record<string, string> | null;
  imageUrl?: string | null;
  taxonomyType?: string;
  order?: number;
};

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

export default function SearchDestination() {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const { selectedCountry } = useCountry();

  const [destinationCountry, setDestinationCountry] = useState<string>("");
  const [destinationError, setDestinationError] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const preview = useSmartSearchPreview(searchValue,isFocused,locale,destinationCountry,selectedCountry || "");

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ignoreScrollUntilRef = useRef<number>(0);
  const scrollStartYRef = useRef<number>(0);

  const [allCategories, setAllCategories] = useState<CategoryLite[]>([]);

  // Typewriter effect state: strictly driven by live active offers in titlePool
  const titlePool = useSmartSearchSuggestions(locale, destinationCountry, selectedCountry || "");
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
        timer = setTimeout(() => { }, 400);
      }
    }

    return () => clearTimeout(timer);
  }, [charIdx, isDeleting, phraseIdx, typewriterPhrases, searchValue]);

  useEffect(() => {
    const savedDestination = readStoredDestination();
    if (savedDestination) setDestinationCountry(savedDestination);
  }, []);

  useEffect(() => {
    writeStoredDestination(destinationCountry);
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
      .catch(() => { });
    return () => {
      active = false;
    };
  }, []);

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
    const norm = normalizeTypoText(searchValue);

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

    return [];
  }, [searchValue, titlePool]);

  const handleSearch = (optionalQuery?: string) => {
    const queryToSearch = (typeof optionalQuery === "string" ? optionalQuery : searchValue).trim();
    const hasDestinationFilter = Boolean(destinationCountry.trim());

    setIsFocused(false);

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
          source: "home-search",
        }),
        keepalive: true,
      }).catch(() => null);
    }

    const params = new URLSearchParams();
    if (queryToSearch) params.set("q", queryToSearch);

    if (selectedCountry) params.set("country", selectedCountry);
    if (hasDestinationFilter) params.set("destinationCountry", destinationCountry.trim());
    params.set("page", "1");

    router.push(`/buscar?${params.toString()}`);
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
  };

  const handleClear = () => {
    setSearchValue("");
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div
      className="h-auto min-h-[25rem] lg:min-h-[13rem] w-full flex flex-col px-4 sm:px-6 md:px-8 py-6 lg:py-0 justify-center items-center max-w-[25rem] sm:max-w-[41rem] md:max-w-full mx-auto md:mx-0"
      style={{ backgroundColor: "#EEEEEE", borderRadius: "36px" }}
    >
      <h2
        className="text-[22px] md:text-[25.76px] mb-4 text-center font-bold"
        style={{ color: "#273166" }}
      >
        {t("aqui_comienza_tu_viaje")}
      </h2>

      <div className="flex w-full flex-col lg:flex-row lg:space-x-2 space-y-4 lg:space-y-0 justify-center">
        {/* Smart AI Search Bar with Finer, Always-Active Neon Border Light Glow (like navbar) */}
        <div
          ref={containerRef}
          data-search-popover-open={isFocused ? "true" : "false"}
          className={`w-full relative group ${isFocused ? "z-[250]" : "z-[80]"}`}
        >
          {/* Rotating neon light border - siempre visible y fino */}
          <div className="pointer-events-none absolute -inset-[1px] rounded-xl overflow-hidden z-0">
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

          {/* Clean white inner mask (1.5px fino) */}
          <div
            className="pointer-events-none absolute inset-[1.5px] rounded-[10px] bg-white z-[1]"
            style={{
              boxShadow: "0 0 10px rgba(0,212,255,0.2)",
            }}
          />

          {/* Input field container */}
          <div className="relative z-10 flex items-center h-[4rem] px-4 w-full bg-transparent rounded-xl shadow-lg group-hover:shadow-2xl transition-all duration-300 transform group-hover:-translate-y-1">
            <Search className="h-5 w-5 text-[#14A7B8] shrink-0 mr-3" />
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
              className="w-full bg-transparent text-[16px] md:text-[15px] font-medium text-[#273166] outline-none placeholder:text-gray-400 p-0 m-0 border-0"
            />
            {searchValue ? (
              <button
                type="button"
                onClick={handleClear}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition ml-2"
                title="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {/* Contextual Suggestions Popover */}
          {isFocused && (suggestionsList.length > 0 || preview.status !== "idle") && (
            <div
              data-search-popover="true"
              className="absolute left-0 right-0 top-full mt-2 z-[260] max-h-[42svh] md:max-h-80 overflow-y-auto overscroll-contain rounded-xl bg-white p-3 shadow-2xl border border-gray-100 transition-all animate-in fade-in slide-in-from-top-2 duration-200"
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
                    key={`home-sug-${idx}-${item}`}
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

        {/* Destination selector */}
        <div
          style={{ backgroundColor: "#F6F6F6" }}
          className="rounded-lg w-full lg:w-[22rem] text-black relative h-[4rem] shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"
        >
          <div className="relative z-[70]">
            <DestinationSelect
              destinationCountry={destinationCountry}
              setDestinationCountry={setDestinationCountry}
              label={t("lugar_de_destino")}
              customClass="mb-0 text-black pb-4"
              labelStyle="top-[23px] left-10"
              buttonClass="h-[4rem] pl-10"
              isInModal={false}
              textBuscarPais={t("buscar_pais")}
              noHayPaises={t("no_hay_paises")}
              publishedOnly={true}
              error={destinationError}
            />
          </div>
        </div>

        {/* Submit button */}
        <ButtonSolid
          title={<span className="inline-flex items-center justify-center gap-2"><Sparkles aria-hidden="true" className="size-4 shrink-0" />{t("buscar")}</span>}
          hexButton="#15A4AE"
          classStyle="z-0 cursor-pointer w-full lg:w-[9rem] bg-teal-500 hover:bg-teal-600 text-white px-4 py-3 rounded-lg font-medium transition-all duration-300 h-[4rem] shadow-lg hover:shadow-xl transform hover:-translate-y-1"
          hasSubmit={true}
          onSubmit={() => handleSearch()}
        />
      </div>

      <p className="text-center mt-[12px] text-[14px] text-gray-600">
        {t("filtramos_para_ti")}
      </p>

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
