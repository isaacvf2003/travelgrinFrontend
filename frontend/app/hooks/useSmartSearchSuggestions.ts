"use client";

import { useEffect, useState } from "react";
import type { SanitizedSuggestionItem } from "@/app/lib/smartSearchClient";

export function useSmartSearchSuggestions(locale: string, destinationCountry: string, passportCountry = "") {
  const [items, setItems] = useState<SanitizedSuggestionItem[]>([]);

  useEffect(() => {
    const cacheKey = `tg_search_suggestions:v2:${locale}:${destinationCountry}:${passportCountry}`;
    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (cached && Date.now() - cached.timestamp < 45_000 && Array.isArray(cached.items)) {
        setItems(cached.items);
        return;
      }
    } catch {
      // Storage is optional in private browsing.
    }

    setItems([]);
    const controller = new AbortController();
    const params = new URLSearchParams({ locale, destinationCountry, passportCountry, limit: "48" });
    async function load() {
      try {
        const response = await fetch(`/api/smart-search/suggestions?${params}`, { signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted || !Array.isArray(data.items) || !data.items.length) return;
        setItems(data.items);
        sessionStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), items: data.items }));
      } catch {
        // The form also provides suggestions while the catalog is unavailable.
      }
    }
    void load();
    return () => controller.abort();
  }, [locale, destinationCountry, passportCountry]);

  return items;
}
