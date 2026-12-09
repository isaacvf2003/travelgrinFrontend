"use client";

import { cleanAndRepairText } from "@/app/lib/encodingUtils";
import { providerQuestions } from "@/app/lib/providerFormConfig";
import { type I18nRecord } from "@/app/lib/i18nContent";
import { uploadImageAsset, type ImageAsset } from "@/app/lib/cloudinaryUpload";
import {
  HOME_HOW_TAG,
  MONTHS_SHORT,
  type ChartPeriod,
  type ChartPoint,
  type Lang,
  type Publication,
  type ReportItem,
  type SocialLinkDetail,
  type TravelService,
} from "./types";

const ADMIN_COUNTRY_CODE_MAP: Record<string, string> = {
  argentina: "ar",
  brasil: "br",
  brazil: "br",
  chile: "cl",
  uruguay: "uy",
  paraguay: "py",
  bolivia: "bo",
  peru: "pe",
  colombia: "co",
  mexico: "mx",
  espana: "es",
  spain: "es",
  italia: "it",
  italy: "it",
  portugal: "pt",
  francia: "fr",
  france: "fr",
  alemania: "de",
  germany: "de",
  canada: "ca",
  "estados unidos": "us",
  "united states": "us",
  usa: "us",
  "reino unido": "gb",
  "united kingdom": "gb",
  uk: "gb",
  australia: "au",
  "nueva zelanda": "nz",
  "new zealand": "nz",
  ecuador: "ec",
  venezuela: "ve",
  "costa rica": "cr",
  panama: "pa",
  guatemala: "gt",
  cuba: "cu",
  "republica dominicana": "do",
  "dominican republic": "do",
  japon: "jp",
  japan: "jp",
  china: "cn",
  suiza: "ch",
  switzerland: "ch",
  "paises bajos": "nl",
  netherlands: "nl",
  holanda: "nl",
  belgica: "be",
  belgium: "be",
  irlanda: "ie",
  ireland: "ie",
  austria: "at",
  suecia: "se",
  sweden: "se",
  noruega: "no",
  norway: "no",
  dinamarca: "dk",
  denmark: "dk",
  finlandia: "fi",
  finland: "fi",
  polonia: "pl",
  poland: "pl",
  grecia: "gr",
  greece: "gr",
  turquia: "tr",
  turkey: "tr",
  sudafrica: "za",
  "south africa": "za",
  egipto: "eg",
  egypt: "eg",
  marruecos: "ma",
  morocco: "ma",
  india: "in",
  singapur: "sg",
  singapore: "sg",
  tailandia: "th",
  thailand: "th",
};

export function getCountryFlagUrl(countryName: string): string | null {
  if (!countryName) return null;
  const norm = String(countryName)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
  const code = ADMIN_COUNTRY_CODE_MAP[norm] || (/^[a-z]{2}$/i.test(norm) ? norm.toLowerCase() : null);
  if (!code) return null;
  return `https://flagcdn.com/w40/${code.toLowerCase()}.png`;
}

export async function fileToUploadAsset(file: File) {
  return uploadImageAsset(file, { folder: "admin", maxSizeMB: 0.65, maxWidthOrHeight: 1600 });
}

export function imageAssetToUrl(assetOrUrl: ImageAsset | string | null | undefined) {
  if (!assetOrUrl) return "";
  if (typeof assetOrUrl === "string") return assetOrUrl;
  return String(assetOrUrl.url || assetOrUrl.secureUrl || "");
}

