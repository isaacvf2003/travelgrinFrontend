"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

type HideOnScrollProps = {
  children: ReactNode;
  className?: string;
  visibleClassName?: string;
  hiddenClassName?: string;
  threshold?: number;
  mobileThreshold?: number;
  mobileThresholdVh?: number;
  mobileRevealOnScrollUp?: boolean;
  disabled?: boolean;
};

export default function HideOnScroll({
  children,
  className = "",
  visibleClassName = "translate-y-0 opacity-100",
  hiddenClassName = "-translate-y-full opacity-0 pointer-events-none",
  threshold = 120,
  mobileThreshold,
  mobileThresholdVh,
  mobileRevealOnScrollUp = true,
  disabled = false,
}: HideOnScrollProps) {
  const [isVisible, setIsVisible] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let lastScrollY = window.scrollY;
    let anchorY = window.scrollY;
    let lastDir: "up" | "down" | null = null;
    let ignoreHideUntil = 0;

    const onLayoutShift = (event: Event) => {
      const detail = event instanceof CustomEvent ? (event.detail as { forceVisible?: boolean } | null) : null;
      ignoreHideUntil = Date.now() + 550;
      lastScrollY = window.scrollY;
      anchorY = window.scrollY;
      lastDir = null;
      if (detail?.forceVisible !== false) {
        setIsVisible(true);
      }
    };

    const getActiveThreshold = () => {
      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      if (!isMobile) return threshold;
      if (typeof mobileThreshold === "number") return mobileThreshold;
      if (typeof mobileThresholdVh === "number") return Math.round(window.innerHeight * mobileThresholdVh);
      return threshold;
    };

    const onScroll = () => {
      const currentY = window.scrollY;

      if (disabled) {
        setIsVisible(true);
        lastScrollY = currentY;
        anchorY = currentY;
        return;
      }

      if (Date.now() < ignoreHideUntil) {
        lastScrollY = currentY;
        anchorY = currentY;
        return;
      }

      // If user has focused or active input/popover inside this container, never hide it
      if (
        containerRef.current &&
        (containerRef.current.contains(document.activeElement) ||
          containerRef.current.matches(":focus-within") ||
          containerRef.current.querySelector('[data-search-popover-open="true"]'))
      ) {
        setIsVisible(true);
        lastScrollY = currentY;
        anchorY = currentY;
        return;
      }

      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      const activeThreshold = getActiveThreshold();

      if (currentY <= activeThreshold) {
        setIsVisible(true);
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
        setIsVisible(false);
      } else if (dir === "up" && travel >= 20) {
        setIsVisible(!isMobile || mobileRevealOnScrollUp);
      }

      lastScrollY = currentY;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("tg:sticky-layout-shift", onLayoutShift);
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("tg:sticky-layout-shift", onLayoutShift);
    };
  }, [threshold, mobileThreshold, mobileThresholdVh, mobileRevealOnScrollUp, disabled]);

  return (
    <div
      ref={containerRef}
      className={`${className} transition-[top,transform,opacity] duration-300 ease-out ${isVisible ? visibleClassName : hiddenClassName}`}
    >
      {children}
    </div>
  );
}
