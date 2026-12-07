"use client";

import { useSmartSearchSuggestions } from "@/app/hooks/useSmartSearchSuggestions";
import type { SanitizedSuggestionItem } from "@/app/lib/smartSearchClient";

import Link from "next/link";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@/app/hooks/useTranslation";
import {
  ArrowUpRight,
  CheckCircle2,
  Globe,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useSearchNavigation } from "./SearchNavigationContext";
import { publicationPath } from "@/app/lib/publicationSlug";

import type { LivePreviewResultItem } from "@/app/lib/smartSearchScraping";

type SearchEntry = [string, string | string[] | undefined];

const NEUTRAL_PLACEHOLDER_BY_LOCALE: Record<string, string> = {
  es: "Búsqueda inteligente con IA...",
  en: "Smart AI search...",
  pt: "Busca inteligente com IA...",
  it: "Ricerca intelligente con IA...",
};

const COMMON_TYPOS: Array<[RegExp, string]> = [
  [/\buan\b/gi, "una"],
  [/\bcovertura\b/gi, "cobertura"],
  [/\bmobil\b/gi, "movil"],
  [/\bcel\b/gi, "celular"],
  [/\bmenodza\b/gi, "mendoza"],
  [/\bestuio\b/gi, "estudio"],
  [/\bestudios\b/gi, "estudio"],
  [/\btelefona\b/gi, "telefonia"],
  [/\bmedisina\b/gi, "medicina"],
  [/\bsiglo21\b/gi, "siglo 21"],
  [/\buncuyo\b/gi, "uncuyo"],
  [/\bobrasocial\b/gi, "obra social"],
];

const CLIENT_ROTATION_STEP = 4;
const LOCAL_FILLER_WORDS = new Set([
  "de", "la", "el", "en", "y", "a", "o", "los", "las", "un", "una", "unos", "unas",
  "por", "para", "con", "sin", "que", "como", "quiero", "necesito", "busco", "estoy",
  "ir", "me", "voy", "viajar", "hacer", "tener", "ver", "hay", "donde", "cual", "hola",
  "che", "amigo", "porfa", "favor", "poder", "puedo", "sobre", "al", "del", "mi", "tu",
  "su", "es", "son", "esta", "este", "eso", "aqui", "alla", "alli", "aca",
]);

function normalizeTypoText(str: string): string {
  let res = str.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  for (const [pattern, rep] of COMMON_TYPOS) {
    res = res.replace(pattern, rep);
  }
  return res;
}

