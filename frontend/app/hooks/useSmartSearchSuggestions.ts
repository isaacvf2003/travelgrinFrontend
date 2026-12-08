"use client";

import { useEffect, useState } from "react";
import type { SanitizedSuggestionItem } from "@/app/lib/smartSearchClient";

const EMPTY: SanitizedSuggestionItem[] = [];
const TTL = 45_000;

// Idle suggestions drive the existing placeholder animation. Typed suggestions
// are requested separately so unrelated idle phrases never leak into a query.
export function useSmartSearchSuggestions(locale: string, destinationCountry: string, passportCountry = "", query = "", enabled = true) {
  const q = query.trim().slice(0, 200);
  const active = enabled && (!q || q.length >= 2);
  const key = "tg_search_suggestions:v5:" + JSON.stringify([locale,destinationCountry,passportCountry,q]);
  const [state,setState] = useState<{key:string;items:SanitizedSuggestionItem[]} | null>(null);

  useEffect(() => {
    if(!active){setState(null);return;}
    try {
      const cached = JSON.parse(sessionStorage.getItem(key) || "null");
      if(cached && Date.now()-cached.timestamp < TTL && Array.isArray(cached.items)){
        setState({key,items:cached.items});return;
      }
    }catch{}
    const controller = new AbortController();
    setState(null);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({locale,destinationCountry,passportCountry,q,limit:q?"8":"16"});
        const res = await fetch("/api/smart-search/suggestions?"+params.toString(),{signal:controller.signal,cache:"no-store"});
        if(!res.ok)return;
        const data=await res.json();
        if(controller.signal.aborted||!data?.ok||!Array.isArray(data.items))return;
        const items=data.items as SanitizedSuggestionItem[];
        setState({key,items});
        try{sessionStorage.setItem(key,JSON.stringify({timestamp:Date.now(),items}));}catch{}
      }catch{}
    },q?450:0);
    return()=>{clearTimeout(timer);controller.abort();};
  },[key,active,locale,destinationCountry,passportCountry,q]);

  return active&&state?.key===key?state.items:EMPTY;
}


// Instant completions are drawn only from the already loaded catalog suggestions.
// Never substitute unrelated popular searches while the contextual request runs.
export function matchingCatalogCompletions(items: SanitizedSuggestionItem[], query: string): SanitizedSuggestionItem[] {
  const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[^\p{L}\p{N}\s]/gu," ").trim();
  const fillers = new Set(["quiero","necesito","busco","estoy","buscando","me","gustaria","de","la","el","en","un","una","para","por","con","y","a","the","i","want","to","for","in","quero","preciso","em","vorrei","cerco"]);
  const terms = normalize(query).split(/\s+/).filter(w=>w.length>=2&&!fillers.has(w));
  if(!terms.length || terms.some(w=>["no","sin","excepto","not","without","sem","senza"].includes(w)))return [];
  return items.filter(item=>{
    const words=normalize(item.title||"").split(/\s+/);
    return terms.every((term,i)=>words.some(word=>word===term||(i===terms.length-1&&term.length>=2&&word.startsWith(term))));
  }).slice(0,8);
}
