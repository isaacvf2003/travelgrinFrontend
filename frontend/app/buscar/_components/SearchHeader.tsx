"use client";

import React from "react";
import { useTranslation } from "@/app/hooks/useTranslation";
import SortLabel from "./SortLabel";
import SortSelect from "./SortSelect";

type SearchHeaderProps = {
  breadcrumbItems: string[];
  dedupedFilters: string[];
  children?: React.ReactNode;
};

export default function SearchHeader({ breadcrumbItems, dedupedFilters, children }: SearchHeaderProps) {
  const { t } = useTranslation();
  const fullBreadcrumbs = [t("inicio"), ...breadcrumbItems].filter(Boolean);

  return (
    <div className="mb-6">
      {/* Título: 16px de separación hacia el buscador */}
      <h1 className="text-[26px] md:text-[28px] font-bold text-[#0B2B30] mb-4 tracking-tight">
        {t("buscar_titulo_pre")} <span className="text-[#00A9C6]">{t("buscar_titulo_highlight")}</span>{" "}
        {t("buscar_titulo_post")}
      </h1>

      {/* Buscador inteligente (60%), Destino (24%), Buscar (16%) */}
      {children}

      {/* Fila inferior: 24px de separación desde el buscador */}
      <div className="mt-6 flex w-full items-center justify-between gap-4 text-sm text-[#6B7C80]">
        <div className="flex flex-wrap items-center gap-2">
          {fullBreadcrumbs.map((item, idx) => (
            <span key={`${item}-${idx}`} className="flex items-center">
              <span className={idx === fullBreadcrumbs.length - 1 ? "font-medium text-[#0B2B30]" : "text-[#00A9C6] hover:underline cursor-pointer"}>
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
