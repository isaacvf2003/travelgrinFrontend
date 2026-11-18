"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function OnlyAtTopSearchBar({ children }: { children: ReactNode }) {
  const [isAtTop, setIsAtTop] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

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

          const currentY = window.scrollY;
          // Hysteresis: stays at top up to 90px, reactivates below 60px
          setIsAtTop((prev) => {
            if (prev && currentY > 90) return false;
            if (!prev && currentY < 60) return true;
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
          ? "opacity-100 max-h-[350px] mb-2 pointer-events-auto translate-y-0"
          : "opacity-0 max-h-0 overflow-hidden mb-0 pointer-events-none -translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

export function CompactSearchWhenScrolled({ children }: { children: ReactNode }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

          const currentY = window.scrollY;
          setIsScrolled((prev) => {
            if (!prev && currentY > 90) return true;
            if (prev && currentY < 60) return false;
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
        isScrolled
          ? "opacity-100 max-h-[350px] pointer-events-auto translate-y-0"
          : "opacity-0 max-h-0 overflow-hidden pointer-events-none -translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

