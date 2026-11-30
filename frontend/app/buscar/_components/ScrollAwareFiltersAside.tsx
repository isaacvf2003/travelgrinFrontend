"use client";

import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

type ScrollAwareFiltersAsideProps = {
  children: ReactNode;
};

export default function ScrollAwareFiltersAside({ children }: ScrollAwareFiltersAsideProps) {
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    let lastScrollY = window.scrollY;
    let anchorY = window.scrollY;
    let lastDir: "up" | "down" | null = null;
    let ignoreUntil = 0;

    const onLayoutShift = () => {
      ignoreUntil = Date.now() + 550;
      lastScrollY = window.scrollY;
      anchorY = window.scrollY;
      lastDir = null;
    };

    const updateLayout = () => {
      const currentY = window.scrollY;
      if (Date.now() < ignoreUntil) {
        lastScrollY = currentY;
        anchorY = currentY;
        return;
      }

      if (currentY <= 80) {
        setIsCompact(false);
        lastScrollY = currentY;
        anchorY = currentY;
        lastDir = null;
        return;
      }

      const diff = currentY - lastScrollY;
      if (Math.abs(diff) < 2) return;

      const dir: "up" | "down" = diff > 0 ? "down" : "up";
      if (dir !== lastDir) {
        lastDir = dir;
        anchorY = lastScrollY;
      }

      const travel = Math.abs(currentY - anchorY);
      if (dir === "down" && travel >= 16) {
        setIsCompact(true);
      } else if (dir === "up" && travel >= 20) {
        setIsCompact(false);
      }

      lastScrollY = currentY;
    };

    window.addEventListener("scroll", updateLayout, { passive: true });
    window.addEventListener("resize", updateLayout, { passive: true });
    window.addEventListener("tg:sticky-layout-shift", onLayoutShift);
    updateLayout();

    return () => {
      window.removeEventListener("scroll", updateLayout);
      window.removeEventListener("resize", updateLayout);
      window.removeEventListener("tg:sticky-layout-shift", onLayoutShift);
    };
  }, []);

  const asideStyle = {
    "--filters-max-h": isCompact
      ? "calc(100dvh - 108px)"
      : "calc(100dvh - var(--tg-search-sticky-top, 186px) - 18px)",
  } as CSSProperties;

  return (
    <aside
      className={`hidden md:sticky md:block md:h-fit ${
        isCompact ? "md:top-[92px]" : "md:top-[var(--tg-search-sticky-top,186px)]"
      }`}
      style={asideStyle}
    >
      {children}
    </aside>
  );
}