export function isUsableImageUrl(value: string) {
  const url = String(value ?? "").trim();
  if (url.startsWith("data:image/")) return true;
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("res.cloudinary.com")) {
      const parts = parsed.pathname.split("/").filter(Boolean);
      const uploadIndex = parts.indexOf("upload");
      if (uploadIndex >= 0) {
        const afterUpload = parts.slice(uploadIndex + 1);
        return afterUpload.length >= 2;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function isFeedbackReport(item: ReportItem) {
  return String(item.reason ?? "").toLowerCase() === "feedback" || String(item.publicationId ?? "") === "feedback-general";
}

export function parseTravelServiceExtra(service: TravelService): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(service.whatSearching ?? "{}"));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function providerDisplayName(service: TravelService): string {
  const extra = parseTravelServiceExtra(service);
  const candidate = String(extra.name ?? (extra.providerName as string | undefined) ?? (service as any).providerName ?? "").trim();
  if (candidate) return normalizeVisibleText(candidate);
  const email = String(service.email ?? "").trim();
  if (!email) return "Sin nombre";
  return email.split("@")[0] || email;
}

export function providerRootEmail(service: TravelService): string {
  const extra = parseTravelServiceExtra(service);
  return (
    [extra.portalOwnerEmail, extra.ownerEmail, extra.submittedEmail, service.email]
      .map((value) => String(value ?? "").trim().toLowerCase())
      .find((value) => value.includes("@")) ?? ""
  );
}

export function normalizeVisibleText(value: string): string {
  if (/^(?:https?:\/\/|mailto:|tel:|data:|\/)/i.test(value)) return value;
  const raw = cleanAndRepairText(String(value ?? ""));
  if (!raw) return "";
  // Valid Unicode is not a spelling error. Preserve capitals, punctuation and words such as estética.
  if (!/[\uFFFD]|(?:Ã|Â)[\u0080-\u00BF]|â(?:€|[\u0080-\u009F])/.test(raw)) return raw;

  const broken = "(?:[^A-Za-z\\s]{1,120})";
  const noisy = "(?:[^A-Za-z\\s]*[ÃÂâ][^A-Za-z\\s]*){1,120}";
  const contextualRepairs: Array<[RegExp, string]> = [
    [new RegExp(`CATEGOR${broken}AS`, "g"), "CATEGORÍAS"],
    [new RegExp(`CATEGOR${broken}A`, "g"), "CATEGORÍA"],
    [new RegExp(`T${broken}TULO`, "g"), "TÍTULO"],
    [new RegExp(`SUBT${broken}TULO`, "g"), "SUBTÍTULO"],
    [new RegExp(`P${broken}BLICO`, "g"), "PÚBLICO"],
    [new RegExp(`PA${broken}S`, "g"), "PAÍS"],
    [new RegExp(`Categor${broken}as`, "g"), "Categorías"],
    [new RegExp(`Categor${broken}a`, "g"), "Categoría"],
    [new RegExp(`Publicaci${broken}n`, "g"), "Publicación"],
    [new RegExp(`Prestaci${broken}n`, "g"), "Prestación"],
    [new RegExp(`Informaci${broken}n`, "g"), "Información"],
    [new RegExp(`Descripci${broken}n`, "g"), "Descripción"],
    [new RegExp(`categor${broken}as`, "gi"), "categorías"],
    [new RegExp(`categor${broken}a`, "gi"), "categoría"],
    [new RegExp(`subcategor${broken}as`, "gi"), "subcategorías"],
    [new RegExp(`subcategor${broken}a`, "gi"), "subcategoría"],
    [new RegExp(`publicaci${broken}nes`, "gi"), "publicaciones"],
    [new RegExp(`publicaci${broken}n`, "gi"), "publicación"],
    [new RegExp(`prestaci${broken}nes`, "gi"), "prestaciones"],
    [new RegExp(`prestaci${broken}n`, "gi"), "prestación"],
    [new RegExp(`informaci${broken}n`, "gi"), "información"],
    [new RegExp(`descripci${broken}n`, "gi"), "descripción"],
    [new RegExp(`configuraci${broken}n`, "gi"), "configuración"],
    [new RegExp(`navegaci${broken}n`, "gi"), "navegación"],
    [new RegExp(`edici${broken}n`, "gi"), "edición"],
    [new RegExp(`expiraci${broken}n`, "gi"), "expiración"],
    [new RegExp(`valoraci${broken}n`, "gi"), "valoración"],
    [new RegExp(`opci${broken}nes`, "gi"), "opciones"],
    [new RegExp(`opci${broken}n`, "gi"), "opción"],
    [new RegExp(`acci${broken}n`, "gi"), "acción"],
    [new RegExp(`secci${broken}n`, "gi"), "sección"],
    [new RegExp(`selecci${broken}n`, "gi"), "selección"],
    [new RegExp(`t${broken}tulo`, "gi"), "título"],
    [new RegExp(`t${broken}tulos`, "gi"), "títulos"],
    [new RegExp(`subt${broken}tulo`, "gi"), "subtítulo"],
    [new RegExp(`subt${broken}tulos`, "gi"), "subtítulos"],
    [new RegExp(`p${broken}blico`, "gi"), "público"],
    [new RegExp(`pa${broken}s`, "gi"), "país"],
    [new RegExp(`pa${broken}ses`, "gi"), "países"],
    [new RegExp(`a${broken}o`, "gi"), "año"],
    [new RegExp(`a${broken}os`, "gi"), "años"],
    [new RegExp(`d${broken}a`, "gi"), "día"],
    [new RegExp(`d${broken}as`, "gi"), "días"],
    [new RegExp(`m${broken}s`, "gi"), "más"],
    [new RegExp(`m${broken}ltiples`, "gi"), "múltiples"],
    [new RegExp(`aqu${broken}`, "gi"), "aquí"],
    [new RegExp(`todav${broken}a`, "gi"), "todavía"],
    [new RegExp(`tambi${broken}n`, "gi"), "también"],
    [new RegExp(`pod${broken}s`, "gi"), "podés"],
    [new RegExp(`cre${broken}`, "gi"), "creá"],
    [new RegExp(`c${broken}digo`, "gi"), "código"],
    [new RegExp(`c${broken}mo`, "gi"), "cómo"],
    [new RegExp(`p${broken}gina`, "gi"), "página"],
    [new RegExp(`m${broken}nimo`, "gi"), "mínimo"],
    [new RegExp(`m${broken}ximo`, "gi"), "máximo"],
    [new RegExp(`prop${broken}sito`, "gi"), "propósito"],
    [new RegExp(`Seleccion${broken}`, "g"), "Seleccioná"],
    [new RegExp(`seleccion${broken}`, "g"), "seleccioná"],
    [new RegExp(`Eleg${broken}`, "g"), "Elegí"],
    [new RegExp(`eleg${broken}`, "g"), "elegí"],
    [new RegExp(`Complet${broken}`, "g"), "Completá"],
    [new RegExp(`complet${broken}`, "g"), "completá"],
    [new RegExp(`mostrar${broken}`, "gi"), "mostrará"],
    [new RegExp(`num${broken}ricos`, "gi"), "numéricos"],
    [new RegExp(`qu${broken}`, "gi"), "qué"],
    [new RegExp(`quer${broken}s`, "gi"), "querés"],
    [new RegExp(`est${broken}`, "gi"), "está"],
    [new RegExp(`enviar${broken}`, "gi"), "enviará"],
    [new RegExp(`ingres${broken}`, "gi"), "ingresá"],
    [new RegExp(`guard${broken}`, "gi"), "guardá"],
    [new RegExp(`ubicaci${broken}n`, "gi"), "ubicación"],
    [new RegExp(`a${broken}adir`, "gi"), "añadir"],
    [new RegExp(`im${broken}genes`, "gi"), "imágenes"],
    [new RegExp(`imagen${broken}es`, "gi"), "imágenes"],
    [new RegExp(`b${broken}squeda`, "gi"), "búsqueda"],
    [new RegExp(`gu${broken}a`, "gi"), "guía"],
    [new RegExp(`bot${broken}n`, "gi"), "botón"],
    [new RegExp(`acorde${broken}n`, "gi"), "acordeón"],
    [new RegExp(`í?tems`, "gi"), "ítems"],
    [new RegExp(`P${broken}rez`, "g"), "Pérez"],
    [new RegExp(`Acompa${broken}amos`, "g"), "Acompañamos"],
    [new RegExp(`acompa${broken}amos`, "g"), "acompañamos"],
    [new RegExp(`Espa${broken}ol`, "g"), "Español"],
    [new RegExp(`espa${broken}ol`, "g"), "español"],
    [new RegExp(`Ten${broken}s`, "g"), "Tenés"],
    [new RegExp(`ten${broken}s`, "g"), "tenés"],
    [new RegExp(`Est${broken}s`, "g"), "Estás"],
    [new RegExp(`est${broken}s`, "g"), "estás"],
    [new RegExp(`M${broken}nimo`, "g"), "Mínimo"],
    [new RegExp(`m${broken}nimo`, "g"), "mínimo"],
    [new RegExp(`M${broken}ximo`, "g"), "Máximo"],
    [new RegExp(`m${broken}ximo`, "g"), "máximo"],
  ];
  const noisyContextualRepairs: Array<[RegExp, string]> = [
    [new RegExp(`categor${noisy}as`, "gi"), "categorías"],
    [new RegExp(`categor${noisy}a`, "gi"), "categoría"],
    [new RegExp(`subcategor${noisy}as`, "gi"), "subcategorías"],
    [new RegExp(`subcategor${noisy}a`, "gi"), "subcategoría"],
    [new RegExp(`publicaci${noisy}nes`, "gi"), "publicaciones"],
    [new RegExp(`publicaci${noisy}n`, "gi"), "publicación"],
    [new RegExp(`prestaci${noisy}nes`, "gi"), "prestaciones"],
    [new RegExp(`prestaci${noisy}n`, "gi"), "prestación"],
    [new RegExp(`informaci${noisy}n`, "gi"), "información"],
    [new RegExp(`descripci${noisy}n`, "gi"), "descripción"],
    [new RegExp(`configuraci${noisy}n`, "gi"), "configuración"],
    [new RegExp(`edici${noisy}n`, "gi"), "edición"],
    [new RegExp(`expiraci${noisy}n`, "gi"), "expiración"],
    [new RegExp(`valoraci${noisy}n`, "gi"), "valoración"],
    [new RegExp(`opci${noisy}nes`, "gi"), "opciones"],
    [new RegExp(`opci${noisy}n`, "gi"), "opción"],
    [new RegExp(`acci${noisy}n`, "gi"), "acción"],
    [new RegExp(`selecci${noisy}n`, "gi"), "selección"],
    [new RegExp(`ubicaci${noisy}n`, "gi"), "ubicación"],
    [new RegExp(`t${noisy}tulo`, "gi"), "título"],
    [new RegExp(`subt${noisy}tulo`, "gi"), "subtítulo"],
    [new RegExp(`p${noisy}blico`, "gi"), "público"],
    [new RegExp(`pa${noisy}ses`, "gi"), "países"],
    [new RegExp(`pa${noisy}s`, "gi"), "país"],
    [new RegExp(`a${noisy}os`, "gi"), "años"],
    [new RegExp(`a${noisy}o`, "gi"), "año"],
    [new RegExp(`d${noisy}as`, "gi"), "días"],
    [new RegExp(`d${noisy}a`, "gi"), "día"],
    [new RegExp(`m${noisy}s`, "gi"), "más"],
    [new RegExp(`m${noisy}ltiples`, "gi"), "múltiples"],
    [new RegExp(`b${noisy}squeda`, "gi"), "búsqueda"],
    [new RegExp(`gu${noisy}a`, "gi"), "guía"],
    [new RegExp(`bot${noisy}n`, "gi"), "botón"],
    [new RegExp(`c${noisy}mo`, "gi"), "cómo"],
    [new RegExp(`p${noisy}gina`, "gi"), "página"],
    [new RegExp(`acorde${noisy}n`, "gi"), "acordeón"],
    [new RegExp(`im${noisy}genes`, "gi"), "imágenes"],
    [new RegExp(`a${noisy}adir`, "gi"), "añadir"],
    [new RegExp(`tambi${noisy}n`, "gi"), "también"],
    [new RegExp(`todav${noisy}a`, "gi"), "todavía"],
    [new RegExp(`pod${noisy}s`, "gi"), "podés"],
    [new RegExp(`num${noisy}ricos`, "gi"), "numéricos"],
    [new RegExp(`qu${noisy}`, "gi"), "qué"],
    [new RegExp(`quer${noisy}s`, "gi"), "querés"],
    [new RegExp(`est${noisy}`, "gi"), "está"],
    [new RegExp(`enviar${noisy}`, "gi"), "enviará"],
    [new RegExp(`ingres${noisy}`, "gi"), "ingresá"],
    [new RegExp(`guard${noisy}`, "gi"), "guardá"],
    [new RegExp(`seleccion${noisy}`, "gi"), "seleccioná"],
    [new RegExp(`eleg${noisy}`, "gi"), "elegí"],
    [new RegExp(`complet${noisy}`, "gi"), "completá"],
    [new RegExp(`mostrar${noisy}`, "gi"), "mostrará"],
    [new RegExp(`Espa${noisy}ol`, "g"), "Español"],
    [new RegExp(`espa${noisy}ol`, "g"), "español"],
    [new RegExp(`P${noisy}rez`, "g"), "Pérez"],
    [new RegExp(`Acompa${noisy}amos`, "g"), "Acompañamos"],
    [new RegExp(`acompa${noisy}amos`, "g"), "acompañamos"],
  ];

  let normalized = raw
    .replace(/ÃƒÂ¡/g, "á")
    .replace(/ÃƒÂ©/g, "é")
    .replace(/ÃƒÂ­/g, "í")
    .replace(/ÃƒÂ³/g, "ó")
    .replace(/ÃƒÂº/g, "ú")
    .replace(/ÃƒÂ±/g, "ñ")
    .replace(/ÃƒÂ¼/g, "ü")
    .replace(/ÃƒÂ /g, "Á")
    .replace(/ÃƒÂ‰/g, "É")
    .replace(/ÃƒÂ /g, "Í")
    .replace(/ÃƒÂ“/g, "Ó")
    .replace(/ÃƒÂš/g, "Ú")
    .replace(/ÃƒÂ‘/g, "Ñ")
    .replace(/Ã¡/g, "á")
    .replace(/Ã©/g, "é")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ãº/g, "ú")
    .replace(/Ã±/g, "ñ")
    .replace(/Ã¼/g, "ü")
    .replace(/Ã /g, "Á")
    .replace(/Ã‰/g, "É")
    .replace(/Ã /g, "Í")
    .replace(/Ã“/g, "Ó")
    .replace(/Ãš/g, "Ú")
    .replace(/Ã‘/g, "Ñ")
    .replace(/Â¿/g, "¿")
    .replace(/Â¡/g, "¡")
    .replace(/â†’/g, "→")
    .replace(/â€”/g, "—")
    .replace(/â€“/g, "–")
    .replace(/â€œ/g, "“")
    .replace(/â€ /g, "”")
    .replace(/â€˜/g, "‘")
    .replace(/â€™/g, "’");

  for (const [pattern, replacement] of contextualRepairs) {
    normalized = normalized.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of noisyContextualRepairs) {
    normalized = normalized.replace(pattern, replacement);
  }

  normalized = normalized
    .replace(/\uFFFD/g, "")
    .replace(/ÃƒÆ’Ã‚Â¯Ãƒâ€šÃ‚Â¿Ãƒâ€šÃ‚Â½/g, "")
    .replace(/ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â/g, "")
    .replace(/(?:en\s+el\s+)(?:[áàâa]{1,6}\s*)+mbito/gi, "en el ámbito")
    .replace(/(?:no\s+)(?:[áàâa]{1,6}\s*)+mbito/gi, "no âmbito")
    .replace(/(?:[áàâa]{2,}|àà+|ââ+)\s*mbito/gi, "ámbito")
    .replace(/(^|[\s,.:;("¿¡])[àâ]mbito(?=$|[\s,.:;)"?!])/gi, "$1ámbito")
    .replace(/publicaciónes/gi, "publicaciones")
    .replace(/prestaciónes/gi, "prestaciones")
    .replace(/opciónes/gi, "opciones")
    .replace(/selecciónes/gi, "selecciones");

  return normalized.replace(/\s+/g, " ").trim();
}

export function normalizeAdminDomTree(root: HTMLElement) {
  const normalizeIfNeeded = (value: string) => {
    if (!/[ÃÂâÆƒ€]/.test(value)) return value;
    return normalizeVisibleText(value);
  };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let currentNode = walker.nextNode();

  while (currentNode) {
    const textNode = currentNode as Text;
    const parent = textNode.parentElement;
    const rawValue = textNode.nodeValue ?? "";

    if (parent && !["SCRIPT", "STYLE"].includes(parent.tagName)) {
      const nextValue = normalizeIfNeeded(rawValue);
      if (nextValue !== rawValue) {
        textNode.nodeValue = nextValue;
      }
    }

    currentNode = walker.nextNode();
  }

  root.querySelectorAll<HTMLElement>("*").forEach((element) => {
    ["placeholder", "data-placeholder", "title", "aria-label", "alt"].forEach((attr) => {
      const attrValue = element.getAttribute(attr);
      if (!attrValue) return;
      const nextValue = normalizeIfNeeded(attrValue);
      if (nextValue !== attrValue) {
        element.setAttribute(attr, nextValue);
      }
    });

    if (element instanceof HTMLInputElement && ["button", "submit", "reset"].includes(element.type)) {
      const nextValue = normalizeIfNeeded(element.value);
      if (nextValue !== element.value) {
        element.value = nextValue;
      }
    }
  });
}

export function serviceEffectiveStatus(service: TravelService): string {
  const extra = parseTravelServiceExtra(service);
  const isPromoFree = Boolean(
    extra?.isFreePromo === true ||
      extra?.discountedPlanAmount === 0 ||
      (extra?.promoMeta &&
        typeof extra.promoMeta === "object" &&
        ((extra.promoMeta as any).discountPercent === 100 || (extra.promoMeta as any).customPrice === 0)),
  );
  const raw = String(service.status ?? service.whatStop ?? "").trim().toLowerCase();
  if (["approved", "active", "activo"].includes(raw)) return "aprobado";
  if (raw === "rejected") return "rechazado";
  if (raw === "needs_info") return "falta info";
  if (raw === "pendiente_pago" && (isPromoFree || extra?.paymentStatus === "paid")) return "pendiente";
  if (["pending", ""].includes(raw)) return "pendiente";
  return raw || "pendiente";
}

export function isReviewableTravelService(service: TravelService, extra?: Record<string, unknown>): boolean {
  const currentStatus = serviceEffectiveStatus(service);
  const wasResubmitted = String(extra?.resubmittedAt ?? "").trim().length > 0;
  const paymentStatus = String(extra?.paymentStatus ?? extra?.paymentReturnStatus ?? "").trim().toLowerCase();
  const isPromoFree = Boolean(
    extra?.isFreePromo === true ||
      extra?.discountedPlanAmount === 0 ||
      (extra?.promoMeta &&
        typeof extra.promoMeta === "object" &&
        ((extra.promoMeta as any).discountPercent === 100 || (extra.promoMeta as any).customPrice === 0)),
  );
  const paymentReadyForAdminReview =
    isPromoFree ||
    extra?.paymentReadyForAdminReview === true ||
    ["paid", "approved", "completed", "success", "ok"].includes(paymentStatus);
  return (
    currentStatus === "pendiente" ||
    currentStatus === "pending_review" ||
    currentStatus === "pendiente_revision" ||
    currentStatus === "pendiente_pago" ||
    (currentStatus === "pendiente_pago" && paymentReadyForAdminReview) ||
    (currentStatus === "falta info" && wasResubmitted)
  );
}

export function isPublicationLinkedReviewRequest(extra?: Record<string, unknown>): boolean {
  const requestKind = String(extra?.requestKind ?? "").trim().toLowerCase();
  return (
    requestKind === "edit_publication" ||
    requestKind === "renew_free" ||
    requestKind === "renew_featured_120d" ||
    requestKind === "renew_featured_monthly" ||
    requestKind === "upgrade_featured_120d" ||
    requestKind === "upgrade_featured_monthly"
  );
}

export function travelServiceActivityTime(service: TravelService): number {
  const extra = parseTravelServiceExtra(service);
  const candidates = [extra.resubmittedAt, extra.statusUpdatedAt, service.updatedAt, service.createdAt];
  for (const candidate of candidates) {
    const value = String(candidate ?? "").trim();
    if (!value) continue;
    const time = new Date(value).getTime();
    if (!Number.isNaN(time)) return time;
  }
  return 0;
}

export function normalizeLifecycleStatus(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function isActiveServiceLifecycle(status: unknown) {
  const normalized = normalizeLifecycleStatus(status);
  return ["aprobado", "active", "activo"].includes(normalized);
}

export function isPaidPublication(p: Publication | null | undefined): boolean {
  if (!p) return false;
  const fields = (p.fields && typeof p.fields === "object" ? p.fields : {}) as Record<string, any>;

  if (fields.isPaid === true || fields.isPaid === "true" || fields.isPaid === 1 || fields.isPaid === "1") return true;
  if (fields.billingType === "paga" || fields.billingType === "paid") return true;
  if (fields.isPaid === false || fields.isPaid === "false" || fields.billingType === "gratis" || fields.billingType === "free")
    return false;

  const payments = (p as any).payments;
  if (
    Array.isArray(payments) &&
    payments.some((pm: any) => {
      const st = String(pm?.status ?? "").toLowerCase();
      return st === "paid" || st === "completed";
    })
  ) {
    return true;
  }

  const plan = String(fields.publicationPlan ?? fields.requestedPlan ?? fields.planType ?? "").toLowerCase();
  if (["featured", "featured_120d", "monthly", "featured_monthly"].some((pl) => plan.includes(pl))) {
    return true;
  }

  return false;
}

export function booleanLike(value: unknown) {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "si", "sí", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off", ""].includes(normalized)) return false;
  }
  return Boolean(value);
}

export function isActivePublicationLifecycle(status: unknown) {
  const normalized = normalizeLifecycleStatus(status);
  return ["active", "activo", "published", "publicado"].includes(normalized);
}

export function readValidStoredAiApiKey(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = (window.localStorage.getItem("tgn_ai_custom_api_key") || "").trim();
    if (!raw) return undefined;
    if (/^AIza[0-9A-Za-z_-]{20,}$/.test(raw) || /^sk-(?:proj-)?[0-9A-Za-z_-]{20,}$/.test(raw)) {
      return raw;
    }
    window.localStorage.removeItem("tgn_ai_custom_api_key");
  } catch {}
  return undefined;
}

