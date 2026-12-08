"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { readStoredDestination, writeStoredDestination } from "@/app/lib/destinationStore";

type NavigationKind = "search" | "filter" | "context";
type ApplySearchParams = (updater: (draft: URLSearchParams) => void, kind?: NavigationKind) => void;

type SearchNavigationContextValue = {
  params: URLSearchParams;
  applySearchParams: ApplySearchParams;
  isNavigating: boolean;
  isSearching: boolean;
  isFiltering: boolean;
};

const SearchNavigationContext = createContext<SearchNavigationContextValue | null>(null);

function nextUrl(pathname: string, sp: URLSearchParams) {
  const qs = sp.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function canonicalParams(sp: URLSearchParams) {
  const entries = Array.from(sp.entries()).sort(([ka, va], [kb, vb]) => {
    if (ka === kb) return va.localeCompare(vb);
    return ka.localeCompare(kb);
  });
  return entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
}

function readCurrentParams(fallback: URLSearchParams) {
  if (typeof window === "undefined") return new URLSearchParams(fallback.toString());
  return new URLSearchParams(window.location.search);
}

export function SearchNavigationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const sp = useSearchParams();

  const params = useMemo(() => new URLSearchParams(sp.toString()), [sp]);
  const [isNavigating, startTransition] = useTransition();
  const [kind, setKind] = useState<NavigationKind>("context");
  const pendingDraft = useRef<URLSearchParams | null>(null);
  useEffect(() => { if (!isNavigating) pendingDraft.current = null; }, [isNavigating, sp]);

  const applySearchParams = useCallback<ApplySearchParams>((updater, kind = "filter") => {
    const committed = new URLSearchParams(sp.toString());
    const draft = new URLSearchParams(pendingDraft.current?.toString() ?? readCurrentParams(committed).toString());
    updater(draft);
    if (canonicalParams(draft) === canonicalParams(pendingDraft.current ?? committed)) {
      if (kind === "search" && !pendingDraft.current) {
        setKind(kind);
        startTransition(() => router.refresh());
      }
      return;
    }
    pendingDraft.current = draft;
    setKind(kind);
    startTransition(() => router.replace(nextUrl(pathname,draft), {scroll:false}));
  }, [pathname, router, sp]);

  // Restore the selected destination even if only the compact search is mounted.
  // The explicit "all destinations" action clears storage before navigating.
  useEffect(() => {
    if (isNavigating) return;
    const current = params.get("destinationCountry");
    if (current !== null) {
      if (readStoredDestination() !== current) writeStoredDestination(current);
      return;
    }
    const saved = readStoredDestination();
    if (saved) applySearchParams(next => {
      if (!next.has("destinationCountry")) {
        next.set("destinationCountry",saved);
        next.delete("page");
        next.delete("prestacionesPage");
      }
    }, "context");
  }, [params, isNavigating, applySearchParams]);

  const value = useMemo<SearchNavigationContextValue>(
    () => ({
      params,
      applySearchParams,
      isNavigating,
      isSearching: isNavigating && kind === "search",
      isFiltering: isNavigating && kind === "filter",
    }),
    [params, applySearchParams, isNavigating, kind]
  );

  return <SearchNavigationContext.Provider value={value}>{children}</SearchNavigationContext.Provider>;
}

export function useSearchNavigation() {
  const ctx = useContext(SearchNavigationContext);
  if (!ctx) {
    throw new Error("useSearchNavigation must be used within SearchNavigationProvider");
  }
  return ctx;
}
