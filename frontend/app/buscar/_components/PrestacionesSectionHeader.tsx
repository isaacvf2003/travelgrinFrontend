"use client";

import { Compass } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";

export default function PrestacionesSectionHeader() {
  const { t } = useTranslation();

  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-[#2C7BE5]/20 bg-gradient-to-r from-[#F3F8FF] via-white to-[#EAF7FA] px-5 py-3.5 shadow-[0_12px_32px_rgba(11,143,163,0.08)]">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2C7BE5]/25 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#1A4B8C] shadow-xs">
            <Compass className="h-3.5 w-3.5 text-[#2563EB]" />
            {t("prestaciones_section_kicker")}
          </span>
        </div>
        <h2 className="text-[17px] font-bold tracking-tight text-[#273166] md:text-[18px]">
          {t("prestaciones_section_title")}
        </h2>
        <p className="text-[13px] leading-5 text-[#5B6F75]">
          {t("prestaciones_section_description")}
        </p>
      </div>
    </div>
  );
}
