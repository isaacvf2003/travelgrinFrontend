"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Compass } from "lucide-react";
import type { FilterGroup, Publication } from "@/app/lib/types";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText } from "@/app/lib/i18nContent";
import { useSearchNavigation } from "./SearchNavigationContext";

function normKey(value: string) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[,\-/_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitCsv(v: string | null) {
  if (!v) return [];
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

function joinCsv(values: string[]) {
  return [...new Set(values)].filter(Boolean).join(",");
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

export default function ServicesPromoPanel({ filterGroups, publications }: { filterGroups: FilterGroup[]; publications: Publication[] }) {
  const { locale, t } = useTranslation();
  const { params, applySearchParams } = useSearchNavigation();
  const [compactSearchOpen, setCompactSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [manualExpanded, setManualExpanded] = useState(false);

  // Carousel state
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [pageCount, setPageCount] = useState(1);
  const [activePage, setActivePage] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const interactTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{
    active: boolean;
    source: "touch" | "pointer" | null;
    startX: number;
    startY: number;
    lastX: number;
    lockedAxis: "x" | "y" | null;
  }>({ active: false, source: null, startX: 0, startY: 0, lastX: 0, lockedAxis: null });
  const suppressClickUntilRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setIsMobile(mq.matches);
      if (mq.matches) setIsHovered(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const sync = () => {
      setCompactSearchOpen(document.documentElement.dataset.tgCompactSearchOpen === "true");
    };
    sync();
    window.addEventListener("tg:compact-search-ui", sync);
    return () => window.removeEventListener("tg:compact-search-ui", sync);
  }, []);

  const scrollLockUntilRef = useRef<number>(0);

  useEffect(() => {
    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (Date.now() < scrollLockUntilRef.current) return;
        const y = window.scrollY;
        const scrollableHeadroom =
          document.documentElement.scrollHeight - window.innerHeight;
        setIsScrolled((prev) => {
          // Wide hysteresis + sufficient headroom check prevents collapse/expand ping-pong loops
          if (!prev && y > 180 && scrollableHeadroom >= 280) {
            scrollLockUntilRef.current = Date.now() + 450;
            window.dispatchEvent(new CustomEvent("tg:sticky-layout-shift", { detail: { forceVisible: false } }));
            return true;
          }
          if (prev && y <= 36) {
            scrollLockUntilRef.current = Date.now() + 450;
            setManualExpanded(false);
            window.dispatchEvent(new CustomEvent("tg:sticky-layout-shift", { detail: { forceVisible: true } }));
            return false;
          }
          return prev;
        });
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (interactTimerRef.current) clearTimeout(interactTimerRef.current);
    };
  }, []);

  const visibleOptions = useMemo(() => {
    const orderedGroups = [...filterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    // Only collect genuine prestación names (never general categorySelections/subcategorySelections)
    const availablePrestaciones = new Map<
      string,
      { label: string; value: string; labelI18n?: Record<string, string> | null }
    >();
    publications.forEach((item) => {
      const rec = item as unknown as Record<string, unknown>;
      if (String(rec?.primaryGroupKey ?? "") !== "prestacion") return;
      const fields = ((rec?.fields ?? {}) as Record<string, unknown>);
      const candidates: Array<{ text: string; i18n?: Record<string, string> | null }> = [];
      if (Array.isArray(fields.prestaciones) && fields.prestaciones.length > 0) {
        fields.prestaciones.forEach((v) => {
          const text = String(v ?? "").trim();
          if (text) candidates.push({ text, i18n: (rec?.categoryI18n as Record<string, string> | null) ?? null });
        });
      } else {
        const cat = String(rec?.category ?? "").trim();
        const sub = String(rec?.subcategory ?? "").trim();
        if (cat) candidates.push({ text: cat, i18n: (rec?.categoryI18n as Record<string, string> | null) ?? null });
        if (sub) candidates.push({ text: sub, i18n: (rec?.subcategoryI18n as Record<string, string> | null) ?? null });
      }
      candidates.forEach(({ text, i18n }) => {
        const k = normKey(text);
        if (!k || availablePrestaciones.has(k)) return;
        availablePrestaciones.set(k, { label: text, value: text, labelI18n: i18n ?? null });
      });
    });

    if (availablePrestaciones.size === 0) return [];

    const secondaryServicesGroup =
      orderedGroups.find((group) => {
        const taxonomy = normKey(String(group.taxonomyType ?? ""));
        const key = normKey(group.key);
        return ["prestacion", "prestaciones", "service", "services"].includes(taxonomy)
          || ["prestacion", "prestaciones", "service", "services"].includes(key);
      }) ||
      orderedGroups.find((group) => {
        const key = normKey(group.key);
        return key.includes("recurso") || key.includes("complementario") || key.includes("incluy");
      }) ||
      orderedGroups.find((group) =>
        (group.options ?? []).some(
          (option) => availablePrestaciones.has(normKey(option.value)) || availablePrestaciones.has(normKey(option.label))
        )
      );

    const matchedGroupOptions = (secondaryServicesGroup?.options ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((option) => availablePrestaciones.has(normKey(option.value)) || availablePrestaciones.has(normKey(option.label)));

    const seenOptionKeys = new Set<string>();
    const result: Array<{ id: string; label: string; value: string; labelI18n?: Record<string, string> | null }> = [];
    matchedGroupOptions.forEach((option) => {
      const k = normKey(option.value || option.label);
      if (!k || seenOptionKeys.has(k)) return;
      seenOptionKeys.add(k);
      result.push({
        id: option.id,
        label: option.label,
        value: option.value,
        labelI18n: option.labelI18n ?? null,
      });
    });
    availablePrestaciones.forEach((entry, k) => {
      if (seenOptionKeys.has(k)) return;
      seenOptionKeys.add(k);
      result.push({
        id: `prestacion-${k}`,
        label: entry.label,
        value: entry.value,
        labelI18n: entry.labelI18n ?? null,
      });
    });

    return result;
  }, [filterGroups, publications]);

  const queryKey = "prestacion";
  const selectedValues = splitCsv(params.get(queryKey));
  const isCollapsed = isScrolled && !manualExpanded;

  const markInteracted = useCallback((pauseMs = 5500) => {
    setIsInteracting(true);
    if (interactTimerRef.current) clearTimeout(interactTimerRef.current);
    interactTimerRef.current = setTimeout(() => {
      setIsInteracting(false);
    }, pauseMs);
  }, []);

  const updateCarouselMetrics = useCallback(() => {
    if (isMobile) {
      const count = visibleOptions.length;
      setHasOverflow(count > 1);
      setPageCount(Math.max(1, count));
      setActivePage((prev) => {
        const clamped = count <= 1 ? 0 : Math.max(0, Math.min(count - 1, prev));
        setCanScrollLeft(clamped > 0);
        setCanScrollRight(clamped < count - 1);
        return clamped;
      });
      return;
    }

    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;

    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const overflow = maxScroll > 6;
    setHasOverflow(overflow);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < maxScroll - 4);
    if (!overflow) {
      setPageCount(1);
      setActivePage(0);
      return;
    }
    const step = Math.max(140, Math.round(el.clientWidth * 0.78));
    const totalPages = Math.max(2, Math.ceil(maxScroll / step) + 1);
    setPageCount(totalPages);
    const ratio = maxScroll > 0 ? el.scrollLeft / maxScroll : 0;
    setActivePage(Math.min(totalPages - 1, Math.round(ratio * (totalPages - 1))));
  }, [isMobile, visibleOptions.length]);

  useEffect(() => {
    if (isCollapsed || visibleOptions.length === 0) return;
    const el = trackRef.current;
    if (!el) return;
    updateCarouselMetrics();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateCarouselMetrics) : null;
    ro?.observe(el);
    window.addEventListener("resize", updateCarouselMetrics);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateCarouselMetrics);
    };
  }, [isCollapsed, isMobile, visibleOptions, updateCarouselMetrics]);

  // Auto-advance gently while idle (pauses on hover, touch, drag, or manual navigation)
  useEffect(() => {
    const canAutoAdvance = isMobile ? visibleOptions.length > 1 : hasOverflow && visibleOptions.length > 1;
    if (isCollapsed || !canAutoAdvance || isHovered || isInteracting || isDragging) return;
    const timer = window.setInterval(() => {
      if (isMobile) {
        const count = visibleOptions.length;
        if (count <= 1) return;
        setActivePage((prev) => (prev + 1) % count);
        return;
      }

      const el = trackRef.current;
      if (!el || el.clientWidth <= 0) return;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= 6) return;
      if (el.scrollLeft >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        const step = Math.max(160, Math.round(el.clientWidth * 0.72));
        el.scrollTo({ left: Math.min(maxScroll, el.scrollLeft + step), behavior: "smooth" });
      }
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isCollapsed, isMobile, hasOverflow, isHovered, isInteracting, isDragging, visibleOptions.length]);

  const scrollCarouselBy = (direction: -1 | 1) => {
    markInteracted();

    if (isMobile) {
      const count = visibleOptions.length;
      if (count <= 1) return;
      setActivePage((prev) => (prev + direction + count) % count);
      return;
    }

    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const step = Math.max(160, Math.round(el.clientWidth * 0.72));
    if (direction === 1 && el.scrollLeft >= maxScroll - 8) {
      el.scrollTo({ left: 0, behavior: "smooth" });
    } else if (direction === -1 && el.scrollLeft <= 8) {
      el.scrollTo({ left: maxScroll, behavior: "smooth" });
    } else {
      el.scrollTo({ left: Math.max(0, Math.min(maxScroll, el.scrollLeft + direction * step)), behavior: "smooth" });
    }
  };

  const scrollToPage = (pageIdx: number) => {
    markInteracted();

    if (isMobile) {
      const clamped = Math.max(0, Math.min(visibleOptions.length - 1, pageIdx));
      setActivePage(clamped);
      return;
    }

    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const target = pageCount <= 1 ? 0 : Math.round((pageIdx / (pageCount - 1)) * maxScroll);
    el.scrollTo({ left: target, behavior: "smooth" });
  };

  const startMobileSwipe = (source: "touch" | "pointer", clientX: number, clientY: number) => {
    if (!isMobile || visibleOptions.length <= 1) return;
    markInteracted(6000);
    dragStateRef.current = {
      active: true,
      source,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lockedAxis: null,
    };
    setDragOffset(0);
  };

  const moveMobileSwipe = (source: "touch" | "pointer", clientX: number, clientY: number) => {
    const state = dragStateRef.current;
    if (!state.active || state.source !== source) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;
    if (!state.lockedAxis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      state.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    }
    if (state.lockedAxis === "y") return;
    state.lastX = clientX;
    setIsDragging(true);
    setDragOffset(dx);
  };

  const endMobileSwipe = (source: "touch" | "pointer") => {
    const state = dragStateRef.current;
    if (!state.active || state.source !== source) return;
    const dx = state.lastX - state.startX;
    const wasHorizontal = state.lockedAxis === "x";
    dragStateRef.current = { active: false, source: null, startX: 0, startY: 0, lastX: 0, lockedAxis: null };
    setIsDragging(false);
    setDragOffset(0);

    if (wasHorizontal && Math.abs(dx) > 10) {
      suppressClickUntilRef.current = Date.now() + 350;
    }
    if (wasHorizontal && Math.abs(dx) >= 32) {
      scrollCarouselBy(dx < 0 ? 1 : -1);
    }
  };

  if (!visibleOptions.length) return null;

  if (isCollapsed) {
    return (
      <div className={`w-full ${compactSearchOpen ? "max-md:hidden" : ""}`}>
        <button
          type="button"
          onClick={() => {
            scrollLockUntilRef.current = Date.now() + 500;
            window.dispatchEvent(new CustomEvent("tg:sticky-layout-shift", { detail: { forceVisible: true } }));
            setManualExpanded(true);
          }}
          aria-expanded={false}
          className="relative flex w-full items-center justify-center rounded-2xl border border-[#2C7BE5]/25 bg-gradient-to-r from-[#F3F8FF] via-white to-[#EAF7FA] px-10 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#1A4B8C] shadow-[0_8px_24px_rgba(11,143,163,0.10)] transition hover:border-[#2C7BE5]/45 hover:bg-[#EAF4FF]"
        >
          <span className="inline-flex items-center justify-center gap-2">
            <Compass className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>{t("prestaciones_section_kicker")}</span>
            {selectedValues.length > 0 ? (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#2C7BE5] px-1.5 text-[11px] font-bold tracking-normal text-white">
                {selectedValues.length}
              </span>
            ) : null}
          </span>
          <ChevronDown className="absolute right-4 h-4 w-4 shrink-0 text-[#2563EB]" />
        </button>
      </div>
    );
  }

  const showMobileControls = visibleOptions.length > 1;
  const showDesktopControls = hasOverflow;
  const showArrows = showMobileControls || showDesktopControls;
  const arrowVisibilityClass =
    showMobileControls && showDesktopControls
      ? "inline-flex"
      : showMobileControls
        ? "inline-flex md:hidden"
        : "hidden md:inline-flex";
  const dotCount = isMobile ? visibleOptions.length : pageCount;
  const showDots = isMobile ? visibleOptions.length > 1 : hasOverflow && pageCount > 1;
  const safeMobileIdx = visibleOptions.length > 0 ? Math.max(0, Math.min(visibleOptions.length - 1, activePage)) : 0;

  return (
    <div
      onMouseEnter={() => {
        if (typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
          setIsHovered(true);
        }
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={`group/carousel w-full max-w-full overflow-hidden rounded-2xl border border-[#2C7BE5]/20 bg-gradient-to-r from-[#F3F8FF] via-white to-[#EAF7FA] px-3.5 py-3 shadow-[0_14px_36px_rgba(11,143,163,0.09)] md:px-5 md:py-4 ${
        compactSearchOpen ? "max-md:hidden" : ""
      }`}
    >
      <div className="relative flex flex-col items-center gap-1.5 text-center md:gap-2">
        {isScrolled ? (
          <button
            type="button"
            onClick={() => {
              scrollLockUntilRef.current = Date.now() + 500;
              window.dispatchEvent(new CustomEvent("tg:sticky-layout-shift", { detail: { forceVisible: true } }));
              setManualExpanded(false);
            }}
            aria-label="Minimizar prestaciones"
            className="absolute right-0 top-0 inline-flex items-center gap-1 rounded-full border border-[#2C7BE5]/25 bg-white/90 px-2 py-1 text-[11px] font-semibold text-[#1A4B8C] transition hover:bg-[#EAF4FF] md:px-2.5"
          >
            <ChevronUp className="h-3.5 w-3.5 text-[#2563EB]" />
          </button>
        ) : null}
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2C7BE5]/25 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1A4B8C] shadow-xs md:px-3 md:text-[11px] md:tracking-[0.18em]">
          <Compass className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
          {t("prestaciones_section_kicker")}
        </span>
        <h2 className="mx-auto max-w-3xl text-[15px] font-bold leading-snug tracking-tight text-[#273166] md:text-[18px]">
          {t("servicios_promo_panel_title")}
        </h2>
      </div>

      <div className="relative mt-3 flex w-full min-w-0 items-center">
        {showArrows ? (
          <button
            type="button"
            aria-label="Prestaciones anteriores"
            onClick={() => scrollCarouselBy(-1)}
            className={`${arrowVisibilityClass} mr-1.5 h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2C7BE5]/30 bg-white/95 text-[#1A4B8C] shadow-sm transition active:scale-95 hover:bg-[#EAF4FF] md:mr-2 md:h-8 md:w-8 ${
              isHovered || isInteracting
                ? canScrollLeft ? "md:opacity-100" : "md:opacity-40"
                : canScrollLeft ? "md:opacity-0 md:group-hover/carousel:opacity-100" : "md:opacity-0 md:group-hover/carousel:opacity-40"
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : null}

        <div
          ref={trackRef}
          onScroll={isMobile ? undefined : updateCarouselMetrics}
          onTouchStart={(e) => {
            if (isMobile && e.touches.length === 1) {
              startMobileSwipe("touch", e.touches[0].clientX, e.touches[0].clientY);
            } else {
              markInteracted(6000);
            }
          }}
          onTouchMove={(e) => {
            if (isMobile && e.touches.length === 1) {
              moveMobileSwipe("touch", e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchEnd={() => {
            if (isMobile) endMobileSwipe("touch");
          }}
          onTouchCancel={() => {
            if (isMobile) endMobileSwipe("touch");
          }}
          onPointerDown={(e) => {
            if (isMobile && e.pointerType !== "touch" && e.button === 0) {
              startMobileSwipe("pointer", e.clientX, e.clientY);
            }
          }}
          onPointerMove={(e) => {
            if (isMobile && e.pointerType !== "touch") {
              moveMobileSwipe("pointer", e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (isMobile && e.pointerType !== "touch") {
              endMobileSwipe("pointer");
            }
          }}
          onPointerCancel={(e) => {
            if (isMobile && e.pointerType !== "touch") {
              endMobileSwipe("pointer");
            }
          }}
          onPointerLeave={(e) => {
            if (isMobile && e.pointerType !== "touch") {
              endMobileSwipe("pointer");
            }
          }}
          onWheel={() => markInteracted(5000)}
          className={
            isMobile
              ? "w-full min-w-0 flex-1 overflow-hidden py-0.5 touch-pan-y select-none cursor-grab active:cursor-grabbing"
              : `flex w-full min-w-0 flex-1 items-center gap-2 overflow-x-auto scroll-smooth overscroll-x-contain py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                  hasOverflow ? "justify-start" : "justify-center"
                }`
          }
        >
          <div
            className={
              isMobile
                ? `flex w-full items-center ${isDragging ? "" : "transition-transform duration-300 ease-out"}`
                : "contents"
            }
            style={
              isMobile
                ? {
                    transform: `translate3d(calc(-${safeMobileIdx * 100}% + ${dragOffset}px), 0, 0)`,
                  }
                : undefined
            }
          >
            {visibleOptions.map((option) => {
              const selected = hasCsvValue(selectedValues, option.value);
              return (
                <div
                  key={option.id}
                  className={isMobile ? "flex w-full shrink-0 justify-center px-1" : "shrink-0"}
                >
                  <button
                    type="button"
                    draggable={false}
                    onClick={(e) => {
                      if (Date.now() < suppressClickUntilRef.current) {
                        e.preventDefault();
                        return;
                      }
                      markInteracted(6500);
                      applySearchParams((next) => {
                        const curr = splitCsv(next.get(queryKey));
                        const nextValues = joinCsv(mergeCsvValue(curr, option.value, !selected));
                        if (nextValues) next.set(queryKey, nextValues);
                        else next.delete(queryKey);
                        next.delete("page");
                        next.delete("prestacionesPage");
                      });
                    }}
                    className={`relative inline-flex max-w-full shrink-0 items-center gap-2 whitespace-nowrap overflow-hidden rounded-full border px-3.5 py-2 text-xs font-semibold shadow-[0_0_24px_rgba(255,255,255,0.25)] transition before:absolute before:inset-y-[-60%] before:left-[-45%] before:w-1/2 before:skew-x-12 before:bg-white/40 before:opacity-0 before:transition-all before:duration-700 hover:before:left-[120%] hover:before:opacity-100 ${
                      selected
                        ? "border-[#2C7BE5] bg-[#2C7BE5] text-white"
                        : "border-[#2C7BE5]/30 bg-white text-[#2C7BE5] hover:bg-[#2C7BE5]/10"
                    }`}
                  >
                    <span
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${
                        selected ? "border-white bg-white text-[#2C7BE5]" : "border-[#2C7BE5]/55 bg-white text-transparent"
                      }`}
                    >
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    <span className="truncate">
                      {pickI18nText(option.labelI18n ?? null, locale, option.label)}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {showArrows ? (
          <button
            type="button"
            aria-label="Siguientes prestaciones"
            onClick={() => scrollCarouselBy(1)}
            className={`${arrowVisibilityClass} ml-1.5 h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2C7BE5]/30 bg-white/95 text-[#1A4B8C] shadow-sm transition active:scale-95 hover:bg-[#EAF4FF] md:ml-2 md:h-8 md:w-8 ${
              isHovered || isInteracting
                ? canScrollRight ? "md:opacity-100" : "md:opacity-40"
                : canScrollRight ? "md:opacity-0 md:group-hover/carousel:opacity-100" : "md:opacity-0 md:group-hover/carousel:opacity-40"
            }`}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {showDots ? (
        <div className="mt-2.5 flex items-center justify-center">
          <div
            className="flex flex-wrap items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Opciones de prestaciones"
          >
            {Array.from({ length: dotCount }).map((_, idx) => (
              <button
                key={`prestacion-dot-${idx}`}
                type="button"
                aria-label={
                  isMobile && visibleOptions[idx]
                    ? `Ver prestación ${pickI18nText(visibleOptions[idx].labelI18n ?? null, locale, visibleOptions[idx].label)}`
                    : `Ver grupo ${idx + 1} de prestaciones`
                }
                aria-current={activePage === idx ? "true" : undefined}
                onClick={() => scrollToPage(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  activePage === idx ? "w-5 bg-[#2C7BE5]" : "w-2 bg-[#2C7BE5]/30 hover:bg-[#2C7BE5]/60"
                }`}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