export function receivingModeLabel(mode: unknown): string {
  const normalized = String(mode ?? "").trim().toLowerCase();
  if (normalized === "except") return "Recibe a todos excepto";
  if (normalized === "only") return "Recibe solo lo seleccionado";
  return "Recibe viajeros de todos los países";
}

export function normalizeProviderPlanLabel(value: unknown, extra?: any): string {
  const raw = String(value ?? "").trim();
  const lower = raw.toLowerCase();

  const duration = Number(extra?.planDurationDays ?? extra?.promoMeta?.durationDays ?? extra?.durationDays ?? 0);

  const matchDays = raw.match(/(\d+)\s*(días|dias|d)/i);
  if (matchDays && matchDays[1]) {
    const d = Number(matchDays[1]);
    if (d > 0) {
      if (lower.includes("mensual") || lower.includes("monthly")) return "Plan mensual";
      if (lower.includes("gratis") || lower.includes("free")) return `Gratis ${d} días`;
      return `Destacado ${d} días`;
    }
  }

  if (lower === "featured_monthly" || lower === "monthly" || lower === "plan mensual") return "Plan mensual";

  if (lower.includes("featured") || lower.includes("destacado") || lower.includes("120d")) {
    if (duration > 0) return `Destacado ${duration} días`;
    return "Destacado 120 días";
  }

  if (duration > 0) return `Gratis ${duration} días`;
  if (raw && !lower.includes("featured_") && !lower.includes("basic_")) return raw;
  return "Gratis 60 días";
}

