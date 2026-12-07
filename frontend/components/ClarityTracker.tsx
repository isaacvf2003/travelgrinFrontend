"use client";

import { Suspense, useLayoutEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isPublicAnalyticsPath, readAnalyticsConsent } from "@/app/lib/analyticsConsent";
import { CLARITY_PROJECT_ID } from "@/app/lib/clarity";

function ClarityTrackerInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = useRef<"idle" | "loading" | "running" | "stopped">("idle");

  useLayoutEffect(() => {
    function canRecord() {
      // Session recordings can include the URL, including search terms and tokens.
      return isPublicAnalyticsPath(location.pathname) && !location.search && !location.hash;
    }

    function sync() {
      const consent = readAnalyticsConsent();
      if (!consent.analytics || !canRecord()) {
        if (status.current === "idle" || status.current === "stopped") return;
        if (!consent.analytics) {
          window.clarity?.("consentv2", { analytics_Storage: "denied", ad_Storage: "denied" });
        }
        window.clarity?.("stop");
        if (status.current !== "loading") status.current = "stopped";
        return;
      }

      const permissions = {
        analytics_Storage: "granted",
        ad_Storage: consent.marketing ? "granted" : "denied",
      };
      if (status.current !== "idle") {
        if (status.current === "stopped") {
          window.clarity?.("start");
          status.current = "running";
        }
        window.clarity?.("consentv2", permissions);
        return;
      }

      if (!window.clarity) {
        const enqueue = Object.assign((action: string, ...args: unknown[]) => {
          enqueue.q.push([action, ...args]);
        }, { q: [] as unknown[][] });
        window.clarity = enqueue;
      }
      window.clarity("consentv2", permissions);
      const tag = document.createElement("script");
      tag.id = "travelgrin-clarity";
      tag.async = true;
      tag.src = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
      tag.onload = () => {
        status.current = canRecord() && readAnalyticsConsent().analytics ? "stopped" : "running";
        sync();
      };
      tag.onerror = () => {
        tag.remove();
        status.current = "idle";
      };
      status.current = "loading";
      document.head.append(tag);
    }

    sync();
    window.addEventListener("tg-consent-change", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("tg-consent-change", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, [pathname, searchParams]);

  return null;
}

export default function ClarityTracker() {
  return (
    <Suspense fallback={null}>
      <ClarityTrackerInner />
    </Suspense>
  );
}
