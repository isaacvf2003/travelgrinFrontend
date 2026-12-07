"use client";
import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { isPublicAnalyticsPath, readAnalyticsConsent } from "@/app/lib/analyticsConsent";

const measurementId = "G-Y3PLZ67DHS";
function canMeasurePage() {
  return isPublicAnalyticsPath(location.pathname) && !new URLSearchParams(location.search).has("preview");
}
function send(name: string, parameters: Record<string, string | number | boolean>) {
  if (readAnalyticsConsent().analytics && canMeasurePage()) (window as any).gtag?.("event", name, parameters);
}
export default function Analytics() {
  const pathname = usePathname();
  useReportWebVitals(metric => send("web_vital", { metric_name: metric.name, value: metric.value, metric_id: metric.id, non_interaction: true }));
  useLayoutEffect(() => {
    if (!pathname) return;
    const win = window as any;
    let lastPage = "";
    function update() {
      const consent = readAnalyticsConsent();
      const enabled = consent.analytics && canMeasurePage();
      win[`ga-disable-${measurementId}`] = !enabled;
      if (!enabled) {
        win.gtag?.("consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
        lastPage = "";
        return;
      }
      win.dataLayer = win.dataLayer || [];
      win.gtag = win.gtag || function() { win.dataLayer.push(arguments); };
      const ads = consent.marketing ? "granted" : "denied";
      win.gtag("consent", "update", { analytics_storage: "granted", ad_storage: ads, ad_user_data: ads, ad_personalization: ads });
      if (!document.getElementById("travelgrin-analytics")) {
        win.gtag("js", new Date());
        win.gtag("config", measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
        const script = document.createElement("script"); script.id = "travelgrin-analytics"; script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`; document.head.append(script);
      }
      // Never transmit free-text queries, email addresses or access tokens in URLs.
      const page = location.origin + location.pathname;
      if (lastPage === page) return; lastPage = page;
      let referrer = ""; try { referrer = new URL(document.referrer).origin; } catch {}
      send("page_view", { page_location: page, page_referrer: referrer });
      if (pathname === "/buscar") send("search_results_view", { has_query: Boolean(new URLSearchParams(location.search).get("q")) });
    }
    function click(event: MouseEvent) {
      const anchor = (event.target as Element)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const url = new URL(anchor.href, location.origin);
      if (/^(mailto:|tel:)$/.test(url.protocol) || /^(wa\.me|api\.whatsapp\.com)$/.test(url.hostname)) send("contact_click", { contact_method: url.protocol === "https:" ? "whatsapp" : url.protocol.replace(":", "") });
      else if (/^\/(publicacion|prestaciones)\//.test(url.pathname)) send("publication_click", { content_type: url.pathname.split("/")[1] });
    }
    function conversion(event: Event) {
      if ((event as CustomEvent).detail?.name === "newsletter_signup") send("sign_up", { method: "newsletter" });
    }
    window.addEventListener("tg-conversion", conversion);
    update(); window.addEventListener("tg-consent-change", update); document.addEventListener("click", click);
    return () => { window.removeEventListener("tg-conversion", conversion); window.removeEventListener("tg-consent-change", update); document.removeEventListener("click", click); };
  }, [pathname]);
  return null;
}