export function linkedPublicationPlanLabel(publication: Publication): string {
  const fields = (publication.fields && typeof publication.fields === "object" ? publication.fields : {}) as Record<
    string,
    unknown
  >;
  const explicitPlan = fields.publicationPlan ?? fields.requestedPlan ?? fields.planType;
  if (String(explicitPlan ?? "").trim()) return normalizeProviderPlanLabel(explicitPlan, fields);
  const duration = Number(fields.planDurationDays ?? fields.durationDays ?? 0);
  if (publication.featured) return duration > 0 ? `Destacado ${duration} días` : "Destacado 120 días";
  return duration > 0 ? `Gratis ${duration} días` : "Gratis 60 días";
}

export function paymentStatusLabel(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "paid") return "Aceptado";
  if (normalized === "processing") return "En proceso";
  if (normalized === "pending") return "Pendiente";
  if (normalized === "failed") return "Rechazado";
  if (normalized === "cancelled") return "Cancelado";
  return String(value ?? "-") || "-";
}

export function paymentStatusClasses(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "paid") return "bg-emerald-100 text-emerald-700";
  if (normalized === "processing") return "bg-amber-100 text-amber-700";
  if (normalized === "pending") return "bg-sky-100 text-sky-700";
  if (normalized === "failed" || normalized === "cancelled") return "bg-rose-100 text-rose-700";
  return "bg-slate-100 text-slate-700";
}

