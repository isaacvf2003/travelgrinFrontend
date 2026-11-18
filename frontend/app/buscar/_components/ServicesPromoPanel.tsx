"use client";

import { Check } from "lucide-react";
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

function taxonomyTypeQueryKey(group: FilterGroup) {
  const tf = normKey(String(group.taxonomyType ?? ""));
  const aliasMap: Record<string, string> = {
    prestacion: "prestacion",
    prestaciones: "prestacion",
  };
  return aliasMap[tf] ?? group.key;
}

export default function ServicesPromoPanel({ filterGroups, publications }: { filterGroups: FilterGroup[]; publications: Publication[] }) {
  const { locale, t } = useTranslation();
  const { params, applySearchParams } = useSearchNavigation();
  const orderedGroups = [...filterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const secondaryServicesGroup = orderedGroups.find((group) => {
    const taxonomy = normKey(String(group.taxonomyType ?? ""));
    const key = normKey(group.key);
    return ["prestacion", "prestaciones", "service", "services"].includes(taxonomy)
      || ["prestacion", "prestaciones", "service", "services"].includes(key);
  });


  const availablePrestaciones = new Set<string>();
  publications.forEach((item) => {
    const rec = item as unknown as Record<string, unknown>;
    if (String(rec?.primaryGroupKey ?? "") !== "prestacion") return;
    const fields = ((rec?.fields ?? {}) as Record<string, unknown>);
    const vals = [String(rec?.category ?? ""), String(rec?.subcategory ?? "")];
    if (Array.isArray(fields.prestaciones)) vals.push(...fields.prestaciones.map((v) => String(v ?? "")));
    if (Array.isArray(fields.categorySelections)) vals.push(...fields.categorySelections.map((v) => String(v ?? "")));
    if (Array.isArray(fields.subcategorySelections)) vals.push(...fields.subcategorySelections.map((v) => String(v ?? "")));
    vals.filter(Boolean).forEach((v) => availablePrestaciones.add(normKey(v)));
  });
  if (!secondaryServicesGroup || (secondaryServicesGroup.options?.length ?? 0) === 0) return null;

  const visibleOptions = (secondaryServicesGroup.options ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((option) => availablePrestaciones.has(normKey(option.value)) || availablePrestaciones.has(normKey(option.label)));

  if (!visibleOptions.length) return null;

  const queryKey = taxonomyTypeQueryKey(secondaryServicesGroup);
  const selectedValues = splitCsv(params.get(queryKey));

  return (
    <div className="overflow-hidden rounded-2xl border border-[#2C7BE5]/15 bg-gradient-to-br from-[#F3F8FF] via-white to-[#EAF7FA] p-5 shadow-[0_18px_45px_rgba(11,143,163,0.10)]">
      <div className="mb-2 flex items-center justify-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2C7BE5]/20 bg-white/90 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#1A4B8C] shadow-sm">
          <Check className="h-3 w-3 text-[#2563EB]" strokeWidth={2.5} />
          {t("prestaciones_section_kicker") || "PRESTACIONES"}
        </span>
      </div>
      <h2 className="mx-auto max-w-3xl text-center text-[18px] font-bold tracking-tight text-[#273166] md:text-[20px]">{t("servicios_promo_panel_title")}</h2>
      <div className="mt-4 flex flex-wrap justify-center gap-2.5">
        {visibleOptions.map((option) => {
            const selected = hasCsvValue(selectedValues, option.value);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() =>
                  applySearchParams((next) => {
                    const curr = splitCsv(next.get(queryKey));
                    const nextValues = joinCsv(mergeCsvValue(curr, option.value, !selected));
                    if (nextValues) next.set(queryKey, nextValues);
                    else next.delete(queryKey);
                    next.delete("page");
                    next.delete("prestacionesPage");
                  })
                }
                className={`relative inline-flex items-center gap-2 whitespace-nowrap overflow-hidden rounded-full border px-3.5 py-2 text-xs font-semibold shadow-[0_0_24px_rgba(255,255,255,0.25)] transition before:absolute before:inset-y-[-60%] before:left-[-45%] before:w-1/2 before:skew-x-12 before:bg-white/40 before:opacity-0 before:transition-all before:duration-700 hover:before:left-[120%] hover:before:opacity-100 ${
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
                {pickI18nText(option.labelI18n ?? null, locale, option.label)}
              </button>
            );
          })}
      </div>
    </div>
  );
}
