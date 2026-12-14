"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAD39uvufIksf8SPQ";
const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";

type TurnstileAppearance = "always" | "interaction-only";

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "compact";
      appearance?: TurnstileAppearance;
    },
  ) => string;
  remove?: (widgetId: string) => void;
  reset?: (widgetId: string) => void;
};

type TurnstileWindow = Window & {
  turnstile?: TurnstileApi;
};

type TurnstileWidgetProps = {
  onTokenChange: (token: string) => void;
  resetKey?: number | string;
  className?: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "compact";
  appearance?: TurnstileAppearance;
  centered?: boolean;
};

export default function TurnstileWidget({
  onTokenChange,
  resetKey = 0,
  className = "",
  theme = "light",
  size = "normal",
  appearance = "always",
  centered = false,
}: TurnstileWidgetProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  onTokenChangeRef.current = onTokenChange;
  const widgetIdRef = useRef<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [compactViewport, setCompactViewport] = useState(false);
  const effectiveSize = size === "normal" && compactViewport ? "compact" : size;

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const updateSize = () => setCompactViewport(centered && wrapper ? wrapper.clientWidth < 300 : window.innerWidth < 360);
    updateSize();
    const observer = centered && wrapper && typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateSize) : null;
    if (observer && wrapper) observer.observe(wrapper);
    window.addEventListener("resize", updateSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, [centered]);

  useEffect(() => {
    let cancelled = false;
    let intervalId: number | null = null;

    const renderWidget = () => {
      const turnstile = (window as TurnstileWindow).turnstile;
      const container = containerRef.current;
      if (!turnstile || !container) return false;

      if (widgetIdRef.current && turnstile.remove) {
        turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
      container.innerHTML = "";
      onTokenChangeRef.current("");

      widgetIdRef.current = turnstile.render(container, {
        sitekey: TURNSTILE_SITE_KEY,
        theme,
        size: effectiveSize,
        appearance,
        callback: (token) => onTokenChangeRef.current(token),
        "expired-callback": () => onTokenChangeRef.current(""),
        "error-callback": () => onTokenChangeRef.current(""),
      });

      return true;
    };

    if (!renderWidget()) {
      intervalId = window.setInterval(() => {
        if (cancelled || renderWidget()) {
          if (intervalId) window.clearInterval(intervalId);
        }
      }, 250);
    }

    return () => {
      cancelled = true;
      if (intervalId) window.clearInterval(intervalId);
      const turnstile = (window as TurnstileWindow).turnstile;
      if (widgetIdRef.current && turnstile?.remove) {
        turnstile.remove(widgetIdRef.current);
      }
      widgetIdRef.current = null;
    };
  }, [appearance, effectiveSize, resetKey, scriptReady, theme]);

  return (
    <div ref={wrapperRef} className={`w-full overflow-x-auto ${centered ? "grid justify-center" : ""} ${className}`}>
      <Script
        id={TURNSTILE_SCRIPT_ID}
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
      />
      <div className={`${appearance === "always" ? "min-h-[65px]" : ""} ${effectiveSize === "compact" ? "min-w-[150px]" : "min-w-[300px]"}`} ref={containerRef} />
    </div>
  );
}