export function isRejectedPaymentStatus(status: unknown) {
  const s = String(status ?? "").trim().toLowerCase();
  return s === "failed" || s === "cancelled" || s === "rejected";
}

export function readRefundSnapshot(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "-";
  const source = raw as Record<string, unknown>;
  const direct = String(source.refundStatus ?? source.refund_status ?? source.refunded ?? "").trim();
  if (direct) return direct;
  const providerRaw = source.providerRaw;
  if (providerRaw && typeof providerRaw === "object") {
    const nested = providerRaw as Record<string, unknown>;
    const nestedValue = String(nested.refundStatus ?? nested.refund_status ?? nested.refunded ?? "").trim();
    if (nestedValue) return nestedValue;
  }
  return "-";
}

export function parseRefundSnapshot(raw: unknown) {
  if (!raw || typeof raw !== "object") return {} as Record<string, unknown>;
  return raw as Record<string, unknown>;
}

export function refundStatusLabel(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "refund_requested") return "Solicitado";
  if (normalized === "refund_reviewing") return "En revisión";
  if (normalized === "refund_rejected") return "Rechazado";
  if (normalized === "refund_processing") return "Procesando";
  if (normalized === "refunded") return "Reembolsado";
  if (normalized === "refund_failed") return "Fallido";
  return String(value ?? "-") || "-";
}

