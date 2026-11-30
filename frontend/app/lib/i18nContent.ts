import type { Locale } from "@/app/lib/translations";
import { cleanAndRepairText } from "./encodingUtils";

export type I18nRecord = Partial<Record<Locale, string>>;

export function pickI18nText(value: I18nRecord | null | undefined, locale: Locale, fallback = ""): string {
  if (!value) return cleanAndRepairText(fallback);
  if (typeof value === "string") return cleanAndRepairText(value);
  const preferred = value[locale];
  if (preferred && preferred.trim()) return cleanAndRepairText(preferred);
  const base = value.es;
  if (base && base.trim()) return cleanAndRepairText(base);
  return cleanAndRepairText(fallback);
}
