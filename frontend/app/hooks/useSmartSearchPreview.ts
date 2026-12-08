"use client";

import { useEffect, useState } from "react";
import type { LivePreviewResultItem } from "@/app/lib/smartSearchScraping";

type PreviewData = { items: LivePreviewResultItem[]; wantsAddressOrHq: boolean; userGoalSummary: string };
export type SmartSearchPreviewState = PreviewData & { status: "idle" | "loading" | "ready" | "error" };
const empty: PreviewData = { items: [], wantsAddressOrHq: false, userGoalSummary: "" };
const cache = new Map<string, { expires: number; data: PreviewData }>();
const CACHE_TTL = 45_000;
const CACHE_LIMIT = 40;

export function useSmartSearchPreview(query: string, enabled: boolean, locale: string, destinationCountry: string, passportCountry: string): SmartSearchPreviewState {
  const q = query.trim().slice(0,450);
  const active = enabled && q.length >= 4;
  const key = JSON.stringify([locale,destinationCountry,passportCountry,q]);
  const [result,setResult] = useState<{key:string;state:SmartSearchPreviewState} | null>(null);

  useEffect(() => {
    if (!active) { setResult(null); return; }
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) {
      setResult({key,state:{...cached.data,status:"ready"}});
      return;
    }
    if (cached) cache.delete(key);
    const controller = new AbortController();
    setResult({key,state:{...empty,status:"loading"}});
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/smart-search/preview",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({q,locale,destinationCountry,passportCountry,limit:4}),
          signal:controller.signal,cache:"no-store"
        });
        if (!res.ok) throw new Error("preview unavailable");
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!data?.ok || !Array.isArray(data.items)) throw new Error("invalid preview");
        const preview: PreviewData = {items:data.items.slice(0,4),wantsAddressOrHq:Boolean(data.wantsAddressOrHq),userGoalSummary:typeof data.userGoalSummary==="string"?data.userGoalSummary:""};
        if(cache.size >= CACHE_LIMIT) {
          const oldest=cache.keys().next().value;
          if(oldest!==undefined)cache.delete(oldest);
        }
        cache.set(key,{expires:Date.now()+CACHE_TTL,data:preview});
        setResult({key,state:{...preview,status:"ready"}});
      } catch {
        if(!controller.signal.aborted)setResult({key,state:{...empty,status:"error"}});
      }
    },650);
    return () => { clearTimeout(timer); controller.abort(); };
  },[active,key,q,locale,destinationCountry,passportCountry]);

  if(!active)return {...empty,status:"idle"};
  return result?.key===key?result.state:{...empty,status:"loading"};
}
