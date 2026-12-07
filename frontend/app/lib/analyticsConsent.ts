export function readAnalyticsConsent() {
  try {
    const consent = localStorage.getItem("tg_cookie_consent")
      ?? document.cookie.match(/(?:^|;\s*)tg_cookie_consent=([^;]+)/)?.[1];
    return {
      analytics: consent === "accepted" || (consent === "custom" && localStorage.getItem("tg_cookie_analytics") === "true"),
      marketing: consent === "accepted" || (consent === "custom" && localStorage.getItem("tg_cookie_marketing") === "true"),
    };
  } catch {
    return { analytics: false, marketing: false };
  }
}

export function isPublicAnalyticsPath(path: string) {
  return !/^\/(admin|tgn-panel-control|lgn-panel-control|panel-oferente|provider-portal|featured-payment|mi-plan|api)(\/|-|$)/i.test(path);
}