export function paymentConfirmedForRefund(value: unknown) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return ["paid", "approved", "completed", "success"].includes(normalized);
}

export function providerRequestKindDisplayLabel(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "renew_free") return "Renovacion gratis";
  if (normalized === "renew_featured_120d") return "Renovacion destacado 120 dias";
  if (normalized === "renew_featured_monthly") return "Renovacion plan mensual";
  if (normalized === "upgrade_featured_120d") return "Cambio de publicacion gratis a destacado";
  if (normalized === "upgrade_featured_monthly") return "Cambio de publicacion gratis a plan mensual";
  if (normalized === "downgrade_free") return "Volver a gratis";
  if (normalized === "edit_publication") return "Edicion de publicacion";
  return "Nueva publicacion";
}

export function providerRequestKindLabel(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "renew_free") return "Renovación gratis";
  if (normalized === "renew_featured_120d") return "Renovación destacado 120 días";
  if (normalized === "renew_featured_monthly") return "Renovación plan mensual";
  if (normalized === "upgrade_featured_120d") return "Upgrade a destacado 120 días";
  if (normalized === "upgrade_featured_monthly") return "Upgrade a plan mensual";
  if (normalized === "downgrade_free") return "Volver a gratis";
  if (normalized === "edit_publication") return "Edición de publicación";
  return "Nueva publicación";
}

export function parseProviderLinks(raw: string): { website: string; socialLinks: SocialLinkDetail[] } {
  const cleaned = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return { website: "", socialLinks: [] };

  const normalizeUrl = (value: string) => {
    const token = value.trim().replace(/^\/+|\/+$/g, "");
    if (!token) return "";
    if (/^https?:\/\//i.test(token) || /^mailto:/i.test(token) || /^tel:/i.test(token)) return token;
    if (token.includes("@") && !token.includes(" ")) return `mailto:${token}`;
    if (/^\+?\d[\d\s().-]{6,}\d$/.test(token)) return `tel:${token.replace(/[^\d+]/g, "")}`;
    return `https://${token}`;
  };

  const detectKind = (url: string) => {
    const normalized = url.toLowerCase();
    if (normalized.startsWith("tel:") || /^\+?\d[\d\s().-]{6,}\d$/.test(normalized)) return "phone";
    if (normalized.includes("instagram.")) return "instagram";
    if (normalized.includes("facebook.")) return "facebook";
    if (normalized.includes("tiktok.")) return "tiktok";
    if (normalized.includes("youtube.") || normalized.includes("youtu.be")) return "youtube";
    if (normalized.includes("linkedin.")) return "linkedin";
    if (normalized.includes("wa.me") || normalized.includes("whatsapp.")) return "whatsapp";
    if (normalized.startsWith("mailto:")) return "email";
    return "web";
  };

  const tokens = cleaned
    .split(/[\n,;|]+/)
    .flatMap((part) => part.split(/\s{2,}|\s+\/+\s+/))
    .map((part) => part.trim())
    .filter(Boolean);

  const normalizedTokens = Array.from(new Set(tokens.map(normalizeUrl).filter(Boolean)));
  const social = normalizedTokens
    .map((url) => {
      const kind = detectKind(url);
      return {
        kind,
        label:
          kind === "web"
            ? "Web"
            : kind === "phone"
              ? "Teléfono"
              : kind === "whatsapp"
                ? "WhatsApp"
                : kind === "email"
                  ? "Email"
                  : kind.charAt(0).toUpperCase() + kind.slice(1),
        url,
      };
    })
    .filter((entry) => entry.kind !== "web");
  const websiteEntry = normalizedTokens.find((url) => detectKind(url) === "web") ?? "";
  const fallbackWebsite = websiteEntry || normalizedTokens[0] || "";
  return { website: fallbackWebsite, socialLinks: social };
}

export function firstNonEmpty(...values: Array<string | null | undefined>) {
  for (const value of values) {
    const cleaned = normalizeVisibleText(String(value ?? "").trim());
    if (cleaned) return cleaned;
  }
  return "";
}

export function readPublicationAnalytics(publication: Publication) {
  const fields = (publication.fields as Record<string, any> | undefined) ?? {};
  const analytics = fields.analytics ?? {};
  const toNum = (value: unknown) => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const firstMetric = (...values: unknown[]) => {
    for (const value of values) {
      const parsed = toNum(value);
      if (parsed > 0) return parsed;
    }
    return 0;
  };
  return {
    views: firstMetric(analytics.views, analytics.visits, fields.views, fields.visitCount, fields.visits),
    leads: firstMetric(analytics.leads, analytics.leadCount, fields.leads, fields.leadCount, fields.contractCount),
    favorites: firstMetric(analytics.favorites, analytics.favoriteCount, fields.favorites, fields.favoriteCount),
    shares: firstMetric(analytics.shares, analytics.shareCount, fields.shares, fields.shareCount, fields.sharedCount),
  };
}

export function getLangValue(i18n: I18nRecord | null | undefined, lang: Lang, fallback = "") {
  return firstNonEmpty(i18n?.[lang], i18n?.es, fallback);
}

export function setLangText(base: string, i18n: I18nRecord | undefined, lang: Lang, value: string) {
  const next = { ...(i18n ?? { es: base || "" }), [lang]: value };
  if (lang === "es") next.es = value;
  return next;
}

export function firstNonEmptyI18n(i18n?: I18nRecord | null, fallback = "") {
  return firstNonEmpty(i18n?.es, i18n?.en, i18n?.pt, i18n?.it, fallback);
}

export function getLangEditValue(i18n: I18nRecord | null | undefined, lang: Lang, fallback = "") {
  const value = i18n?.[lang];
  if (value !== undefined && value !== null) return String(value);
  return String(fallback ?? "");
}

export function getLangMediaValue(i18n: I18nRecord | null | undefined, lang: Lang, fallback = "") {
  const value = firstNonEmpty(i18n?.[lang], i18n?.es, fallback);
  if (String(value).startsWith("data:image/")) return "";
  return value;
}

export function normalizeCountryText(value: string) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function levenshteinDistance(a: string, b: string) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const rows = b.length + 1;
  const cols = a.length + 1;
  const dp = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) dp[i][0] = i;
  for (let j = 0; j < cols; j += 1) dp[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = b[i - 1] === a[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[rows - 1][cols - 1];
}

export function pointsForLine(
  values: number[],
  width: number,
  height: number,
  maxValue: number,
  padding = { left: 34, right: 10, top: 8, bottom: 24 },
) {
  const usableWidth = Math.max(1, width - padding.left - padding.right);
  const usableHeight = Math.max(1, height - padding.top - padding.bottom);
  const max = Math.max(maxValue, 1);
  return values.map((value, index) => {
    const x = padding.left + (index / Math.max(values.length - 1, 1)) * usableWidth;
    const y = padding.top + (1 - value / max) * usableHeight;
    return { x, y };
  });
}

export function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  const clean = String(value ?? "").trim();
  return clean ? [clean] : [];
}