export default function SearchForm({
  q,
  preservedEntries,
}: {
  q: string;
  preservedEntries: SearchEntry[];
}) {
  const { t, locale } = useTranslation();
  const { params, applySearchParams, isNavigating } = useSearchNavigation();
  const [inputValue, setInputValue] = useState(q || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [livePreviewItems, setLivePreviewItems] = useState<LivePreviewResultItem[]>([]);
  const [wantsAddressOrHq, setWantsAddressOrHq] = useState(false);
  const [userGoalSummary, setUserGoalSummary] = useState("");
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ignoreScrollUntilRef = useRef<number>(0);
  const scrollStartYRef = useRef<number>(0);
  const ghostContainerRef = useRef<HTMLDivElement>(null);
  const previewCacheRef = useRef<
    Map<
      string,
      {
        wantsAddressOrHq: boolean;
        userGoalSummary: string;
        items: LivePreviewResultItem[];
      }
    >
  >(new Map());
  const destinationCountry = params.get("destinationCountry") || "";
  const passportCountry = params.get("country") || "";

  // Typewriter effect state for placeholder: strictly driven by live active offers in titlePool
  const [typewriterText, setTypewriterText] = useState("");
  const titlePool = useSmartSearchSuggestions(locale, destinationCountry, passportCountry);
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

  useEffect(() => {
    setPhraseIdx(0);
    setCharIdx(0);
    setIsDeleting(false);
    setTypewriterText("");
  }, [typewriterPhrases]);

  useEffect(() => {
    if (inputValue.length > 0) return;

    if (typewriterPhrases.length <= 1) {
      setTypewriterText(typewriterPhrases[0] || "");
      return;
    }

    const currentPhrase = typewriterPhrases[phraseIdx % typewriterPhrases.length];
    let timer: NodeJS.Timeout;

    if (!isDeleting) {
      if (charIdx < currentPhrase.length) {
        timer = setTimeout(() => {
          setTypewriterText(currentPhrase.slice(0, charIdx + 1));
          setCharIdx((prev) => prev + 1);
        }, 55);
      } else {
        timer = setTimeout(() => {
          setIsDeleting(true);
        }, 2200);
      }
    } else {
      if (charIdx > 0) {
        timer = setTimeout(() => {
          setTypewriterText(currentPhrase.slice(0, charIdx - 1));
          setCharIdx((prev) => prev - 1);
        }, 30);
      } else {
        setIsDeleting(false);
        setPhraseIdx((prev) => (prev + 1) % typewriterPhrases.length);
        timer = setTimeout(() => {}, 400);
      }
    }

    return () => clearTimeout(timer);
  }, [charIdx, isDeleting, phraseIdx, typewriterPhrases, inputValue]);

  useEffect(() => {
    setInputValue(q || "");
    setIsSubmitting(false);
  }, [q, params]);

  // Debounced live mini-scraping preview + deep intent summary (650ms debounce + in-memory cache to minimize Vercel usage)
  useEffect(() => {
    const trimmed = inputValue.trim();
    if (!isFocused || trimmed.length < 4) {
      setLivePreviewItems([]);
      setWantsAddressOrHq(false);
      setUserGoalSummary("");
      setIsLoadingPreview(false);
      return;
    }

    const clippedQuery = trimmed.slice(0, 450);
    const cacheKey = `${locale}|${destinationCountry}|${passportCountry}|${normalizeTypoText(clippedQuery)}`;
    const cached = previewCacheRef.current.get(cacheKey);
    if (cached) {
      setLivePreviewItems(cached.items);
      setWantsAddressOrHq(cached.wantsAddressOrHq);
      setUserGoalSummary(cached.userGoalSummary);
      setIsLoadingPreview(false);
      return;
    }

    const controller = new AbortController();
    setLivePreviewItems([]);
    setUserGoalSummary("");
    setIsLoadingPreview(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/smart-search/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            q: clippedQuery,
            locale,
            destinationCountry,
            passportCountry,
            limit: 4,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          setIsLoadingPreview(false);
          return;
        }
        const json = await res.json().catch(() => null);
        if (!controller.signal.aborted && json && json.ok && Array.isArray(json.items)) {
          const summaryText = typeof json.userGoalSummary === "string" ? json.userGoalSummary : "";
          setLivePreviewItems(json.items);
          setWantsAddressOrHq(Boolean(json.wantsAddressOrHq));
          setUserGoalSummary(summaryText);

          if (previewCacheRef.current.size > 40) {
            const firstKey = previewCacheRef.current.keys().next().value;
            if (firstKey) previewCacheRef.current.delete(firstKey);
          }
          previewCacheRef.current.set(cacheKey, {
            wantsAddressOrHq: Boolean(json.wantsAddressOrHq),
            userGoalSummary: summaryText,
            items: json.items,
          });
        }
      } catch {
        // Ignore aborted or transient errors
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingPreview(false);
        }
      }
    }, 650);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputValue, isFocused, locale, destinationCountry, passportCountry]);

  // Handle clicking/tapping outside to close suggestions dropdown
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

  // Coordinate mobile floating buttons, collapse promo header on mobile focus, and close on page scroll
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isFocused) {
      document.documentElement.dataset.tgMobileSearchOpen = "true";
      document.documentElement.dataset.tgCompactSearchOpen = "true";
    } else {
      delete document.documentElement.dataset.tgMobileSearchOpen;
      delete document.documentElement.dataset.tgCompactSearchOpen;
    }
    window.dispatchEvent(new Event("tg:mobile-search-ui"));
    window.dispatchEvent(new Event("tg:compact-search-ui"));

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
        delete document.documentElement.dataset.tgCompactSearchOpen;
        window.dispatchEvent(new Event("tg:mobile-search-ui"));
        window.dispatchEvent(new Event("tg:compact-search-ui"));
      }
    };
  }, []);

  const handleMobileFocusPosition = () => {
    setIsFocused(true);
    if (typeof window === "undefined" || window.innerWidth >= 768) return;
    ignoreScrollUntilRef.current = Date.now() + 650;
    scrollStartYRef.current = window.scrollY;
  };

  const placeholderByLocale: Record<string, string> = NEUTRAL_PLACEHOLDER_BY_LOCALE;

  const searchingLabelByLocale: Record<string, string> = {
    es: "Buscando...",
    en: "Searching...",
    pt: "Buscando...",
    it: "Ricerca in corso...",
  };

  const placeholderText = isSubmitting || isNavigating
    ? (searchingLabelByLocale[locale] ?? searchingLabelByLocale.es)
    : typewriterText || typewriterPhrases[0] || (placeholderByLocale[locale] ?? placeholderByLocale.es);

  // Compute inline ghost completion text strictly from live active publications in titlePool
  const ghostSuffix = useMemo(() => {
    if (!inputValue || inputValue.length < 2) return "";

    const raw = inputValue;
    const normInput = normalizeTypoText(raw);
    const allSuggestions = Array.from(
      new Set(titlePool.map((s) => s.title).filter(Boolean))
    );
    if (!allSuggestions.length) return "";

    // 1. Direct prefix match
    for (const candidate of allSuggestions) {
      const normCand = normalizeTypoText(candidate);
      if (normCand.startsWith(normInput) && candidate.length > raw.length) {
        return candidate.slice(raw.length);
      }
    }

    // 2. Multilingual conversational prefixes ("quiero ...", "necesito ...", "busco ...", "i want ...")
    const conversationalPrefixes = [
      "quiero estudiar",
      "necesito estudiar",
      "busco estudiar",
      "quiero aprender",
      "necesito aprender",
      "busco aprender",
      "quiero sacar",
      "necesito sacar",
      "busco sacar",
      "quiero tramitar",
      "necesito tramitar",
      "busco tramitar",
      "quiero alquilar",
      "necesito alquilar",
      "busco alquilar",
      "quiero contratar",
      "necesito contratar",
      "busco contratar",
      "quiero",
      "necesito",
      "busco",
      "quisiera",
      "estoy buscando",
      "me gustaria",
      "deseo",
      "i want to",
      "i want",
      "i need",
      "looking for",
      "i am looking for",
      "i would like",
      "search for",
      "quero",
      "preciso",
      "estou procurando",
      "procuro",
      "gostaria",
      "voglio",
      "cerco",
      "sto cercando",
      "ho bisogno",
      "vorrei",
    ];

    for (const pref of conversationalPrefixes) {
      if (normInput.startsWith(pref + " ")) {
        const rest = normInput.slice(pref.length + 1).trimStart();
        if (rest.length >= 2) {
          for (const candidate of allSuggestions) {
            const normCand = normalizeTypoText(candidate);
            if (normCand.startsWith(rest) && candidate.length > rest.length) {
              return candidate.slice(rest.length);
            }
          }
        }
      }
    }

    return "";
  }, [inputValue, locale, titlePool]);

  // Contextual suggestions list: auto-rotates real publication titles client-side & filters locally without hitting Vercel
  const filteredSuggestions = useMemo(() => {
    const raw = inputValue.trim();
    const normInput = normalizeTypoText(raw);
    const uniquePool: SanitizedSuggestionItem[] = [];
    const seen = new Set<string>();
    for (const item of titlePool) {
      const key = normalizeTypoText(item.title || "");
      if (key && !seen.has(key)) {
        seen.add(key);
        uniquePool.push(item);
      }
    }

    if (uniquePool.length > 0) {
      if (!normInput) {
        const count = Math.min(8, uniquePool.length);
        return uniquePool.slice(0, count).map((item) => item.title);
      }

      const keywords = normInput
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !LOCAL_FILLER_WORDS.has(t));

      const scored = uniquePool
        .map((item) => {
          const normTitle = normalizeTypoText(item.title);
          const normMeta = normalizeTypoText(
            `${item.title} ${item.originalTitle || ""} ${item.category || ""} ${item.city || ""} ${item.country || ""}`
          );
          let score = 0;
          if (normTitle.startsWith(normInput)) score += 30;
          else if (normTitle.includes(normInput)) score += 16;
          for (const kw of keywords) {
            if (normTitle.includes(kw)) score += 8;
            else if (normMeta.includes(kw)) score += 4;
          }
          return { title: item.title, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map((x) => x.title);

      if (scored.length > 0) return scored;

      const count = Math.min(8, uniquePool.length);
      return uniquePool.slice(0, count).map((item) => item.title);
    }

    return [];
  }, [inputValue, titlePool]);

  const performSearch = (queryText: string) => {
    const rawQ = queryText.trim();
    setIsSubmitting(true);
    setIsFocused(false);
    applySearchParams((next) => {
      if (rawQ) next.set("q", rawQ);
      else next.delete("q");

      next.delete("page");
      next.delete("prestacionesPage");
    });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    performSearch(inputValue);
  };

  const handleClear = () => {
    setInputValue("");
    if (inputRef.current) inputRef.current.value = "";
    performSearch("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" || (e.key === "ArrowRight" && inputRef.current?.selectionStart === inputValue.length)) {
      if (ghostSuffix) {
        e.preventDefault();
        const completed = inputValue + ghostSuffix;
        setInputValue(completed);
      }
    } else if (e.key === "Escape") {
      setIsFocused(false);
    }
  };

  const handleSelectSuggestion = (suggestion: string) => {
    setInputValue(suggestion);
    performSearch(suggestion);
  };

  return (
    <div
      ref={containerRef}
      data-search-popover-open={isFocused ? "true" : "false"}
      className={`relative w-full ${isFocused ? "z-[250]" : ""}`}
    >
      <form
        onSubmit={onSubmit}
        className="group relative flex items-center gap-2.5 rounded-2xl border border-[#14A7B8]/25 bg-white px-3.5 py-2.5 shadow-[0_8px_30px_rgba(20,167,184,0.08)] transition-all duration-300 transform hover:-translate-y-0.5 hover:shadow-[0_14px_40px_rgba(20,167,184,0.18)] focus-within:shadow-[0_14px_40px_rgba(20,167,184,0.22)]"
      >
        {/* Rotating neon light border - siempre activo y fino como en el navbar */}
        <div className="pointer-events-none absolute -inset-[1px] rounded-2xl overflow-hidden z-0">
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
          className="pointer-events-none absolute inset-[1.5px] rounded-[14px] bg-gradient-to-r from-white via-[#F8FDFF] to-white z-[1]"
          style={{
            boxShadow: "0 0 10px rgba(0,212,255,0.2)",
          }}
        />

        {preservedEntries.map(([key, value]) => {
          if (key === "q") return null;
          if (Array.isArray(value)) {
            return value
              .filter(Boolean)
              .map((v, idx) => <input key={`${key}-${idx}`} type="hidden" name={key} value={v} />);
          }
          if (typeof value === "string" && value) {
            return <input key={key} type="hidden" name={key} value={value} />;
          }
          return null;
        })}

        <div className="relative z-10 flex items-center text-[#14A7B8]">
          {isSubmitting || isNavigating ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Search className="h-5 w-5" />
          )}
        </div>

        {/* Input container with ghost text overlay */}
        <div className="relative z-10 flex-1 flex items-center min-w-0 overflow-hidden">
          {ghostSuffix && isFocused ? (
            <div
              ref={ghostContainerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre text-[16px] md:text-[15px] font-normal leading-normal tracking-normal select-none"
            >
              <span className="invisible whitespace-pre">{inputValue}</span>
              <span className="text-slate-400 whitespace-pre">{ghostSuffix}</span>
              <span className="ml-2 inline-flex items-center rounded border border-slate-200 bg-slate-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 shadow-xs whitespace-nowrap">
                Tab ⇥
              </span>
            </div>
          ) : null}

          <input
            ref={inputRef}
              aria-label={t("buscar")}
            name="q"
            value={inputValue}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setInputValue(e.target.value)}
            onFocus={handleMobileFocusPosition}
            onKeyDown={handleKeyDown}
            onScroll={() => {
              if (ghostContainerRef.current && inputRef.current) {
                ghostContainerRef.current.scrollLeft = inputRef.current.scrollLeft;
              }
            }}
            placeholder={placeholderText}
            className="relative z-10 w-full bg-transparent text-[16px] md:text-[15px] font-normal leading-normal tracking-normal text-slate-800 outline-none placeholder:text-slate-400 p-0 m-0 border-0"
          />
        </div>

        {inputValue ? (
          <button
            type="button"
            onClick={handleClear}
            className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition"
            title="Limpiar búsqueda"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}

        <button
          type="submit"
          className="relative z-10 hidden sm:inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#14A7B8] to-[#128B99] px-4 py-1.5 text-xs font-semibold text-white shadow-md hover:from-[#128B99] hover:to-[#0F7582] transition-all transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles aria-hidden="true" className="mr-1.5 size-3.5" />
          {t("buscar")}
        </button>
      </form>

      {/* Contextual Suggestions & Live Scraping Verification Popover */}
      {isFocused && (filteredSuggestions.length > 0 || (inputValue.trim().length >= 4 && (isLoadingPreview || livePreviewItems.length > 0 || userGoalSummary))) && (
        <div
          data-search-popover="true"
          className="absolute left-0 right-0 top-full z-[260] mt-2 max-h-[44svh] md:max-h-[min(72vh,460px)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-2xl backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-2 duration-200"
          style={{ overscrollBehavior: "contain" }}
        >
          {filteredSuggestions.length > 0 ? (
            <>
              <div className="sticky top-0 z-20 -mt-1 mb-2.5 flex items-center justify-between bg-white/95 pb-1 pt-1 backdrop-blur-md px-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#14A7B8]" />
                  {t("sugerencias_necesidades") || "Sugerencias basadas en tus necesidades"}
                </span>
                <span className="text-[10px] text-slate-400 font-normal">Travelgrin AI</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {filteredSuggestions.map((item, idx) => (
                  <button
                    key={`sug-${idx}-${item}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectSuggestion(item)}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#14A7B8] hover:bg-[#EAF9FB] hover:text-[#128B99] shadow-xs text-left"
                  >
                    <span className="line-clamp-1">{item}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 opacity-60 transition group-hover:opacity-100 group-hover:text-[#14A7B8]" />
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {inputValue.trim().length >= 4 && (isLoadingPreview || livePreviewItems.length > 0 || userGoalSummary) ? (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <span className="flex items-center gap-1.5">
                  {isLoadingPreview ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#14A7B8]" />
                  ) : (
                    <Globe className="h-3.5 w-3.5 text-[#14A7B8]" />
                  )}
                  Verificación rápida en publicaciones y web oficial
                </span>
                {isLoadingPreview ? (
                  <span className="text-[10px] font-normal normal-case text-slate-400">Analizando...</span>
                ) : null}
              </div>

              {userGoalSummary ? (
                <div className="mb-2 rounded-lg border border-[#14A7B8]/25 bg-[#F3FCFD] px-2.5 py-1.5 text-[11px] text-[#0E7A89]">
                  <span className="font-semibold">Lo que entendí que buscás: </span>
                  <span>{userGoalSummary}</span>
                </div>
              ) : null}

              {livePreviewItems.length > 0 ? (
                <div className="space-y-1.5">
                  {livePreviewItems.map((pub) => {
                    const href = publicationPath(
                      pub.id,
                      pub.title,
                      pub.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion"
                    );
                    const locationLabel = [pub.city, pub.country].filter(Boolean).join(", ");
                    return (
                      <Link
                        key={`prev-${pub.id}`}
                        href={href}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setIsFocused(false)}
                        className="flex flex-col gap-1 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 transition hover:border-[#14A7B8]/50 hover:bg-[#F3FCFD]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 line-clamp-1">
                            {pub.title}
                          </span>
                          {locationLabel ? (
                            <span className="shrink-0 text-[10px] font-medium text-slate-500">
                              {locationLabel}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {pub.officialWebStatus === "verified" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200/70">
                              <CheckCircle2 className="h-3 w-3" />
                              {pub.officialWebEvidence || "Confirmado en web oficial"}
                            </span>
                          ) : pub.officialWebStatus === "not_confirmed" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200/70">
                              <Globe className="h-3 w-3" />
                              {pub.officialWebEvidence || "Web oficial sin mención directa"}
                            </span>
                          ) : null}

                          {wantsAddressOrHq ? (
                            pub.addressStatus === "verified_in_pub" || pub.addressStatus === "verified_in_web" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF9FB] px-2 py-0.5 text-[10px] font-medium text-[#0E7A89] border border-[#14A7B8]/30">
                                <MapPin className="h-3 w-3" />
                                {pub.addressSummary[0]
                                  ? `Sede/Dir: ${pub.addressSummary[0]}`
                                  : "Sede/dirección disponible"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                <MapPin className="h-3 w-3" />
                                Sin dirección o sede especificada
                              </span>
                            )
                          ) : null}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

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
