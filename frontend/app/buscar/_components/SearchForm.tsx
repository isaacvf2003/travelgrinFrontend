"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { ArrowUpRight, Loader2, Search, Sparkles, X } from "lucide-react";
import { useSearchNavigation } from "./SearchNavigationContext";

type SearchEntry = [string, string | string[] | undefined];

const BASE_SMART_SUGGESTIONS = [
  "Estudiar medicina en Mendoza",
  "Universidad con alojamiento en Buenos Aires",
  "Estudiar en Córdoba y contratar cobertura móvil",
  "Abogados migratorios en Córdoba para residencia",
  "Trámite de visa de trabajo y radicación",
  "eSIM datos móviles para viajar a Argentina",
  "Hoteles y estadía temporal con cobertura médica",
  "Alquiler de vehículos y seguro automotor",
  "Oficinas flexibles y espacios de coworking",
  "Prácticas profesionales con alojamiento incluido",
  "Cursos de idiomas y formación profesional",
  "Universidad Nacional de Cuyo en Mendoza",
  "Alojamiento temporal y chip de datos móviles",
  "Alquiler de autos en Santiago de Chile",
  "Seguro de viaje y asistencia de salud",
  "Estudiar abogacía en Universidad Siglo 21 Córdoba",
];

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
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInputValue(q || "");
    setIsSubmitting(false);
  }, [q, params]);

  // Handle clicking outside to close suggestions dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const placeholderByLocale: Record<string, string> = {
    es: "Búsqueda inteligente con IA (ej: estudiar medicina en Mendoza y cobertura móvil)",
    en: "Smart AI search (e.g. study medicine in Mendoza and mobile data)",
    pt: "Busca inteligente com IA (ex: estudar medicina em Mendoza e cobertura móvel)",
    it: "Ricerca intelligente con IA (es: studiare medicina a Mendoza e dati mobili)",
  };

  const searchingLabelByLocale: Record<string, string> = {
    es: "Buscando...",
    en: "Searching...",
    pt: "Buscando...",
    it: "Ricerca in corso...",
  };

  const placeholderText = isSubmitting || isNavigating
    ? (searchingLabelByLocale[locale] ?? searchingLabelByLocale.es)
    : (placeholderByLocale[locale] ?? placeholderByLocale.es);

  // Compute inline ghost completion text (Google AI Studio style)
  const ghostSuffix = useMemo(() => {
    const raw = inputValue.trim();
    if (!raw || raw.length < 2) return "";

    const lower = inputValue.toLowerCase();

    // 1. Check direct prefix match in base suggestions
    const directMatch = BASE_SMART_SUGGESTIONS.find((s) =>
      s.toLowerCase().startsWith(lower) && s.length > inputValue.length
    );
    if (directMatch) {
      return directMatch.slice(inputValue.length);
    }

    // 2. Dynamic compound tail suggestions based on user connectors
    if (/\b(estudiar|universidad|carrera)\b/i.test(lower)) {
      if (!lower.includes("cobertura") && !lower.includes("movil") && !lower.includes("datos")) {
        if (lower.endsWith(" y") || lower.endsWith(". y")) return " contratar cobertura móvil para celular";
        if (lower.endsWith(" con")) return " alojamiento y cobertura móvil";
      }
      if (!lower.includes("mendoza") && !lower.includes("cordoba") && !lower.includes("buenos aires")) {
        if (lower.endsWith(" en")) return " Mendoza o Buenos Aires";
      }
    }

    if (/\b(hotel|hospedaje|alojamiento)\b/i.test(lower)) {
      if (lower.endsWith(" y") || lower.endsWith(". y")) return " chip de datos móviles";
      if (lower.endsWith(" con")) return " asistencia médica y traslado";
    }

    if (/\b(auto|automotor)\b/i.test(lower)) {
      if (lower.endsWith(" y")) return " seguro automotor de viaje";
    }

    return "";
  }, [inputValue]);

  // Contextual suggestions list for dropdown
  const filteredSuggestions = useMemo(() => {
    const raw = inputValue.trim();
    if (!raw) {
      return BASE_SMART_SUGGESTIONS.slice(0, 8);
    }

    const lower = raw.toLowerCase();
    const matches = BASE_SMART_SUGGESTIONS.filter((s) =>
      s.toLowerCase().includes(lower)
    );

    // Provide compound suggestions based on typed input
    const compounds: string[] = [];
    if (!lower.includes("cobertura") && !lower.includes("movil") && !lower.includes("datos")) {
      compounds.push(`${raw} y cobertura móvil`);
    }
    if (!lower.includes("alojamiento") && !lower.includes("estadia") && !lower.includes("hotel")) {
      compounds.push(`${raw} con alojamiento incluido`);
    }
    if (!lower.includes("visa") && !lower.includes("residencia")) {
      compounds.push(`${raw} y trámite de visa`);
    }
    if (!lower.includes("mendoza") && !lower.includes("cordoba") && !lower.includes("buenos aires")) {
      compounds.push(`${raw} en Mendoza`);
    }

    return Array.from(new Set([...matches, ...compounds])).slice(0, 8);
  }, [inputValue]);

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
    <div ref={containerRef} className="relative w-full">
      <form
        onSubmit={onSubmit}
        className="group relative flex items-center gap-2.5 rounded-2xl border border-[#14A7B8]/25 bg-gradient-to-r from-white via-[#F8FDFF] to-white px-3.5 py-2.5 shadow-[0_8px_30px_rgba(20,167,184,0.08)] transition-all duration-300 focus-within:border-[#14A7B8] focus-within:shadow-[0_12px_35px_rgba(20,167,184,0.16)]"
      >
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

        <div className="flex items-center text-[#14A7B8]">
          {isSubmitting || isNavigating ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Search className="h-5 w-5" />
          )}
        </div>

        {/* Input container with ghost text overlay */}
        <div className="relative flex-1 flex items-center overflow-hidden">
          {ghostSuffix && isFocused ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-nowrap text-[14px] md:text-[15px]"
            >
              <span className="opacity-0">{inputValue}</span>
              <span className="text-slate-400 select-none">{ghostSuffix}</span>
              <span className="ml-2 inline-flex items-center rounded border border-slate-200 bg-slate-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 shadow-xs">
                Tab ⇥
              </span>
            </div>
          ) : null}

          <input
            ref={inputRef}
            name="q"
            value={inputValue}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setInputValue(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onKeyDown={handleKeyDown}
            placeholder={placeholderText}
            className="relative z-10 w-full bg-transparent text-[14px] md:text-[15px] font-normal text-slate-800 outline-none placeholder:text-slate-400"
          />
        </div>

        {inputValue ? (
          <button
            type="button"
            onClick={handleClear}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition"
            title="Limpiar búsqueda"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}

        <button
          type="submit"
          className="hidden sm:inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#14A7B8] to-[#128B99] px-4 py-1.5 text-xs font-semibold text-white shadow-md hover:from-[#128B99] hover:to-[#0F7582] transition-all transform hover:scale-[1.02] active:scale-[0.98]"
        >
          {t("buscar")}
        </button>
      </form>

      {/* Contextual Suggestions Popover (Only on Click / Focus - Clean Google AI Studio style without emojis) */}
      {isFocused && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-2xl backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="mb-2.5 flex items-center justify-between px-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#14A7B8]" />
              Sugerencias de búsqueda
            </span>
            <span className="text-[10px] text-slate-400 font-normal">Travelgrin AI</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {filteredSuggestions.map((item, idx) => (
              <button
                key={`sug-${idx}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(item);
                }}
                className="group inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#14A7B8] hover:bg-[#EAF9FB] hover:text-[#128B99] shadow-xs"
              >
                <span>{item}</span>
                <ArrowUpRight className="h-3 w-3 text-slate-400 opacity-60 transition group-hover:opacity-100 group-hover:text-[#14A7B8]" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
