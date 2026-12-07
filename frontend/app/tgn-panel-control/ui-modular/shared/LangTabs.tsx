"use client";

import { LANGS, type Lang } from "./types";

export function renderLangTabs(
  active: Lang,
  onChange: (lang: Lang) => void,
  labelBuilder?: (lang: Lang) => string,
) {
  return (
    <div className="flex flex-wrap gap-2">
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => onChange(lang)}
          className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
            active === lang ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]" : "border-slate-200 text-slate-500"
          }`}
        >
          {labelBuilder ? labelBuilder(lang) : lang}
        </button>
      ))}
    </div>
  );
}

