"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function OnlyAtTopSearchBar({ children }: { children: ReactNode }) {
  const [isAtTop, setIsAtTop] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const lockUntilRef = useRef<number>(0);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          // If active focus inside, don't abruptly close
          if (
            containerRef.current &&
            (containerRef.current.contains(document.activeElement) ||
              containerRef.current.matches(":focus-within") ||
              Boolean(containerRef.current.querySelector('[data-search-popover-open="true"]')))
          ) {
            setIsAtTop(true);
            ticking = false;
            return;
          }

          if (Date.now() < lockUntilRef.current) {
            ticking = false;
            return;
          }

          const currentY = window.scrollY;
          const scrollableHeadroom =
            document.documentElement.scrollHeight - window.innerHeight;
          // Hysteresis + headroom check: prevents layout-height toggle loops on short pages
          setIsAtTop((prev) => {
            if (prev && currentY > 56 && scrollableHeadroom >= 180) {
              lockUntilRef.current = Date.now() + 400;
              window.dispatchEvent(new CustomEvent("tg:sticky-layout-shift", { detail: { forceVisible: false } }));
              return false;
            }
            if (!prev && currentY <= 16) {
              lockUntilRef.current = Date.now() + 400;
              window.dispatchEvent(new CustomEvent("tg:sticky-layout-shift", { detail: { forceVisible: true } }));
              return true;
            }
            return prev;
          });
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div
      ref={containerRef}
      className={`transition-all duration-300 ease-out ${
        isAtTop
          ? "opacity-100 max-h-[350px] mt-4 mb-6 pointer-events-auto translate-y-0"
          : "opacity-0 max-h-0 overflow-hidden mt-0 mb-0 pointer-events-none -translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

export function CompactSearchWhenScrolled({ children }: { children: ReactNode }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const lockUntilRef = useRef<number>(0);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          // If active focus inside, stay open
          if (
            containerRef.current &&
            (containerRef.current.contains(document.activeElement) ||
              containerRef.current.matches(":focus-within") ||
              Boolean(containerRef.current.querySelector('[data-search-popover-open="true"]')))
          ) {
            setIsScrolled(true);
            ticking = false;
            return;
          }

          if (Date.now() < lockUntilRef.current) {
            ticking = false;
            return;
          }

          const currentY = window.scrollY;
          const scrollableHeadroom =
            document.documentElement.scrollHeight - window.innerHeight;
          setIsScrolled((prev) => {
            if (!prev && currentY > 56 && scrollableHeadroom >= 180) {
              lockUntilRef.current = Date.now() + 400;
              return true;
            }
            if (prev && currentY <= 16) {
              lockUntilRef.current = Date.now() + 400;
              return false;
            }
            return prev;
          });
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div
      ref={containerRef}
      className={`bg-white transition-all duration-300 ease-out ${
        isScrolled
          ? "opacity-100 max-h-[350px] pt-3 pointer-events-auto translate-y-0"
          : "opacity-0 max-h-0 overflow-hidden pt-0 pointer-events-none -translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

