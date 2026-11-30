"use client";

import React, { useEffect, useRef } from "react";
import { useTranslation } from "@/app/hooks/useTranslation";
import SortLabel from "./SortLabel";
import SortSelect from "./SortSelect";

type SearchHeaderProps = {
  passport: string;
  destination: string;
  city: string;
  dedupedFilters: string[];
  children?: React.ReactNode;
};

export default function SearchHeader({ passport, destination, city, dedupedFilters, children }: SearchHeaderProps) {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const crumbsRef = useRef<HTMLDivElement>(null);
  const fullBreadcrumbs = [t("inicio"), passport ? `${t("ruta_pasaporte")}: ${passport}` : t("ruta_sin_pasaporte"),
    destination ? `${t("taxonomyType_destino")}: ${destination}` : t("ruta_sin_destino"), city].filter(Boolean);

  // Measure the compact header height (title + breadcrumbs, excluding OnlyAtTopSearchBar) so sticky children below
  // align flush under SearchHeader with zero transparent gap or overlap even when breadcrumbs wrap.
  useEffect(() => {
    const syncTopOffset = () => {
      const titleH = titleRef.current?.getBoundingClientRect().height ?? 32;
      const crumbsH = crumbsRef.current?.getBoundingClientRect().height ?? 32;
      // NavBar (80px) + HideOnScroll py-3 (24px) + SearchHeader pb-2 (8px) + crumbs mt-2 (8px) + title + crumbs
      const compactBottom = Math.round(80 + 24 + 8 + 8 + titleH + crumbsH);
      const clamped = Math.max(156, Math.min(260, compactBottom));
      document.documentElement.style.setProperty("--tg-search-sticky-top", `${clamped}px`);
    };

    syncTopOffset();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncTopOffset) : null;
    if (titleRef.current) ro?.observe(titleRef.current);
    if (crumbsRef.current) ro?.observe(crumbsRef.current);
    window.addEventListener("resize", syncTopOffset);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", syncTopOffset);
    };
  }, [dedupedFilters.length, passport, destination, city]);

  return (
    <div className="pb-2">
      <h1 ref={titleRef} className="text-2xl font-semibold text-[#0B2B30]">
        {t("buscar_titulo_pre")} <span className="text-[#00A9C6]">{t("buscar_titulo_highlight")}</span>{" "}
        {t("buscar_titulo_post")}
      </h1>

      {/* Buscador inteligente (60%), Destino (24%), Buscar (16%) - solo visible arriba del todo */}
      {children}

      {/* Fila inferior: 8px debajo del título cuando se hace scroll, 24px debajo del buscador cuando está al inicio */}
      <div ref={crumbsRef} className="mt-2 flex w-full flex-wrap items-center justify-between gap-3 text-sm text-[#6B7C80]">
        <div className="flex flex-wrap items-center gap-2">
          {fullBreadcrumbs.map((item, idx) => (
            <span key={`${item}-${idx}`} className="flex items-center">
              <span className={idx === fullBreadcrumbs.length - 1 ? "text-[#0B2B30]" : "text-[#00A9C6]"}>
                {item}
              </span>
              {idx < fullBreadcrumbs.length - 1 ? <span className="mx-2 text-[#6B7C80]">›</span> : null}
            </span>
          ))}
          {dedupedFilters.length ? (
            <span className="ml-3">
              {t("buscar_resultados_para")}{" "}
              <span className="font-semibold text-[#0B2B30]">{dedupedFilters.join(", ")}</span>
            </span>
          ) : null}
        </div>

        <div className="hidden items-center gap-2 md:flex shrink-0">
          <SortLabel />
          <SortSelect />
        </div>
      </div>
    </div>
  );
}