export function parseDate(value: string | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toDates(values: Array<string | undefined>) {
  return values.map((value) => parseDate(value)).filter(Boolean) as Date[];
}

export function seriesFromDates(aDates: Date[], bDates: Date[] = []) {
  return (period: ChartPeriod, year: number): ChartPoint[] => {
    const currentYear = Math.max(2026, new Date().getFullYear());
    const yearBuckets = Array.from({ length: currentYear - 2026 + 1 }, (_, index) => 2026 + index);
    const base =
      period === "months"
        ? MONTHS_SHORT
        : period === "days"
          ? Array.from({ length: 12 }, (_, index) => String(index + 1))
          : period === "weeks"
            ? Array.from({ length: 12 }, (_, index) => `S${index + 1}`)
            : yearBuckets.map(String);

    const countsA = new Array(base.length).fill(0);
    const countsB = new Array(base.length).fill(0);

    const bucket = (date: Date) => {
      if (period === "years") return yearBuckets.indexOf(date.getFullYear());
      if (date.getFullYear() !== year) return -1;
      if (period === "months") return date.getMonth();
      if (period === "days") return Math.min(11, Math.max(0, date.getDate() - 1));
      const week = Math.floor((date.getDate() - 1) / 3);
      return Math.min(11, Math.max(0, week));
    };

    aDates.forEach((date) => {
      const index = bucket(date);
      if (index >= 0) countsA[index] += 1;
    });
    bDates.forEach((date) => {
      const index = bucket(date);
      if (index >= 0) countsB[index] += 1;
    });

    return base.map((label, index) => ({ label, a: countsA[index], b: bDates.length ? countsB[index] : undefined }));
  };
}

export function isCurrentMonthDate(value?: string | null) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  return date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
}

export function isItemExpiredNow(item?: Publication | null) {
  if (!item?.expiration) return false;
  const expTime = new Date(item.expiration).getTime();
  return !Number.isNaN(expTime) && expTime < Date.now();
}

export function isHomeHowPublication(item?: Publication | null) {
  return (
    String(item?.category ?? "").trim().toLowerCase() === HOME_HOW_TAG ||
    String(item?.primaryGroupKey ?? "").trim().toLowerCase() === HOME_HOW_TAG
  );
}

export function isPrestacionRecord(item?: Publication | null) {
  return String(item?.primaryGroupKey ?? "").trim().toLowerCase() === "prestacion";
}

export function isOfferPublication(item?: Publication | null) {
  return !isHomeHowPublication(item) && !isPrestacionRecord(item);
}

export function isFeaturedPublication(p: Publication | null | undefined): boolean {
  if (!p) return false;
  if (p.featured === true || (p as any).featured === "true" || (p as any).featured === 1 || (p as any).featured === "1")
    return true;
  const f = (p.fields as any)?.featured;
  if (f === true || f === "true" || f === 1 || f === "1") return true;
  const plan = String((p.fields as any)?.publicationPlan ?? (p as any).publicationPlan ?? "").toLowerCase();
  if (plan.includes("featured") || plan.includes("destacad")) return true;
  return false;
}

export function isPartnerPublication(p: Publication | null | undefined): boolean {
  if (!p) return false;
  const partnerVal = (p.fields as any)?.partner ?? (p as any)?.partner;
  if (partnerVal === true || partnerVal === "true" || partnerVal === 1 || partnerVal === "1") return true;
  const partnerStatus = String((p.fields as any)?.partnerStatus ?? (p as any)?.partnerStatus ?? "").toLowerCase();
  if (partnerStatus === "approved" || partnerStatus === "active" || partnerStatus === "partner") return true;
  return false;
}

