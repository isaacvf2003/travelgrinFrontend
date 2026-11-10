"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { ArrowUpRight, Loader2, Search, Sparkles, X } from "lucide-react";
import { useSearchNavigation } from "./SearchNavigationContext";

type SearchEntry = [string, string | string[] | undefined];

const SMART_SUGGESTIONS_BY_LOCALE: Record<string, {
  general: string[];
  telephony: string[];
  health: string[];
  education: string[];
  migration: string[];
  housing: string[];
  automotive: string[];
}> = {
  es: {
    general: [
      "Estudiar medicina en Mendoza",
      "Medicina en Mendoza",
      "Medicina en Córdoba",
      "Cobertura móvil y datos en Argentina",
      "eSIM y datos móviles para Argentina",
      "Obra social y centros médicos",
      "Trámite de visa y residencia",
      "Visa y residencia en Argentina",
      "Universidad Siglo 21 en Córdoba",
      "Universidad Nacional de Cuyo en Mendoza",
      "Alquiler de vehículos y autos",
      "Alojamiento y estadía estudiantil",
      "Dar clases y voluntariado docente",
      "Prácticas profesionales y pasantías",
      "Negocios y red de emprendedores",
    ],
    telephony: [
      "eSIM y datos móviles para Argentina",
      "Cobertura móvil y chip para celular",
      "Planes de telefonía e internet móvil",
      "Chip prepago y conectividad para viajar",
    ],
    health: [
      "Medicina en Mendoza",
      "Medicina en Córdoba",
      "Obra social y centros médicos en Mendoza",
      "Hospital Italiano y atención de alta complejidad",
      "Cobertura médica para extranjeros en Argentina",
      "Asistencia médica y seguro de viaje",
    ],
    education: [
      "Estudiar medicina en Mendoza",
      "Estudiar medicina en Córdoba",
      "Universidad Siglo 21 en Córdoba",
      "Universidad Nacional de Cuyo en Mendoza",
      "Estudiar medicina y cobertura móvil en Argentina",
      "Carreras de grado y posgrado universitario",
    ],
    migration: [
      "Trámite de visa y radicación en Argentina",
      "Visa y residencia en Argentina",
      "Abogados migratorios en Córdoba y Buenos Aires",
      "Gestión de residencia legal y ciudadanía",
      "Asesoría migratoria para extranjeros",
    ],
    housing: [
      "Alojamiento y residencia estudiantil",
      "Hoteles y estadía temporal en Mendoza",
      "Alquiler de departamentos amoblados",
    ],
    automotive: [
      "Alquiler de vehículos y autos",
      "Rent a car en Argentina",
      "Seguro automotor y traslados",
    ],
  },
  en: {
    general: [
      "Study medicine in Mendoza",
      "Medicine in Mendoza",
      "Mobile data and eSIM in Argentina",
      "eSIM and mobile data for Argentina",
      "Health insurance and medical centers",
      "Work visa and residence permit",
      "Visa and residency in Argentina",
      "Siglo 21 University in Cordoba",
      "Car rental and vehicles",
      "Student housing and accommodation",
      "Teach and volunteering in schools",
      "Professional internships in Buenos Aires",
    ],
    telephony: [
      "eSIM and mobile data for Argentina",
      "Mobile data coverage and SIM card",
      "Mobile connectivity and roaming plans",
    ],
    health: [
      "Health insurance and hospitals in Mendoza",
      "Hospital Italiano medical assistance",
      "Medical coverage for travelers in Argentina",
    ],
    education: [
      "Study medicine in Mendoza",
      "Siglo 21 University in Cordoba",
      "National University of Cuyo in Mendoza",
      "Undergraduate and master degree programs",
    ],
    migration: [
      "Visa processing and Argentine residency",
      "Immigration lawyers in Cordoba and Buenos Aires",
      "Legal residence and citizenship guidance",
    ],
    housing: [
      "Student accommodation and apartments",
      "Hotels and temporary stays in Mendoza",
    ],
    automotive: [
      "Car rental in Argentina",
      "Vehicle rentals in Buenos Aires",
    ],
  },
  pt: {
    general: [
      "Estudar medicina em Mendoza",
      "Medicina em Mendoza",
      "Cobertura móvel e eSIM na Argentina",
      "eSIM e dados móveis para Argentina",
      "Seguro de saúde e hospitais",
      "Visto de residência e cidadania",
      "Universidade Siglo 21 em Córdoba",
      "Aluguel de carros na Argentina",
      "Alojamento e moradia estudantil",
      "Dar aulas e voluntariado docente",
      "Estágios profissionais em Buenos Aires",
    ],
    telephony: [
      "eSIM e dados móveis para Argentina",
      "Cobertura celular e chip de internet",
      "Planos de dados móveis para viagem",
    ],
    health: [
      "Seguro saúde e centros médicos em Mendoza",
      "Hospital Italiano atendimento médico",
      "Assistência médica para estrangeiros",
    ],
    education: [
      "Estudar medicina em Mendoza",
      "Universidade Siglo 21 em Córdoba",
      "Universidade Nacional de Cuyo em Mendoza",
      "Cursos universitários e pós-graduação",
    ],
    migration: [
      "Visto e residência legal na Argentina",
      "Advogados de imigração em Córdoba",
      "Trâmites de cidadania e residência",
    ],
    housing: [
      "Alojamento e residência estudantil",
      "Hotéis e hospedagem em Mendoza",
    ],
    automotive: [
      "Aluguel de veículos e carros",
      "Rent a car na Argentina",
    ],
  },
  it: {
    general: [
      "Studiare medicina a Mendoza",
      "Medicina a Mendoza",
      "Dati mobili e scheda eSIM in Argentina",
      "eSIM e dati mobili per Argentina",
      "Assicurazione sanitaria e ospedali",
      "Visto di soggiorno e residenza",
      "Università Siglo 21 a Cordoba",
      "Noleggio auto in Argentina",
      "Alloggi e residenze universitarie",
      "Insegnare e volontariato scolastico",
      "Tirocini professionali a Buenos Aires",
    ],
    telephony: [
      "eSIM e dati mobili per Argentina",
      "Copertura mobile e scheda dati per cellulare",
    ],
    health: [
      "Copertura sanitaria e ospedali a Mendoza",
      "Assistenza medica per stranieri in Argentina",
    ],
    education: [
      "Studiare medicina a Mendoza",
      "Università Siglo 21 a Cordoba",
      "Università Nazionale di Cuyo a Mendoza",
    ],
    migration: [
      "Pratiche di visto e soggiorno in Argentina",
      "Avvocati per immigrazione in Argentina",
    ],
    housing: [
      "Alloggio per studenti e appartamenti",
      "Hotel e soggiorno a Mendoza",
    ],
    automotive: [
      "Noleggio auto in Argentina",
    ],
  },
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
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ghostContainerRef = useRef<HTMLDivElement>(null);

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
  // Dynamic slice ensures manual typing cleanly eats letters with zero duplication or overlap
  const ghostSuffix = useMemo(() => {
    if (!inputValue || inputValue.length < 2) return "";

    const raw = inputValue;
    const normInput = normalizeTypoText(raw);
    const suggestionsForLocale = SMART_SUGGESTIONS_BY_LOCALE[locale] ?? SMART_SUGGESTIONS_BY_LOCALE.es;
    const allSuggestions = [
      ...suggestionsForLocale.general,
      ...suggestionsForLocale.telephony,
      ...suggestionsForLocale.health,
      ...suggestionsForLocale.education,
      ...suggestionsForLocale.migration,
      ...suggestionsForLocale.housing,
      ...suggestionsForLocale.automotive,
    ];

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
  }, [inputValue, locale]);

  // Contextual suggestions list for dropdown (clean Google AI Studio pills, no emojis, no artificial templates)
  const filteredSuggestions = useMemo(() => {
    const suggestionsForLocale = SMART_SUGGESTIONS_BY_LOCALE[locale] ?? SMART_SUGGESTIONS_BY_LOCALE.es;
    const raw = inputValue.trim();

    if (!raw) {
      return suggestionsForLocale.general.slice(0, 8);
    }

    const normInput = normalizeTypoText(raw);

    // Detect primary topic from user typing
    const isHealth = /(salud|obra\s*social|prepaga|medica|hospital|clinica|sanatorio|osep|doctor)/.test(normInput);
    const isTelephony = /(movil|celular|telefonia|esim|chip|sim|datos|internet|conectividad)/.test(normInput) ||
      (/(cobertura|plan)/.test(normInput) && /(movil|celular|datos|chip|esim|sim)/.test(normInput));
    const isEducation = /(estudiar|estudio|universidad|carrera|facultad|medicina|abogacia|grado)/.test(normInput);
    const isMigration = /(visa|residencia|radicacion|ciudadania|migratorio|pasaporte|abogado)/.test(normInput);
    const isHousing = /(alojamiento|hospedaje|hotel|habitacion|estadia|departamento|residencia\s*estudiantil)/.test(normInput);
    const isAutomotive = /(auto|autos|automotor|rent\s*a\s*car|vehiculo|coche)/.test(normInput);

    let prioritizedPool: string[] = [];
    if (isHealth) prioritizedPool.push(...suggestionsForLocale.health);
    if (isTelephony) prioritizedPool.push(...suggestionsForLocale.telephony);
    if (isEducation) prioritizedPool.push(...suggestionsForLocale.education);
    if (isMigration) prioritizedPool.push(...suggestionsForLocale.migration);
    if (isHousing) prioritizedPool.push(...suggestionsForLocale.housing);
    if (isAutomotive) prioritizedPool.push(...suggestionsForLocale.automotive);

    if (prioritizedPool.length === 0) {
      prioritizedPool = suggestionsForLocale.general;
    }

    // Filter by matching input tokens or prefix
    const tokens = normInput.split(/\s+/).filter((t) => t.length >= 2);
    const matched = prioritizedPool.filter((item) => {
      const normItem = normalizeTypoText(item);
      return tokens.some((token) => normItem.includes(token));
    });

    const result = matched.length > 0 ? matched : prioritizedPool;
    return Array.from(new Set(result)).slice(0, 8);
  }, [inputValue, locale]);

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
        <div className="relative flex-1 flex items-center min-w-0 overflow-hidden">
          {ghostSuffix && isFocused ? (
            <div
              ref={ghostContainerRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre text-[14px] md:text-[15px] font-normal leading-normal tracking-normal select-none"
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
            name="q"
            value={inputValue}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setInputValue(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onKeyDown={handleKeyDown}
            onScroll={() => {
              if (ghostContainerRef.current && inputRef.current) {
                ghostContainerRef.current.scrollLeft = inputRef.current.scrollLeft;
              }
            }}
            placeholder={placeholderText}
            className="relative z-10 w-full bg-transparent text-[14px] md:text-[15px] font-normal leading-normal tracking-normal text-slate-800 outline-none placeholder:text-slate-400 p-0 m-0 border-0"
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
