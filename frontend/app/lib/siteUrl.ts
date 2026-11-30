// En entorno de pruebas usa NEXT_PUBLIC_APP_URL (o localhost) para no apuntar a producción.
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();
export const DEFAULT_OG_IMAGE = absoluteUrl("/og-image.jpg");
export const SITE_LOGO_URL = absoluteUrl("/logo-navbar.png");

export function plainDescription(value: unknown, max = 160) {
  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function resolveSocialImage(candidates: unknown[], fallback = DEFAULT_OG_IMAGE): string {
  for (const raw of candidates) {
    const value = String(raw ?? "").trim();
    if (!value || value.startsWith("data:") || value.startsWith("blob:")) continue;
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith("/")) return absoluteUrl(value);
  }
  return fallback;
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

