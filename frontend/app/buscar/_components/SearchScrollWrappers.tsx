"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

function useIsPastScroll(threshold = 90) {
  const [isPast, setIsPast] = useState(false);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentY = window.scrollY;
          // Hysteresis: activate past 95px, deactivate below 60px to prevent flutter
          setIsPast((prev) => {
            if (!prev && currentY > threshold + 5) return true;
            if (prev && currentY < threshold - 30) return false;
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
  }, [threshold]);

  return isPast;
}

export function TopSearchBarWrapper({ children }: { children: ReactNode }) {
  const isPast = useIsPastScroll(90);
  const containerRef = useRef<HTMLDivElement>(null);

  // If user is focused inside or has dropdown open, keep it visible
  const isInteracting = () => {
    if (!containerRef.current) return false;
    return (
      containerRef.current.contains(document.activeElement) ||
      containerRef.current.matches(":focus-within") ||
      Boolean(containerRef.current.querySelector('[data-search-popover-open="true"]'))
    );
  };

  const isVisible = !isPast || isInteracting();

  return (
    <div
      ref={containerRef}
      className={`transition-all duration-300 ease-out ${
        isVisible
          ? "opacity-100 max-h-[400px] mb-2 pointer-events-auto translate-y-0"
          : "opacity-0 max-h-0 overflow-hidden mb-0 pointer-events-none -translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

export function CompactSearchBarWrapper({ children }: { children: ReactNode }) {
  const isPast = useIsPastScroll(90);
  const containerRef = useRef<HTMLDivElement>(null);

  const isInteracting = () => {
    if (!containerRef.current) return false;
    return (
      containerRef.current.contains(document.activeElement) ||
      containerRef.current.matches(":focus-within") ||
      Boolean(containerRef.current.querySelector('[data-search-popover-open="true"]'))
    );
  };

  const isVisible = isPast || isInteracting();

  return (
    <div
      ref={containerRef}
      className={`transition-all duration-300 ease-out ${
        isVisible
          ? "opacity-100 max-h-[400px] mb-4 pointer-events-auto translate-y-0"
          : "opacity-0 max-h-0 overflow-hidden mb-0 pointer-events-none -translate-y-2"
      }`}
    >
      {children}
    </div>
  );
}