export function publicationTypeLabel(item: Publication) {
  return item.primaryGroupKey === "prestacion" ? "Prestación" : "Publicación";
}

export function publicationTypeColors(item: Publication) {
  return item.primaryGroupKey === "prestacion"
    ? "bg-teal-100 text-teal-700 border-teal-200"
    : "bg-indigo-100 text-indigo-700 border-indigo-200";
}

export function publicationLanguages(item: Publication) {
  if (Array.isArray(item.availableLanguages)) {
    return item.availableLanguages;
  }
  const langs = new Set<string>();
  const i18n = [item.titleI18n, item.descriptionI18n];
  i18n.forEach((record) => {
    if (!record) return;
    Object.entries(record).forEach(([lang, value]) => {
      if (String(value ?? "").trim()) langs.add(lang.toUpperCase());
    });
  });
  if (item.contentLanguage) langs.add(String(item.contentLanguage).toUpperCase());
  return Array.from(langs);
}

export function statusLabel(value: string) {
  if (value === "active") return "Activo";
  if (value === "draft") return "Borrador";
  if (value === "paused") return "Pausado";
  if (value === "hidden") return "Oculto";
  if (value === "rejected") return "Rechazado";
  if (value === "needs_info") return "Falta info";
  return value || "Sin estado";
}

export function normalizeBlockKey(input: string) {
  const clean = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
  if (["precio", "price", "preco", "prezzo"].includes(clean)) return "price";
  return clean;
}

export function slugifyFilterValue(input: string) {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export function normalizeComparable(input: string) {
  return String(input ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function normalizeTaxonomyTypeAlias(input: string) {
  const normalized = normalizeComparable(input);
  if (["voluntariado", "voluntario", "voluntariados", "destino", "destinos"].includes(normalized)) return "categoria";
  return normalized;
}

export function formatAdminTaxonomyTypeLabel(input: string) {
  const normalized = normalizeTaxonomyTypeAlias(input);
  if (normalized === "categoria") return "Categoría";
  if (normalized === "prestacion") return "Prestaciones";
  if (normalized === "actividad") return "Actividades";
  if (normalized === "tipos") return "Tipos";
  if (normalized === "modalidad") return "Modalidades";
  if (normalized === "idiomas") return "Idiomas";
  if (normalized === "precio") return "Precio";
  if (normalized === "oferente") return "Oferente";
  if (normalized === "demandante") return "Demandante";
  if (normalized === "default") return "General";
  if (normalized === "inherit") return "Heredado";
  return normalizeVisibleText(String(input ?? "").trim() || "Categoría");
}

export function formatAdminBlockLabel(label: string, taxonomyType: string) {
  const cleanLabel = normalizeVisibleText(String(label ?? "").trim());
  const normalizedLabel = normalizeComparable(cleanLabel);
  const normalizedTaxonomy = normalizeTaxonomyTypeAlias(taxonomyType);
  if (
    normalizedLabel === "categoria" ||
    normalizedLabel === "categorias" ||
    (normalizedTaxonomy === "categoria" &&
      ["voluntariado", "voluntariados", "destino", "destinos", "tipo de proyecto", "tipos de proyecto"].includes(
        normalizedLabel,
      ))
  ) {
    return "Categoría";
  }
  return cleanLabel || formatAdminTaxonomyTypeLabel(taxonomyType);
}

export function detailStatusBadgeClass(value: string) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized.includes("aprob")) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (normalized.includes("rechaz")) return "border-rose-200 bg-rose-50 text-rose-700";
  if (normalized.includes("falta") || normalized.includes("info") || normalized.includes("reenvi")) {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  return "border-sky-200 bg-sky-50 text-sky-700";
}


// Read-only view of validated provider answers; keep the original submission distinct
// from editable publication text and do not expose arbitrary request metadata.
export function providerSubmissionDetailRows(extra: Record<string, unknown> | null | undefined): {label:string;value:string}[] {
  const data=extra??{};
  const rows:{label:string;value:string}[]=[];
  const add=(label:string,value:unknown)=>{
    const text=typeof value==="string"?value.trim():Array.isArray(value)?normalizeStringArray(value).join(" · "):"";
    if(text)rows.push({label,value:text});
  };
  add("Filtros seleccionados",data.filterSelections);
  add("Prestaciones incluidas",data.prestaciones);
  add("Prestaciones excluidas",data.excludedPrestaciones);
  add("Fecha de inicio",data.startDate);
  add("Requisitos",data.requirements);
  add("Disponibilidad y duración",data.availability);
  add("Sobre la organización",data.providerDescription);
  add("Año de inicio de actividad",data.providerStartYear);
  add("Países clave",data.keyCountries);
  add("Orientación para el viaje",data.travelOrientation);
  add("Mapa del destino",data.destinationMapUrl);
  add("Mapa de la sede principal",data.headquarterMapUrl);
  if(Array.isArray(data.venues)){
    data.venues.forEach((raw,index)=>{
      if(!raw||typeof raw!=="object")return;
      const venue=raw as Record<string,unknown>;
      add(index===0?"Sede principal":"Sede adicional "+index,[venue.city,venue.country,venue.mapUrl].filter(v=>typeof v==="string"&&v.trim()).join(" · "));
    });
  }
  if(Array.isArray(data.socialLinksDetailed)){
    for(const raw of data.socialLinksDetailed){
      if(!raw||typeof raw!=="object")continue;
      const link=raw as Record<string,unknown>;
      add("Contacto · "+String(link.label||link.kind||"Web"),link.url);
    }
  }
  if(Array.isArray(data.conditionalDetails)){
    for(const raw of data.conditionalDetails){
      if(!raw||typeof raw!=="object")continue;
      const answer=raw as Record<string,unknown>;
      const question=providerQuestions.find(q=>q.id===answer.question)?.titles.es||"Respuesta adicional";
      add([question,answer.category,answer.label].filter(v=>typeof v==="string"&&v.trim()).join(" · "),answer.value);
    }
  }
  return rows;
}
