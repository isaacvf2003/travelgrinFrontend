"use client";

import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpRight, Building2, ChevronDown, ChevronRight, FileText, ImageIcon, Languages, MapPinned, MessageSquareMore, Plus, RotateCw, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import { unpackPublicationList } from "@/app/lib/publicationListMedia";
import { formatPublicationCode } from "@/app/lib/publicationCode";
import { cleanAndRepairText } from "@/app/lib/encodingUtils";
import { validatePublicationImages, uploadImageToCloudinary, optimizeImageAssetList, uploadImageAsset, uploadRemoteImageAssetToCloudinary, type ImageAsset } from "@/app/lib/cloudinaryUpload";
import CountryMultiSelect from "@/components/CountryMultiSelect";
import RichTextEditor from "@/components/RichTextEditor";
import AiScraperModal, { type ScrapedPublicationDraft } from "@/components/admin/AiScraperModal";
import AiFieldRefineModal, { type RefineFieldType } from "@/components/AiFieldRefineModal";
import { ensurePublicationTranslations, isPublicationMissingTranslations, type TranslatablePublicationFields } from "@/app/lib/publicationTranslationHelper";
import { type AdminSection } from "./AdminControlLayout";

const LANGS = ["es", "en", "pt", "it"] as const;
const IMAGE_FILE_ACCEPT = "image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif,image/avif,image/bmp,image/tiff,image/heic,image/heif";
const PUBLICATIONS_PER_PAGE = 15;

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

function getCountryFlagUrl(countryName: string): string | null {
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

function CountryFlagIcon({ country, className = "h-3.5 w-5 rounded-[2px] object-cover shrink-0 shadow-xs" }: { country: string; className?: string }) {
  const flagUrl = getCountryFlagUrl(country);
  if (!flagUrl) {
    return <span className="text-xs shrink-0">🌍</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={flagUrl}
      alt={country}
      className={className}
      loading="lazy"
    />
  );
}

async function fileToUploadAsset(file: File) {
  return uploadImageAsset(file, { folder: "admin", maxSizeMB: 0.65, maxWidthOrHeight: 1600 });
}

function imageAssetToUrl(assetOrUrl: ImageAsset | string | null | undefined) {
  if (!assetOrUrl) return "";
  if (typeof assetOrUrl === "string") return assetOrUrl;
  return String(assetOrUrl.url || assetOrUrl.secureUrl || "");
}

function isUsableImageUrl(value: string) {
  const url = String(value ?? "").trim();
  if (url.startsWith("data:image/")) return true;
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

type Lang = (typeof LANGS)[number];

type Category = {
  id: string;
  description: string;
  descriptionI18n?: I18nRecord | null;
  iconImageUrl?: string | null;
  cardImageUrl?: string | null;
  taxonomyType: string;
  blockId?: string | null;
  parentId?: string | null;
  order?: number;
  isPublicVisible?: boolean;
  isPrimaryCategory?: boolean;
  visibleInCard?: boolean;
};

type FilterOption = {
  id: string;
  groupId: string;
  value: string;
  label: string;
  labelI18n?: I18nRecord | null;
  parentId?: string | null;
  order?: number | null;
};

type FilterGroup = {
  id: string;
  key: string;
  label: string;
  labelI18n?: I18nRecord | null;
  imageUrl?: string | null;
  taxonomyType?: string | null;
  isProfileBlock?: boolean | null;
  isPublicVisible?: boolean | null;
  visibleInCard?: boolean;
  type: "multi" | "single" | "range";
  order?: number | null;
  options: FilterOption[];
};

type PublicationFilterOption = {
  filterOptionId: string;
  filterOption: FilterOption;
};
type ReportItem = {
  id: string;
  publicationId: string;
  publicationTitle?: string | null;
  reason?: string | null;
  details?: string | null;
  fullName?: string | null;
  contact?: string | null;
  email?: string | null;
  createdAt?: string;
};

function isFeedbackReport(item: ReportItem) {
  return String(item.reason ?? "").toLowerCase() === "feedback" || String(item.publicationId ?? "") === "feedback-general";
}

type PromoCodeItem = {
  id: string;
  code: string;
  discountPercent: number;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  scope?: "all" | "partners";
  durationDays?: number | null;
  customPrice?: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type FeaturedPlanPriceItem = {
  id: string;
  country: string | null;
  planType: "featured_120d" | "featured_alternate" | "featured_monthly";
  currency: "ARS" | "USD";
  amount: number;
  providerMode?: "api" | null;
  providerResourceId?: string | null;
  providerCheckoutUrl?: string | null;
  providerRaw?: unknown | null;
  durationDays?: number;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type DlocalSubscriptionPlanItem = {
  id: string;
  featuredPlanPriceId: string | null;
  country: string | null;
  currency: "ARS" | "USD";
  name: string;
  description: string | null;
  amount: number;
  frequencyType: "MONTHLY";
  frequencyValue: number;
  dayOfMonth: number | null;
  maxPeriods: number | null;
  successUrl: string | null;
  backUrl: string | null;
  errorUrl: string | null;
  notificationUrl: string | null;
  manualSubscribeUrl: string | null;
  providerMode: "api" | "manual";
  dlocalPlanId: string | null;
  planToken: string | null;
  subscribeUrl: string | null;
  providerRaw?: unknown | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

type TravelServicePaymentItem = {
  id: string;
  serviceId: string;
  payerEmail: string | null;
  provider: string;
  paymentType: "one_time" | "monthly";
  planType: "featured_120d" | "featured_monthly";
  requestedPlan?: string | null;
  currency: string | null;
  amount: number | null;
  promoCode: string | null;
  externalReference: string | null;
  providerPaymentId: string | null;
  checkoutUrl: string | null;
  status: "pending" | "processing" | "paid" | "failed" | "cancelled";
  returnStatus: string | null;
  raw?: unknown | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type DashboardServiceHistory = {
  sourceId: string;
  taxonomyType: string;
  lifecycleStatus: string;
  isDeleted: boolean;
  country?: string;
  destinationCountry?: string;
  headquarterCountry?: string;
  publicationPlan?: string;
  categories?: string[];
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string;
};

type DashboardPublicationHistory = {
  sourceId: string;
  status: string;
  isDeleted: boolean;
  featured: boolean;
  price?: string;
  country?: string;
  headquarterCountry?: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string;
};

type DashboardPassportSelection = {
  id: string;
  country: string;
  source?: string;
  createdAt?: string;
};

type DashboardDestinationSearch = {
  id: string;
  passportCountry?: string;
  destinationCountry: string;
  category?: string;
  source?: string;
  createdAt?: string;
};

type Publication = {
  id: string;
  codeNumber?: number | null;
  title: string;
  titleI18n?: I18nRecord | null;
  description: string;
  descriptionI18n?: I18nRecord | null;
  status: string;
  featured: boolean;

  category?: string | null;
  categoryI18n?: I18nRecord | null;
  subcategory?: string | null;
  subcategoryI18n?: I18nRecord | null;
  primaryGroupKey?: string | null;
  contentLanguage?: string | null;
  publisherName?: string | null;

  country?: string | null;
  headquarterCountry?: string | null;
  city?: string | null;

  currency?: string | null;
  price?: string | null;

  languages?: string | null;
  images?: string | null;
  imageAssets?: any;
  providerLogo?: string | null;
  providerLogoAsset?: any;
  website?: string | null;
  socialLinks?: Record<string, string> | null;
  expiration?: string | null;

  fields?: any;
  filterOptions?: PublicationFilterOption[];
  createdAt?: string;
};

type LocationInput = { country: string; city: string; mapUrl: string };
type SocialLinkDetail = { kind: string; label: string; labelI18n?: I18nRecord; url: string };
type PrestacionButton = { label: string; labelI18n?: I18nRecord; url: string; style: "primary" | "secondary"; bgColor?: string; textColor?: string };
type PrestacionResource = {
  title: string;
  titleI18n?: I18nRecord;
  subtitle: string;
  subtitleI18n?: I18nRecord;
  image: string;
  imageI18n?: I18nRecord;
  prestationRef: string;
  checkItems: string[];
  checkItemsI18n?: I18nRecord[];
  buttons: PrestacionButton[];
  colorNoteTitle?: string;
  colorNoteTitleI18n?: I18nRecord;
  colorNoteText?: string;
  colorNoteTextI18n?: I18nRecord;
  colorNoteBgColor?: string;
  colorNoteTextColor?: string;
};
type PrestacionStep = { title: string; titleI18n?: I18nRecord; subtitle: string; subtitleI18n?: I18nRecord; image?: string; imageI18n?: I18nRecord; prestationRef: string };
type PrestacionFaq = { question: string; questionI18n?: I18nRecord; answer: string; answerI18n?: I18nRecord; prestationRef: string };
type PrestacionColorBlock = { title: string; text: string; bgColor: string; textColor: string; prestationRef: string };
type PrestacionHeroInfoBlock = { title: string; titleI18n?: I18nRecord; text: string; textI18n?: I18nRecord; bgColor: string; textColor: string };

const createEmptyPrestacionResource = (): PrestacionResource => ({
  title: "",
  titleI18n: { es: "" },
  subtitle: "",
  subtitleI18n: { es: "" },
  image: "",
  imageI18n: { es: "" },
  prestationRef: "",
  checkItems: [],
  checkItemsI18n: [],
  buttons: [],
  colorNoteTitle: "",
  colorNoteTitleI18n: { es: "" },
  colorNoteText: "",
  colorNoteTextI18n: { es: "" },
  colorNoteBgColor: "#EEF2FF",
  colorNoteTextColor: "#1E3A8A",
});

const createEmptyPrestacionStep = (): PrestacionStep => ({
  title: "",
  titleI18n: { es: "" },
  subtitle: "",
  subtitleI18n: { es: "" },
  image: "",
  imageI18n: { es: "" },
  prestationRef: "",
});

const createEmptyPrestacionFaq = (): PrestacionFaq => ({
  question: "",
  questionI18n: { es: "" },
  answer: "",
  answerI18n: { es: "" },
  prestationRef: "",
});

const createEmptyPrestacionColorBlock = (): PrestacionColorBlock => ({
  title: "",
  text: "",
  bgColor: "#EEF2FF",
  textColor: "#312E81",
  prestationRef: "",
});

const createEmptyPrestacionHeroInfoBlock = (): PrestacionHeroInfoBlock => ({
  title: "",
  titleI18n: { es: "" },
  text: "",
  textI18n: { es: "" },
  bgColor: "#DBEAFE",
  textColor: "#1E3A8A",
});

type TravelService = {
  id: string;
  taxonomyType: string;
  category: string[] | string;
  typeProfile?: string[] | string | null;
  email: string;
  phone?: string | null;
  name?: string | null;
  status?: string | null;
  isOfrezco?: boolean | null;
  isIntermediario?: boolean | null;
  country?: string | null;
  destinationCountry?: string | null;
  city?: string | null;
  headquarterCountry?: string | null;
  whatSearching?: string | null;
  whatStop?: string | null;
  contanos?: string | null;
  website?: string | null;
  activity?: string[] | string | null;
  modality?: string[] | string | null;
  languages?: string[] | string | null;
  passports?: string[] | string | null;
  venues?: Array<{ country?: string; city?: string; address?: string; mapUrl?: string }> | null;
  providerLogo?: string | null;
  professionalLink?: string | null;
  whatsappLink?: string | null;
  travelerContactLink?: string | null;
  price?: string | null;
  currency?: string | null;
  priceByCurrency?: Array<{ currency?: string; amount?: string }> | null;
  publicationPlan?: string | null;
  images?: string[] | null;
  createdAt?: string;
  updatedAt?: string;
};

function parseTravelServiceExtra(service: TravelService): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(service.whatSearching ?? "{}"));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function providerDisplayName(service: TravelService): string {
  const extra = parseTravelServiceExtra(service);
  const candidate = String(extra.name ?? (extra.providerName as string | undefined) ?? (service as any).providerName ?? "").trim();
  if (candidate) return normalizeVisibleText(candidate);
  const email = String(service.email ?? "").trim();
  if (!email) return "Sin nombre";
  return email.split("@")[0] || email;
}

function providerRootEmail(service: TravelService): string {
  const extra = parseTravelServiceExtra(service);
  return [
    extra.portalOwnerEmail,
    extra.ownerEmail,
    extra.submittedEmail,
    service.email,
  ]
    .map((value) => String(value ?? "").trim().toLowerCase())
    .find((value) => value.includes("@")) ?? "";
}

function normalizeVisibleText(value: string): string {
  if (/^(?:https?:\/\/|mailto:|tel:|data:|\/)/i.test(value)) return value;
  const raw = cleanAndRepairText(String(value ?? ""));
  if (!raw) return "";

  const broken = "(?:[^A-Za-z\\s]{1,120})";
  const noisy = "(?:[^A-Za-z\\s]*[ÃÂâ�][^A-Za-z\\s]*){1,120}";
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
    .replace(/ÃƒÂ/g, "Á")
    .replace(/ÃƒÂ‰/g, "É")
    .replace(/ÃƒÂ/g, "Í")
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
    .replace(/Ã/g, "Á")
    .replace(/Ã‰/g, "É")
    .replace(/Ã/g, "Í")
    .replace(/Ã“/g, "Ó")
    .replace(/Ãš/g, "Ú")
    .replace(/Ã‘/g, "Ñ")
    .replace(/Â¿/g, "¿")
    .replace(/Â¡/g, "¡")
    .replace(/â†’/g, "→")
    .replace(/â€”/g, "—")
    .replace(/â€“/g, "–")
    .replace(/â€œ/g, '“')
    .replace(/â€/g, '”')
    .replace(/â€˜/g, '‘')
    .replace(/â€™/g, '’');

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

  return normalized.replace(/\s+/g, ' ').trim();
}

function normalizeAdminDomTree(root: HTMLElement) {
  const normalizeIfNeeded = (value: string) => {
    if (!/[ÃÂâ�Æƒ€]/.test(value)) return value;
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

function serviceEffectiveStatus(service: TravelService): string {
  const extra = parseTravelServiceExtra(service);
  const isPromoFree = Boolean(
    extra?.isFreePromo === true ||
    extra?.discountedPlanAmount === 0 ||
    (extra?.promoMeta && typeof extra.promoMeta === "object" && ((extra.promoMeta as any).discountPercent === 100 || (extra.promoMeta as any).customPrice === 0))
  );
  const raw = String(service.status ?? service.whatStop ?? "").trim().toLowerCase();
  if (["approved", "active", "activo"].includes(raw)) return "aprobado";
  if (raw === "rejected") return "rechazado";
  if (raw === "needs_info") return "falta info";
  if (raw === "pendiente_pago" && (isPromoFree || extra?.paymentStatus === "paid")) return "pendiente";
  if (["pending", ""].includes(raw)) return "pendiente";
  return raw || "pendiente";
}

function isReviewableTravelService(service: TravelService, extra?: Record<string, unknown>): boolean {
  const currentStatus = serviceEffectiveStatus(service);
  const wasResubmitted = String(extra?.resubmittedAt ?? "").trim().length > 0;
  const paymentStatus = String(extra?.paymentStatus ?? extra?.paymentReturnStatus ?? "").trim().toLowerCase();
  const isPromoFree = Boolean(
    extra?.isFreePromo === true ||
    extra?.discountedPlanAmount === 0 ||
    (extra?.promoMeta && typeof extra.promoMeta === "object" && ((extra.promoMeta as any).discountPercent === 100 || (extra.promoMeta as any).customPrice === 0))
  );
  const paymentReadyForAdminReview = isPromoFree || extra?.paymentReadyForAdminReview === true || ["paid", "approved", "completed", "success", "ok"].includes(paymentStatus);
  return (
    currentStatus === "pendiente" ||
    currentStatus === "pending_review" ||
    currentStatus === "pendiente_revision" ||
    currentStatus === "pendiente_pago" ||
    (currentStatus === "pendiente_pago" && paymentReadyForAdminReview) ||
    (currentStatus === "falta info" && wasResubmitted)
  );
}

function isPublicationLinkedReviewRequest(extra?: Record<string, unknown>): boolean {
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

function travelServiceActivityTime(service: TravelService): number {
  const extra = parseTravelServiceExtra(service);
  const candidates = [
    extra.resubmittedAt,
    extra.statusUpdatedAt,
    service.updatedAt,
    service.createdAt,
  ];
  for (const candidate of candidates) {
    const value = String(candidate ?? "").trim();
    if (!value) continue;
    const time = new Date(value).getTime();
    if (!Number.isNaN(time)) return time;
  }
  return 0;
}

function normalizeLifecycleStatus(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function isActiveServiceLifecycle(status: unknown) {
  const normalized = normalizeLifecycleStatus(status);
  return ["aprobado", "active", "activo"].includes(normalized);
}

export function isPaidPublication(p: Publication | null | undefined): boolean {
  if (!p) return false;
  const fields = (p.fields && typeof p.fields === "object" ? p.fields : {}) as Record<string, any>;

  // 1. Explícito en fields (configurado por admin o flujo de pago)
  if (fields.isPaid === true || fields.isPaid === "true" || fields.isPaid === 1 || fields.isPaid === "1") return true;
  if (fields.billingType === "paga" || fields.billingType === "paid") return true;
  if (fields.isPaid === false || fields.isPaid === "false" || fields.billingType === "gratis" || fields.billingType === "free") return false;

  // 2. Pagos aprobados en base de datos
  const payments = (p as any).payments;
  if (Array.isArray(payments) && payments.some((pm: any) => {
    const st = String(pm?.status ?? "").toLowerCase();
    return st === "paid" || st === "completed";
  })) {
    return true;
  }

  // 3. Planes de pago activos solicitados por oferentes o partners
  const plan = String(fields.publicationPlan ?? fields.requestedPlan ?? fields.planType ?? "").toLowerCase();
  if (["featured", "featured_120d", "monthly", "featured_monthly"].some((pl) => plan.includes(pl))) {
    return true;
  }

  return false;
}

function booleanLike(value: unknown) {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "si", "sí", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off", ""].includes(normalized)) return false;
  }
  return Boolean(value);
}

function isActivePublicationLifecycle(status: unknown) {
  const normalized = normalizeLifecycleStatus(status);
  return ["active", "activo", "published", "publicado"].includes(normalized);
}

function readValidStoredAiApiKey(): string | undefined {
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

function receivingModeLabel(mode: unknown): string {
  const normalized = String(mode ?? "").trim().toLowerCase();
  if (normalized === "except") return "Recibe a todos excepto";
  if (normalized === "only") return "Recibe solo lo seleccionado";
  return "Recibe viajeros de todos los países";
}

function normalizeProviderPlanLabel(value: unknown, extra?: any): string {
  const raw = String(value ?? "").trim();
  const lower = raw.toLowerCase();

  const duration = Number(
    extra?.planDurationDays ??
      extra?.promoMeta?.durationDays ??
      extra?.durationDays ??
      0,
  );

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

function linkedPublicationPlanLabel(publication: Publication): string {
  const fields = (publication.fields && typeof publication.fields === "object" ? publication.fields : {}) as Record<string, unknown>;
  const explicitPlan = fields.publicationPlan ?? fields.requestedPlan ?? fields.planType;
  if (String(explicitPlan ?? "").trim()) return normalizeProviderPlanLabel(explicitPlan, fields);
  const duration = Number(fields.planDurationDays ?? fields.durationDays ?? 0);
  if (publication.featured) return duration > 0 ? `Destacado ${duration} días` : "Destacado 120 días";
  return duration > 0 ? `Gratis ${duration} días` : "Gratis 60 días";
}

function paymentStatusLabel(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "paid") return "Aceptado";
  if (normalized === "processing") return "En proceso";
  if (normalized === "pending") return "Pendiente";
  if (normalized === "failed") return "Rechazado";
  if (normalized === "cancelled") return "Cancelado";
  return String(value ?? "-") || "-";
}

function paymentStatusClasses(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "paid") return "bg-emerald-100 text-emerald-700";
  if (normalized === "processing") return "bg-amber-100 text-amber-700";
  if (normalized === "pending") return "bg-sky-100 text-sky-700";
  if (normalized === "failed" || normalized === "cancelled") return "bg-rose-100 text-rose-700";
  return "bg-slate-100 text-slate-700";
}

function readRefundSnapshot(raw: unknown): string {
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

function parseRefundSnapshot(raw: unknown) {
  if (!raw || typeof raw !== "object") return {} as Record<string, unknown>;
  return raw as Record<string, unknown>;
}

function refundStatusLabel(value: unknown): string {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "refund_requested") return "Solicitado";
  if (normalized === "refund_reviewing") return "En revisión";
  if (normalized === "refund_rejected") return "Rechazado";
  if (normalized === "refund_processing") return "Procesando";
  if (normalized === "refunded") return "Reembolsado";
  if (normalized === "refund_failed") return "Fallido";
  return String(value ?? "-") || "-";
}

function paymentConfirmedForRefund(value: unknown) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return ["paid", "approved", "completed", "success"].includes(normalized);
}

function providerRequestKindDisplayLabel(value: unknown): string {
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

function providerRequestKindLabel(value: unknown): string {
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

function parseProviderLinks(raw: string): { website: string; socialLinks: SocialLinkDetail[] } {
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

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    if (res.status === 401 && typeof window !== "undefined") {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/tgn-panel-control/login?next=${encodeURIComponent(next)}`;
    }
    throw new Error(data?.error || data?.message || `Error ${res.status}`);
  }
  return data as T;
}

function firstNonEmpty(...values: Array<string | null | undefined>) {
  for (const value of values) {
    const cleaned = normalizeVisibleText(String(value ?? "").trim());
    if (cleaned) return cleaned;
  }
  return "";
}

function readPublicationAnalytics(publication: Publication) {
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


function getLangValue(i18n: I18nRecord | null | undefined, lang: Lang, fallback = "") {
  return firstNonEmpty(i18n?.[lang], i18n?.es, fallback);
}

function setLangText(base: string, i18n: I18nRecord | undefined, lang: Lang, value: string) {
  const next = { ...(i18n ?? { es: base || "" }), [lang]: value };
  if (lang === "es") next.es = value;
  return next;
}

function firstNonEmptyI18n(i18n?: I18nRecord | null, fallback = "") {
  return firstNonEmpty(i18n?.es, i18n?.en, i18n?.pt, i18n?.it, fallback);
}

function getLangEditValue(i18n: I18nRecord | null | undefined, lang: Lang, fallback = "") {
  const value = i18n?.[lang];
  if (value !== undefined && value !== null) return String(value);
  return String(fallback ?? "");
}

function getLangMediaValue(i18n: I18nRecord | null | undefined, lang: Lang, fallback = "") {
  const value = firstNonEmpty(i18n?.[lang], i18n?.es, fallback);
  if (String(value).startsWith("data:image/")) return "";
  return value;
}


type DashboardStatCardProps = {
  label: string;
  total: number;
  active: number;
  monthly: number;
  activeMonthly: number;
  tone: "blue" | "violet" | "emerald" | "rose";
};

function DashboardStatCard({ label, total, active, monthly, activeMonthly, tone }: DashboardStatCardProps) {
  const tones = {
    blue: "from-blue-50 to-blue-100 border-blue-200 text-blue-700",
    violet: "from-violet-50 to-violet-100 border-violet-200 text-violet-700",
    emerald: "from-emerald-50 to-emerald-100 border-emerald-200 text-emerald-700",
    rose: "from-rose-50 to-rose-100 border-rose-200 text-rose-700",
  } as const;

  return (
    <div className={`rounded-2xl border bg-gradient-to-br ${tones[tone]} p-5 shadow-sm`}>
      <p className="text-xs font-semibold uppercase tracking-widest opacity-70">{normalizeVisibleText(label)}</p>
      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="text-4xl font-bold tracking-tight">{total.toLocaleString()}</p>
          <p className="text-xs opacity-70">en sistema</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-semibold">{active.toLocaleString()}</p>
          <p className="text-xs opacity-70">activos</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-black/10 pt-2 text-xs">
        <ArrowUpRight className="h-3.5 w-3.5" />
        <span>+{monthly.toLocaleString()} en el mes</span>
        <span className="opacity-70">· activos mes: {activeMonthly.toLocaleString()}</span>
      </div>
    </div>
  );
}

function MiniBars({ values, tone }: { values: number[]; tone: "indigo" | "violet" | "emerald" | "rose" }) {
  const toneMap = {
    indigo: "bg-indigo-500/70",
    violet: "bg-violet-500/70",
    emerald: "bg-emerald-500/70",
    rose: "bg-rose-500/70",
  } as const;

  return (
    <div className="mt-4 flex h-24 items-end gap-1">
      {values.map((value, index) => (
        <div key={`${tone}-${index}`} className="flex-1 rounded-t-sm bg-slate-100">
          <div className={`w-full rounded-t-sm ${toneMap[tone]}`} style={{ height: `${Math.max(value, 8)}%` }} />
        </div>
      ))}
    </div>
  );
}




type ChartPeriod = "days" | "weeks" | "months" | "years";
type ChartMode = "bar" | "line";

type ChartPoint = {
  label: string;
  a: number;
  b?: number;
};

const MONTHS_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

const normalizeCountryText = (value: string) =>
  String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();

function levenshteinDistance(a: string, b: string) {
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

function pointsForLine(values: number[], width: number, height: number, maxValue: number, padding = { left: 34, right: 10, top: 8, bottom: 24 }) {
  const usableWidth = Math.max(1, width - padding.left - padding.right);
  const usableHeight = Math.max(1, height - padding.top - padding.bottom);
  const max = Math.max(maxValue, 1);
  return values.map((value, index) => {
    const x = padding.left + (index / Math.max(values.length - 1, 1)) * usableWidth;
    const y = padding.top + (1 - value / max) * usableHeight;
    return { x, y };
  });
}

type StatsChartCardProps = {
  title: string;
  labelA: string;
  labelB?: string;
  colorA: string;
  colorB?: string;
  single?: boolean;
  getData: (period: ChartPeriod, year: number) => ChartPoint[];
};

function StatsChartCard({ title, labelA, labelB, colorA, colorB = "#c7d2fe", single = false, getData }: StatsChartCardProps) {
  const [period, setPeriod] = useState<ChartPeriod>("months");
  const [mode, setMode] = useState<ChartMode>("bar");
  const [year, setYear] = useState(String(Math.max(2026, new Date().getFullYear())));
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const end = Math.max(2026, currentYear);
    return Array.from({ length: end - 2026 + 1 }, (_, index) => String(2026 + index));
  }, [currentYear]);

  useEffect(() => {
    if (yearOptions.includes(year)) return;
    setYear(yearOptions[yearOptions.length - 1] ?? "2026");
  }, [year, yearOptions]);

  const data = useMemo(() => getData(period, Number(year)), [getData, period, year]);
  const first = data.map((d) => d.a);
  const second = data.map((d) => d.b ?? 0);
  const max = Math.max(...data.flatMap((entry) => [entry.a, entry.b ?? 0]), 1);
  const yMax = Math.max(350, Math.ceil(max / 50) * 50);
  const yTicks = Array.from({ length: Math.floor(yMax / 50) + 1 }, (_, index) => index * 50);
  const svgWidth = 560;
  const svgHeight = 160;
  const chartPadding = { left: 34, right: 10, top: 8, bottom: 24 };
  const usableWidth = svgWidth - chartPadding.left - chartPadding.right;
  const usableHeight = svgHeight - chartPadding.top - chartPadding.bottom;

  const lineA = pointsForLine(first, svgWidth, svgHeight, yMax, chartPadding);
  const lineB = pointsForLine(second, svgWidth, svgHeight, yMax, chartPadding);

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">{normalizeVisibleText(title)}</p>
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <div className="rounded-lg bg-slate-100 p-0.5">
            <button className={`rounded-md px-2 py-1 ${mode === "bar" ? "bg-white shadow text-slate-700" : "text-slate-400"}`} onClick={() => setMode("bar")}>Barras</button>
            <button className={`rounded-md px-2 py-1 ${mode === "line" ? "bg-white shadow text-slate-700" : "text-slate-400"}`} onClick={() => setMode("line")}>Líneas</button>
          </div>
          <div className="rounded-lg bg-slate-100 p-0.5">
            {(["days", "weeks", "months", "years"] as ChartPeriod[]).map((value) => (
              <button key={value} className={`rounded-md px-2 py-1 ${period === value ? "bg-white shadow text-indigo-600" : "text-slate-400"}`} onClick={() => setPeriod(value)}>
                {value === "days" ? "Días" : value === "weeks" ? "Semanas" : value === "months" ? "Meses" : "Años"}
              </button>
            ))}
          </div>
          {period !== "years" ? (
            <select className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600" value={year} onChange={(event) => setYear(event.target.value)}>
              {yearOptions.map((yearValue) => (
                <option key={yearValue} value={yearValue}>{yearValue}</option>
              ))}
            </select>
          ) : null}
        </div>
      </div>

      <div className="relative">
        {hoverIndex !== null ? (
          <div className="absolute left-2 top-2 z-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow">
            <p className="font-semibold text-slate-700">{data[hoverIndex]?.label}</p>
            <p style={{ color: colorA }}>{normalizeVisibleText(labelA)}: {data[hoverIndex]?.a ?? 0}</p>
            {!single ? <p style={{ color: colorB }}>{normalizeVisibleText(labelB ?? "")}: {data[hoverIndex]?.b ?? 0}</p> : null}
          </div>
        ) : null}

        {mode === "bar" ? (
          <div className="grid h-44 grid-cols-12 items-end gap-2">
            {data.map((item, index) => {
              const heightA = `${Math.max(6, (item.a / max) * 100)}%`;
              const heightB = `${Math.max(6, ((item.b ?? 0) / max) * 100)}%`;
              return (
                <div key={`${item.label}-${index}`} className="flex h-full flex-col items-center justify-end gap-1" onMouseEnter={() => setHoverIndex(index)} onMouseLeave={() => setHoverIndex(null)}>
                  <div className="flex h-[85%] w-full items-end justify-center gap-1">
                    <span className="w-2 rounded-t-sm" style={{ height: heightA, backgroundColor: colorA }} />
                    {!single ? <span className="w-2 rounded-t-sm" style={{ height: heightB, backgroundColor: colorB }} /> : null}
                  </div>
                  <span className="text-[10px] text-slate-400">{item.label}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-44 w-full">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="h-full w-full">
              {yTicks.map((tick) => {
                const y = chartPadding.top + (1 - tick / yMax) * usableHeight;
                return (
                  <g key={`tick-${tick}`}>
                    <line x1={chartPadding.left} y1={y} x2={svgWidth - chartPadding.right} y2={y} stroke="#E5E7EB" strokeWidth="1" />
                    <text x={chartPadding.left - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94A3B8">
                      {tick}
                    </text>
                  </g>
                );
              })}
              {data.map((item, index) => {
                const x = chartPadding.left + (index / Math.max(data.length - 1, 1)) * usableWidth;
                return (
                  <text key={`x-${item.label}-${index}`} x={x} y={svgHeight - 6} textAnchor="middle" fontSize="9" fill="#94A3B8">
                    {item.label}
                  </text>
                );
              })}
              <line x1={chartPadding.left} y1={chartPadding.top} x2={chartPadding.left} y2={svgHeight - chartPadding.bottom} stroke="#94A3B8" strokeWidth="1" />
              <line x1={chartPadding.left} y1={svgHeight - chartPadding.bottom} x2={svgWidth - chartPadding.right} y2={svgHeight - chartPadding.bottom} stroke="#94A3B8" strokeWidth="1" />
              <polyline fill="none" stroke={colorA} strokeWidth="3" points={lineA.map((p) => `${p.x},${p.y}`).join(" ")} />
              {!single ? <polyline fill="none" stroke={colorB} strokeWidth="3" points={lineB.map((p) => `${p.x},${p.y}`).join(" ")} /> : null}
              {lineA.map((point, index) => (
                <circle key={`a-${index}`} cx={point.x} cy={point.y} r="6" fill="transparent" onMouseEnter={() => setHoverIndex(index)} onMouseLeave={() => setHoverIndex(null)} />
              ))}
            </svg>
          </div>
        )}
      </div>

      <div className="mt-2 flex gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />{normalizeVisibleText(labelA)}</span>
        {!single ? <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colorB }} />{normalizeVisibleText(labelB ?? "")}</span> : null}
      </div>
    </div>
  );
}

type AdminPanelProps = {
  section: AdminSection;
  publicationsView?: "overview" | "new";
};

type EditorSectionTone = "sky" | "indigo" | "emerald" | "amber" | "slate";
type OferenteDestinationMode = "all" | "some";

function AdminEditorSection({
  id,
  tone,
  icon,
  title,
  description,
  children,
}: {
  id?: string;
  tone: EditorSectionTone;
  icon: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const tones: Record<EditorSectionTone, { shell: string; header: string; icon: string; text: string }> = {
    sky: {
      shell: "border-sky-200/80 bg-white shadow-[0_18px_45px_rgba(14,165,233,0.08)]",
      header: "border-sky-100 bg-gradient-to-r from-sky-50 via-cyan-50 to-white",
      icon: "bg-sky-500 text-white shadow-[0_10px_24px_rgba(14,165,233,0.22)]",
      text: "text-sky-700",
    },
    indigo: {
      shell: "border-indigo-200/80 bg-white shadow-[0_18px_45px_rgba(79,70,229,0.08)]",
      header: "border-indigo-100 bg-gradient-to-r from-indigo-50 via-blue-50 to-white",
      icon: "bg-indigo-600 text-white shadow-[0_10px_24px_rgba(79,70,229,0.22)]",
      text: "text-indigo-700",
    },
    emerald: {
      shell: "border-emerald-200/80 bg-white shadow-[0_18px_45px_rgba(16,185,129,0.08)]",
      header: "border-emerald-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-white",
      icon: "bg-emerald-600 text-white shadow-[0_10px_24px_rgba(16,185,129,0.22)]",
      text: "text-emerald-700",
    },
    amber: {
      shell: "border-amber-200/80 bg-white shadow-[0_18px_45px_rgba(245,158,11,0.08)]",
      header: "border-amber-100 bg-gradient-to-r from-amber-50 via-orange-50 to-white",
      icon: "bg-amber-500 text-white shadow-[0_10px_24px_rgba(245,158,11,0.22)]",
      text: "text-amber-700",
    },
    slate: {
      shell: "border-slate-200/80 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.06)]",
      header: "border-slate-100 bg-gradient-to-r from-slate-50 via-white to-white",
      icon: "bg-slate-700 text-white shadow-[0_10px_24px_rgba(15,23,42,0.16)]",
      text: "text-slate-700",
    },
  };
  const currentTone = tones[tone];

  return (
    <section id={id} className={`overflow-hidden rounded-[28px] border ${currentTone.shell}`}>
      <div className={`border-b px-5 py-4 sm:px-6 ${currentTone.header}`}>
        <div className="flex items-start gap-4">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${currentTone.icon}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-[0.22em] ${currentTone.text}`}>
              Bloque
            </div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{title}</h3>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-4 sm:p-6">{children}</div>
    </section>
  );
}

export default function AdminPanel({ section, publicationsView = "overview" }: AdminPanelProps) {
  const { locale, t } = useTranslation();
  const router = useRouter();
  const basePath = "/tgn-panel-control";
  const adminRootRef = useRef<HTMLDivElement | null>(null);
  const isNewPublicationPage = publicationsView === "new";
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [filterGroups, setFilterGroups] = useState<FilterGroup[]>([]);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [travelServices, setTravelServices] = useState<TravelService[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCodeItem[]>([]);
  const [featuredPlanPrices, setFeaturedPlanPrices] = useState<FeaturedPlanPriceItem[]>([]);
  const [dlocalSubscriptionPlans, setDlocalSubscriptionPlans] = useState<DlocalSubscriptionPlanItem[]>([]);
  const [travelServicePayments, setTravelServicePayments] = useState<TravelServicePaymentItem[]>([]);
  const [dashboardServiceHistory, setDashboardServiceHistory] = useState<DashboardServiceHistory[]>([]);
  const [dashboardPublicationHistory, setDashboardPublicationHistory] = useState<DashboardPublicationHistory[]>([]);
  const [dashboardPassportSelections, setDashboardPassportSelections] = useState<DashboardPassportSelection[]>([]);
  const [dashboardDestinationSearches, setDashboardDestinationSearches] = useState<DashboardDestinationSearch[]>([]);
  const [countryCatalog, setCountryCatalog] = useState<string[]>([]);
  const [userTab, setUserTab] = useState<"oferentes" | "demandantes">("oferentes");
  const [userSearch, setUserSearch] = useState("");
  const [detailTravelService, setDetailTravelService] = useState<TravelService | null>(null);
  const [detailPaymentEmail, setDetailPaymentEmail] = useState<string | null>(null);
  const [detailImageExpanded, setDetailImageExpanded] = useState<string | null>(null);
  const [publicationTab, setPublicationTab] = useState<"publicaciones" | "denuncias">("publicaciones");
  const [publicationSearch, setPublicationSearch] = useState("");
  const [publicationStatusFilter, setPublicationStatusFilter] = useState<"todos" | "active" | "draft" | "paused" | "hidden" | "expired">("todos");
  const [publicationTypeFilter, setPublicationTypeFilter] = useState<"todas" | "publicacion" | "prestacion">("todas");
  const [publicationFeatureFilter, setPublicationFeatureFilter] = useState<"todas" | "destacadas" | "partner">("todas");
  const [publicationCountryFilter, setPublicationCountryFilter] = useState<string>("todos");
  const [publicationCategoryFilter, setPublicationCategoryFilter] = useState<string>("todas");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [otherCategoriesExpanded, setOtherCategoriesExpanded] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement | null>(null);
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const countryDropdownRef = useRef<HTMLDivElement | null>(null);
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);
  const typeDropdownRef = useRef<HTMLDivElement | null>(null);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef<HTMLDivElement | null>(null);
  const adminPubFiltersHydratedRef = useRef(false);
  const [translatingPubId, setTranslatingPubId] = useState<string | null>(null);
  const [publicationCurrentPage, setPublicationCurrentPage] = useState<number>(1);
  const publicationsListContainerRef = useRef<HTMLDivElement | null>(null);
  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [selectedFeedbackId, setSelectedFeedbackId] = useState<string | null>(null);
  const [promoCodeDraft, setPromoCodeDraft] = useState("");
  const [promoDiscountDraft, setPromoDiscountDraft] = useState("10");
  const [promoDurationDaysDraft, setPromoDurationDaysDraft] = useState("");
  const [promoCustomPriceDraft, setPromoCustomPriceDraft] = useState("");
  const [promoExpiresDraft, setPromoExpiresDraft] = useState("");
  const [promoMaxUsesDraft, setPromoMaxUsesDraft] = useState("");
  const [promoScopeDraft, setPromoScopeDraft] = useState<"all" | "partners">("all");
  const [promoActiveDraft, setPromoActiveDraft] = useState(true);
  const [promoEditId, setPromoEditId] = useState<string | null>(null);
  const [promoSaving, setPromoSaving] = useState(false);
  const [promoMessage, setPromoMessage] = useState("");
  const [priceRuleCountryDraft, setPriceRuleCountryDraft] = useState("");
  const [priceRulePlanTypeDraft, setPriceRulePlanTypeDraft] = useState<"featured_120d" | "featured_alternate" | "featured_monthly">("featured_120d");
  const [priceRuleCurrencyDraft, setPriceRuleCurrencyDraft] = useState<"ARS" | "USD">("USD");
  const [priceRuleAmountDraft, setPriceRuleAmountDraft] = useState("");
  const [priceRuleDurationDaysDraft, setPriceRuleDurationDaysDraft] = useState("120");
  const [priceRuleDefaultDraft, setPriceRuleDefaultDraft] = useState(false);
  const [priceRuleActiveDraft, setPriceRuleActiveDraft] = useState(true);
  const [priceRuleEditId, setPriceRuleEditId] = useState<string | null>(null);
  const [priceRuleSaving, setPriceRuleSaving] = useState(false);
  const [priceRuleMessage, setPriceRuleMessage] = useState("");
  const [priceRuleProviderModeDraft, setPriceRuleProviderModeDraft] = useState<"api" | "manual">("api");
  const [priceRuleSubscriptionPlanIdDraft, setPriceRuleSubscriptionPlanIdDraft] = useState<string | null>(null);
  const [priceRuleSubscriptionNameDraft, setPriceRuleSubscriptionNameDraft] = useState("");
  const [priceRuleSubscriptionDescriptionDraft, setPriceRuleSubscriptionDescriptionDraft] = useState("");
  const [priceRuleSubscriptionDayOfMonthDraft, setPriceRuleSubscriptionDayOfMonthDraft] = useState("");
  const [priceRuleSubscriptionMaxPeriodsDraft, setPriceRuleSubscriptionMaxPeriodsDraft] = useState("");
  const [priceRuleSubscriptionSuccessUrlDraft, setPriceRuleSubscriptionSuccessUrlDraft] = useState("");
  const [priceRuleSubscriptionBackUrlDraft, setPriceRuleSubscriptionBackUrlDraft] = useState("");
  const [priceRuleSubscriptionErrorUrlDraft, setPriceRuleSubscriptionErrorUrlDraft] = useState("");
  const [priceRuleSubscriptionNotificationUrlDraft, setPriceRuleSubscriptionNotificationUrlDraft] = useState("");
  const [priceRuleSubscriptionManualUrlDraft, setPriceRuleSubscriptionManualUrlDraft] = useState("");
  const [priceRuleShowUrlConfigDraft, setPriceRuleShowUrlConfigDraft] = useState(false);
  const [expandedReports, setExpandedReports] = useState<Record<string, boolean>>({});
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
    isLoading?: boolean;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
    isLoading: false,
  });
  const [expandedPanelBlocks, setExpandedPanelBlocks] = useState<Record<string, boolean>>({});
  const [destinationCountrySearch, setDestinationCountrySearch] = useState("");
  const [originCountrySearch, setOriginCountrySearch] = useState("");
  const [passportCountrySearch, setPassportCountrySearch] = useState("");
  const [showPublicationEditor, setShowPublicationEditor] = useState(isNewPublicationPage);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem("tgn_admin_pub_filters_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const validStatus = ["todos", "active", "draft", "paused", "hidden", "expired"];
          const validType = ["todas", "publicacion", "prestacion"];
          const validFeature = ["todas", "destacadas", "partner"];
          if (typeof parsed.status === "string" && validStatus.includes(parsed.status)) {
            setPublicationStatusFilter(parsed.status as "todos" | "active" | "draft" | "paused" | "hidden" | "expired");
          }
          if (typeof parsed.type === "string" && validType.includes(parsed.type)) {
            setPublicationTypeFilter(parsed.type as "todas" | "publicacion" | "prestacion");
          }
          if (typeof parsed.feature === "string" && validFeature.includes(parsed.feature)) {
            setPublicationFeatureFilter(parsed.feature as "todas" | "destacadas" | "partner");
          }
          if (typeof parsed.country === "string" && parsed.country.trim()) {
            setPublicationCountryFilter(parsed.country.trim().slice(0, 80));
          }
          if (typeof parsed.category === "string" && parsed.category.trim()) {
            setPublicationCategoryFilter(parsed.category.trim().slice(0, 120));
          }
          if (typeof parsed.search === "string") {
            setPublicationSearch(parsed.search.slice(0, 200));
          }
        }
      }
    } catch {}
    adminPubFiltersHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !adminPubFiltersHydratedRef.current) return;
    try {
      window.localStorage.setItem(
        "tgn_admin_pub_filters_v1",
        JSON.stringify({
          status: publicationStatusFilter,
          type: publicationTypeFilter,
          feature: publicationFeatureFilter,
          country: publicationCountryFilter,
          category: publicationCategoryFilter,
          search: publicationSearch,
        })
      );
    } catch {}
  }, [
    publicationStatusFilter,
    publicationTypeFilter,
    publicationFeatureFilter,
    publicationCountryFilter,
    publicationCategoryFilter,
    publicationSearch,
  ]);

  useEffect(() => {
    if (!categoryDropdownOpen && !countryDropdownOpen && !typeDropdownOpen && !statusDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (categoryDropdownOpen && categoryDropdownRef.current && !categoryDropdownRef.current.contains(target)) {
        setCategoryDropdownOpen(false);
      }
      if (countryDropdownOpen && countryDropdownRef.current && !countryDropdownRef.current.contains(target)) {
        setCountryDropdownOpen(false);
      }
      if (typeDropdownOpen && typeDropdownRef.current && !typeDropdownRef.current.contains(target)) {
        setTypeDropdownOpen(false);
      }
      if (statusDropdownOpen && statusDropdownRef.current && !statusDropdownRef.current.contains(target)) {
        setStatusDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [categoryDropdownOpen, countryDropdownOpen, typeDropdownOpen, statusDropdownOpen]);

  useEffect(() => {
    const root = adminRootRef.current;
    if (!root) return;

    let scheduled = false;
    let isNormalizing = false;
    const runNormalization = () => {
      if (isNormalizing) return;
      isNormalizing = true;
      try {
        normalizeAdminDomTree(root);
      } finally {
        isNormalizing = false;
      }
    };

    runNormalization();

    const observer = new MutationObserver(() => {
      if (scheduled || isNormalizing) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        scheduled = false;
        runNormalization();
      });
    });

    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["placeholder", "data-placeholder", "title", "aria-label", "alt", "value"],
    });

    return () => {
      observer.disconnect();
    };
  }, [section, publicationsView, loading]);

  useEffect(() => {
    if (priceRulePlanTypeDraft !== "featured_monthly") return;
    if (!priceRuleSubscriptionNameDraft) {
      setPriceRuleSubscriptionNameDraft(priceRuleCountryDraft && priceRuleCountryDraft !== "__ALL__"
        ? `Plan mensual ${priceRuleCountryDraft}`
        : "Plan mensual Travelgrin");
    }
  }, [
    priceRuleCountryDraft,
    priceRulePlanTypeDraft,
    priceRuleSubscriptionNameDraft,
  ]);

  // --- Category form ---
  const [catLang, setCatLang] = useState<Lang>("es");
  const [catI18n, setCatI18n] = useState<I18nRecord>({ es: "" });
  const [catTaxonomyType, setCatTaxonomyType] = useState("inherit");
  const [catBlockId, setCatBlockId] = useState<string>("");
  const [catParentId, setCatParentId] = useState<string>("");
  const [catError, setCatError] = useState("");
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});
  const [categoryModalMode, setCategoryModalMode] = useState<"category" | "block">("category");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [catPriceMin, setCatPriceMin] = useState("");
  const [catPriceMax, setCatPriceMax] = useState("");
  const [catPriceCurrency, setCatPriceCurrency] = useState("ARS");
  const [catIsPublicVisible, setCatIsPublicVisible] = useState(true);
  const [catIsPrimaryCategory, setCatIsPrimaryCategory] = useState(false);
  const [catIconImageUrl, setCatIconImageUrl] = useState("");
  const [catCardImageUrl, setCatCardImageUrl] = useState("");
  const [catIconImageTouched, setCatIconImageTouched] = useState(false);
  const [catCardImageTouched, setCatCardImageTouched] = useState(false);

  const [blockLang, setBlockLang] = useState<Lang>("es");
  const [blockLabelI18n, setBlockLabelI18n] = useState<I18nRecord>({ es: "" });
  const [blockImageUrl, setBlockImageUrl] = useState("");
  const [blockTaxonomyType, setBlockTaxonomyType] = useState("categoria");
  const [blockIsPublicVisible, setBlockIsPublicVisible] = useState(true);
  const [blockVisibleInCard, setBlockVisibleInCard] = useState(false);
  const [initialBlockVisibleInCard, setInitialBlockVisibleInCard] = useState(false);
  const [blockError, setBlockError] = useState("");
  type BlockCategoryDraft = {
    id: string;
    lang: Lang;
    parentDraftId: string;
    taxonomyType: string;
    isPublicVisible: boolean;
    isPrimaryCategory: boolean;
    visibleInCard: boolean;
    iconImageUrl: string;
    cardImageUrl: string;
    nameI18n: I18nRecord;
  };
  const [blockCategoryDrafts, setBlockCategoryDrafts] = useState<BlockCategoryDraft[]>([]);

  // --- Filter group form ---
  const [fgLang, setFgLang] = useState<Lang>("es");
  const [fgLabel, setFgLabel] = useState("");
  const [fgLabelI18n, setFgLabelI18n] = useState<I18nRecord>({ es: "" });
  const [fgTaxonomyType, setFgTaxonomyType] = useState("default");
  const [fgIsProfileBlock, setFgIsProfileBlock] = useState(false);
  const [fgError, setFgError] = useState("");

  // --- Filter option form ---
  type FilterOptionDraft = {
    lang: Lang;
    labelI18n: I18nRecord;
    value: string;
    parentId: string;
    order: string;
  };
  const defaultFilterOptionDraft: FilterOptionDraft = {
    lang: "es",
    labelI18n: { es: "" },
    value: "",
    parentId: "",
    order: "10",
  };
  const [foDrafts, setFoDrafts] = useState<Record<string, FilterOptionDraft>>({});

  // --- Publication form ---
  const [pLang, setPLang] = useState<Lang>("es");
  const [pTitle, setPTitle] = useState("");
  const [pTitleI18n, setPTitleI18n] = useState<I18nRecord>({ es: "" });
  const [pDescription, setPDescription] = useState("");
  const [pDescriptionI18n, setPDescriptionI18n] = useState<I18nRecord>({ es: "" });
  const [translatingField, setTranslatingField] = useState<string | null>(null);
  const [pPublisherName, setPPublisherName] = useState("");
  const [pProviderEmail, setPProviderEmail] = useState("");
  const [pStatus, setPStatus] = useState("active");
  const [pFeatured, setPFeatured] = useState(false);
  const [pPartner, setPPartner] = useState(false);
  const [pIsPaid, setPIsPaid] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [pCategory, setPCategory] = useState("");
  const [pCategoryI18n, setPCategoryI18n] = useState<I18nRecord | null>(null);
  const [pSubcategory, setPSubcategory] = useState("");
  const [pSubcategoryI18n, setPSubcategoryI18n] = useState<I18nRecord | null>(null);
  const [pCategorySelections, setPCategorySelections] = useState<string[]>([]);
  const [pSubcategorySelections, setPSubcategorySelections] = useState<string[]>([]);
  const [pPrimaryGroupKey, setPPrimaryGroupKey] = useState("category");
  const [pCategoryOptionId, setPCategoryOptionId] = useState<string>("");
  const [pSubcategoryOptionId, setPSubcategoryOptionId] = useState<string>("");
  const [pContentLanguage, setPContentLanguage] = useState("es");

  const [pCountry, setPCountry] = useState("");
  const [pHeadquarterCountry, setPHeadquarterCountry] = useState("");
  const [pHeadquarterCity, setPHeadquarterCity] = useState("");
  const [pHeadquarterMapUrl, setPHeadquarterMapUrl] = useState("");
  const [pHeadquarterExtras, setPHeadquarterExtras] = useState<LocationInput[]>([]);
  const [pCity, setPCity] = useState("");
  const [pCurrency, setPCurrency] = useState("ARS");
  const [pPrice, setPPrice] = useState("");
  const [pPricePeriod, setPPricePeriod] = useState("month");
  type ExtraPrice = { currency: string; amount: string };
  const [pExtraPrices, setPExtraPrices] = useState<ExtraPrice[]>([]);
  const [pLanguages, setPLanguages] = useState("");
  const [pImageUrls, setPImageUrls] = useState("");
  const [pImageUploads, setPImageUploads] = useState<string[]>([]);
  const [pImageUploadAssets, setPImageUploadAssets] = useState<ImageAsset[]>([]);
  const [pWebsite, setPWebsite] = useState("");
  const [pLocationAddress, setPLocationAddress] = useState("");
  const [pReceivingCountries, setPReceivingCountries] = useState<string[]>([]);
  const [pReceivingCountriesMode, setPReceivingCountriesMode] = useState<"all" | "only" | "except">("all");
  const [pTourismType, setPTourismType] = useState<"receptivo" | "emisivo">("receptivo");
  type ExtraDescription = {
    title: string;
    body: string;
    titleI18n: I18nRecord;
    bodyI18n: I18nRecord;
    lang: Lang;
    visibleInCard?: boolean;
    prompt?: string;
  };
  const [pExtraDescriptions, setPExtraDescriptions] = useState<ExtraDescription[]>([]);
  const [pProviderInfoLang, setPProviderInfoLang] = useState<Lang>("es");
  const [aiRefineState, setAiRefineState] = useState<{
    isOpen: boolean;
    fieldType: RefineFieldType;
    currentValue?: string;
    currentTitleValue?: string;
    initialPrompt?: string;
    blockIndex?: number;
  }>({
    isOpen: false,
    fieldType: "description",
  });
  const [directRefiningField, setDirectRefiningField] = useState<string | null>(null);
  const reformulateCountersRef = useRef<Record<string, number>>({});
  const [translatingAll, setTranslatingAll] = useState(false);
  const [activeDraftQueueIndex, setActiveDraftQueueIndex] = useState<number | null>(null);
  const activeScrapedFactsRef = useRef<{
    scrapedHeadings?: string[];
    scrapedParagraphs?: string[];
    scrapedTextContent?: string;
    rawPageTitle?: string;
    customTitlePrompt?: string;
    customDescPrompt?: string;
  }>({});
  const isManualForm = false;
  const [pProviderInfoI18n, setPProviderInfoI18n] = useState<I18nRecord>({ es: "" });
  const [pProviderRating, setPProviderRating] = useState("4");
  const [pProviderReviewCount, setPProviderReviewCount] = useState("0");
  const [pProviderCommentsUrl, setPProviderCommentsUrl] = useState("");
  const [pProviderStartYear, setPProviderStartYear] = useState("");
  const [pProviderActivity, setPProviderActivity] = useState("");
  const [pProviderType, setPProviderType] = useState("");
  const [pProviderActivities, setPProviderActivities] = useState<string[]>([]);
  const [pProviderTypes, setPProviderTypes] = useState<string[]>([]);
  const [pProviderModalities, setPProviderModalities] = useState<string[]>([]);
  const [pProviderOrigin, setPProviderOrigin] = useState("");
  const [pProviderLogo, setPProviderLogo] = useState("");
  const [pFieldsBase, setPFieldsBase] = useState<Record<string, any>>({});
  const [pSocialLinksDetailed, setPSocialLinksDetailed] = useState<SocialLinkDetail[]>([]);
  const [pExpirationDate, setPExpirationDate] = useState("");
  const [pExpirationTime, setPExpirationTime] = useState("");
  const [openTaxonomyTypePanels, setOpenTaxonomyTypePanels] = useState<Record<string, boolean>>({});
  const [openPublicationPanel, setOpenPublicationPanel] = useState<"category" | null>(null);
  const [expandedPublicationGroups, setExpandedPublicationGroups] = useState<Record<string, boolean>>({});
  const [pPrestaciones, setPPrestaciones] = useState<string[]>([]);
  const [pPrestacionCategory, setPPrestacionCategory] = useState("");
  const [pPrestacionDestinationCountries, setPPrestacionDestinationCountries] = useState<string[]>([]);
  const [pPrestacionHeroImage, setPPrestacionHeroImage] = useState("");
  const [pPrestacionHeroImageI18n, setPPrestacionHeroImageI18n] = useState<I18nRecord>({ es: "" });
  const [pPrestacionHeroTitleI18n, setPPrestacionHeroTitleI18n] = useState<I18nRecord>({ es: "" });
  const [pPrestacionHeroSubtitleI18n, setPPrestacionHeroSubtitleI18n] = useState<I18nRecord>({ es: "" });
  const [pPrestacionHeroInfoBlocks, setPPrestacionHeroInfoBlocks] = useState<PrestacionHeroInfoBlock[]>([createEmptyPrestacionHeroInfoBlock()]);
  const [pPrestacionRelatedIds, setPPrestacionRelatedIds] = useState<string[]>([]);
  const [pPrestacionRelatedSearch, setPPrestacionRelatedSearch] = useState("");
  const [pPrestacionRelatedCategory, setPPrestacionRelatedCategory] = useState("todas");
  const [pEditorMode, setPEditorMode] = useState<"publicacion" | "prestacion">("publicacion");
  const [pApprovedProviderSearch, setPApprovedProviderSearch] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentSectionTab, setPaymentSectionTab] = useState<"featured120" | "paid" | "pending" | "rejected" | "refunded">("featured120");
  const [approvedProviderPickerOpen, setApprovedProviderPickerOpen] = useState(false);
  const [approvedProviderExpandedEmail, setApprovedProviderExpandedEmail] = useState<string | null>(null);
  const [pPrestacionResources, setPPrestacionResources] = useState<PrestacionResource[]>([createEmptyPrestacionResource()]);
  const [pPrestacionSteps, setPPrestacionSteps] = useState<PrestacionStep[]>([createEmptyPrestacionStep()]);
  const [pPrestacionFaqs, setPPrestacionFaqs] = useState<PrestacionFaq[]>([createEmptyPrestacionFaq()]);
  const [pPrestacionColorBlocks, setPPrestacionColorBlocks] = useState<PrestacionColorBlock[]>([createEmptyPrestacionColorBlock()]);
  const [resourceItemDrafts, setResourceItemDrafts] = useState<Record<number, string>>({});
  const [resourceButtonDrafts, setResourceButtonDrafts] = useState<Record<number, { label: string; labelI18n: I18nRecord; url: string; style: "primary" | "secondary"; bgColor: string; textColor: string }>>({});

  const [pFilterOptionIds, setPFilterOptionIds] = useState<string[]>([]);
  const [savingCategory, setSavingCategory] = useState(false);
  const [savingFilterGroup, setSavingFilterGroup] = useState(false);
  const [savingPublication, setSavingPublication] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [oferenteDestinationMode, setOferenteDestinationMode] = useState<OferenteDestinationMode>("all");
  const [oferenteDestinationCountries, setOferenteDestinationCountries] = useState<string[]>([]);
  const [oferenteDestinationSaving, setOferenteDestinationSaving] = useState(false);
  const [oferenteDestinationSaved, setOferenteDestinationSaved] = useState(false);
  const [filterOptionError, setFilterOptionError] = useState<Record<string, string>>({});

  const categoryLockRef = useRef(false);
  const filterGroupLockRef = useRef(false);
  const filterOptionLockRef = useRef<Record<string, boolean>>({});
  const publicationLockRef = useRef(false);
  const publicationsTopRef = useRef<HTMLDivElement | null>(null);

  const roots = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const categoryBlocks = useMemo(
    () => [...filterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [filterGroups]
  );
  const rootCategoriesByBlock = useMemo(() => {
    const map = new Map<string, Category[]>();
    roots.forEach((category) => {
      const key = category.blockId ?? "__unassigned__";
      map.set(key, [...(map.get(key) ?? []), category]);
    });
    for (const [key, value] of map) {
      map.set(key, [...value].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || "")));
    }
    return map;
  }, [roots]);
  const filterGroupById = useMemo(() => {
    const map = new Map<string, FilterGroup>();
    filterGroups.forEach((group) => map.set(group.id, group));
    return map;
  }, [filterGroups]);
  const categoryTaxonomyTypeByLabel = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => {
      if (c.description) map.set(c.description, c.taxonomyType);
    });
    return map;
  }, [categories]);
  const childrenBy = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of categories) {
      if (c.parentId) m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]);
    }
    for (const [k, arr] of m) arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
    return m;
  }, [categories]);

  const parentSelectedTaxonomyType = useMemo(() => {
    if (!catParentId) return "";
    return categories.find((c) => c.id === catParentId)?.taxonomyType ?? "";
  }, [catParentId, categories]);

  const showCategoryParentSelector = useMemo(() => {
    if (catParentId) return true;
    if (!editingCategoryId) return false;
    const editingCategory = categories.find((category) => category.id === editingCategoryId);
    return Boolean(editingCategory?.parentId);
  }, [catParentId, editingCategoryId, categories]);

  const statusLabel = (value: string) => {
    const map: Record<string, string> = {
      active: "Activo",
      draft: "Borrador",
      paused: "Pausado",
      hidden: "Oculto",
      rejected: "Rechazado",
      needs_info: "Falta info",
    };
    return map[value] ?? value;
  };

  const linkKindOptions = [
    { value: "linkedin", label: "LinkedIn" },
    { value: "facebook", label: "Facebook" },
    { value: "instagram", label: "Instagram" },
    { value: "tiktok", label: "TikTok" },
    { value: "youtube", label: "YouTube" },
    { value: "whatsapp", label: "WhatsApp" },
    { value: "email", label: "Email" },
    { value: "web", label: "Web" },
    { value: "other", label: "Otro" },
  ];

  const buildExpirationIso = () => {
    const normalizedDate = String(pExpirationDate ?? "").trim();
    if (!normalizedDate) return null;

    const [yearText, monthText, dayText] = normalizedDate.split("-");
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;

    const normalizedTime = String(pExpirationTime ?? "").trim();
    const [hourText = "23", minuteText = "59"] = normalizedTime ? normalizedTime.split(":") : [];
    const hour = Number(hourText);
    const minute = Number(minuteText);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;

    const localDate = new Date(year, month - 1, day, hour, minute, 0, 0);
    if (Number.isNaN(localDate.getTime())) return null;
    return localDate.toISOString();
  };

  const setEditingLang = (lang: Lang) => {
    setPLang(lang);
    setPProviderInfoLang(lang);
    window.setTimeout(() => {
      publicationsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  };

  useEffect(() => {
    if (!pCountry.trim()) return;
    if (pHeadquarterCountry.trim()) return;
    setPHeadquarterCountry(pCountry);
  }, [pCountry, pHeadquarterCountry]);

  useEffect(() => {
    if (catParentId) {
      setCatTaxonomyType("inherit");
      const parentCategory = categories.find((c) => c.id === catParentId);
      if (parentCategory?.blockId) setCatBlockId(parentCategory.blockId);
      return;
    }
    if (catTaxonomyType === "inherit") setCatTaxonomyType("inherit");
  }, [catParentId, categories]);

  async function refresh() {
    const [cats, groups, pubs, services, reportsData, oferenteDestinations, dashboardHistory, promoCodesData, featuredPlanPricesData, dlocalSubscriptionPlansData, travelServicePaymentsData] = await Promise.all([
      api<{ ok: true; items: Category[] }>(`/api/categories?t=${Date.now()}`).then((d) => d.items),
      api<{ ok: true; groups: FilterGroup[] }>("/api/admin/filters").then((d) => d.groups),
      api<{ ok: true; items: Publication[] }>("/api/admin/publications?media=compact").then((d) => unpackPublicationList(d).items),
      api<{ ok: true; items: TravelService[] }>("/api/travel-services").then((d) => d.items),
      api<{ ok: true; items: ReportItem[] }>("/api/reports").then((d) => d.items),
      api<{ ok: true; mode?: OferenteDestinationMode; countries?: string[] }>("/api/admin/oferente-destinations").catch(() => ({ ok: true, mode: "all", countries: [] })),
      api<{
        ok: true;
        serviceHistory?: DashboardServiceHistory[];
        publicationHistory?: DashboardPublicationHistory[];
        passportSelections?: DashboardPassportSelection[];
        destinationSearches?: DashboardDestinationSearch[];
      }>("/api/admin/dashboard-history").catch(() => ({ ok: true, serviceHistory: [], publicationHistory: [], passportSelections: [], destinationSearches: [] })),
      api<{ ok: true; items: PromoCodeItem[] }>("/api/admin/promo-codes").catch(() => ({ ok: true, items: [] })),
      api<{ ok: true; items: FeaturedPlanPriceItem[] }>("/api/admin/featured-plan-prices").catch(() => ({ ok: true, items: [] })),
      api<{ ok: true; items: DlocalSubscriptionPlanItem[] }>("/api/admin/dlocal-subscription-plans").catch(() => ({ ok: true, items: [] })),
      api<{ ok: true; items: TravelServicePaymentItem[] }>("/api/admin/travel-service-payments").catch(() => ({ ok: true, items: [] })),
    ]);

    setCategories(cats);
    setFilterGroups(
      groups
        .filter((group) => group.key !== "oferente_destination_availability")
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    );
    setPublications(pubs);
    setTravelServices(services);
    setReports(reportsData);
    setDashboardServiceHistory(Array.isArray(dashboardHistory?.serviceHistory) ? dashboardHistory.serviceHistory : []);
    setDashboardPublicationHistory(Array.isArray(dashboardHistory?.publicationHistory) ? dashboardHistory.publicationHistory : []);
    setDashboardPassportSelections(Array.isArray(dashboardHistory?.passportSelections) ? dashboardHistory.passportSelections : []);
    setDashboardDestinationSearches(Array.isArray(dashboardHistory?.destinationSearches) ? dashboardHistory.destinationSearches : []);
    setPromoCodes(Array.isArray(promoCodesData?.items) ? promoCodesData.items : []);
    setFeaturedPlanPrices(Array.isArray(featuredPlanPricesData?.items) ? featuredPlanPricesData.items : []);
    setDlocalSubscriptionPlans(Array.isArray(dlocalSubscriptionPlansData?.items) ? dlocalSubscriptionPlansData.items : []);
    setTravelServicePayments(Array.isArray(travelServicePaymentsData?.items) ? travelServicePaymentsData.items : []);
    setOferenteDestinationMode(oferenteDestinations?.mode === "some" ? "some" : "all");
    setOferenteDestinationCountries(
      Array.isArray(oferenteDestinations?.countries)
        ? oferenteDestinations.countries.map((entry) => String(entry ?? "").trim()).filter(Boolean)
        : []
    );
    setExpandedBlocks({});
    setExpandedCategories({});
  }

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        await refresh();
      } catch (error) {
        console.error("No se pudo cargar el panel admin", error);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/countries")
      .then((res) => res.json())
      .then((payload) => {
        if (!active) return;
        const items = Array.isArray(payload?.items) ? payload.items : [];
        const names = Array.isArray(items)
          ? items
              .map((entry: any) =>
                firstNonEmpty(
                  entry?.translations?.spa?.common,
                  entry?.translations?.es?.common,
                  entry?.name?.common
                )
              )
              .filter(Boolean)
          : [];
        const unique = Array.from(new Set(names.map((name: string) => String(name).trim()))).sort((a, b) => a.localeCompare(b));
        setCountryCatalog(unique);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function applyOferenteDestinationConfig() {
    try {
      setOferenteDestinationSaving(true);
      setOferenteDestinationSaved(false);
      const payload = {
        mode: oferenteDestinationMode,
        countries: oferenteDestinationMode === "some" ? oferenteDestinationCountries : [],
      };
      const response = await api<{ ok: true; mode?: OferenteDestinationMode; countries?: string[] }>(
        "/api/admin/oferente-destinations",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      setOferenteDestinationMode(response?.mode === "some" ? "some" : "all");
      setOferenteDestinationCountries(
        Array.isArray(response?.countries)
          ? response.countries.map((entry) => String(entry ?? "").trim()).filter(Boolean)
          : []
      );
      setOferenteDestinationSaved(true);
      window.setTimeout(() => setOferenteDestinationSaved(false), 3500);
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "No se pudo aplicar la configuración.");
      window.setTimeout(() => setSaveMessage(""), 3500);
    } finally {
      setOferenteDestinationSaving(false);
    }
  }

  const normalizeBlockKey = (input: string) => {
    const clean = input
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
    if (["precio", "price", "preco", "prezzo"].includes(clean)) return "price";
    return clean;
  };
  const slugifyFilterValue = (input: string) =>
    String(input ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  const normalizeComparable = (input: string) =>
    String(input ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim();
  const normalizeTaxonomyTypeAlias = (input: string) => {
    const normalized = normalizeBlockKey(input || "default");
    if (["voluntariado", "voluntario", "voluntariados", "destino", "destinos"].includes(normalized)) return "categoria";
    return normalized;
  };
  const formatAdminTaxonomyTypeLabel = (input: string) => {
    switch (normalizeTaxonomyTypeAlias(input || "categoria")) {
      case "categoria":
        return "Categoría";
      case "prestacion":
        return "Prestación";
      case "idiomas":
        return "Idiomas";
      case "modalidad":
        return "Modalidad";
      case "actividad":
        return "Actividad";
      case "tipos":
        return "Tipos";
      default: {
        const trimmed = String(input ?? "").trim();
        return trimmed ? `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}` : "Categoría";
      }
    }
  };
  const formatAdminBlockLabel = (label: string, taxonomyType: string) => {
    const trimmedLabel = String(label ?? "").trim();
    if (!trimmedLabel) return formatAdminTaxonomyTypeLabel(taxonomyType);
    return normalizeComparable(trimmedLabel) === normalizeComparable(taxonomyType)
      ? formatAdminTaxonomyTypeLabel(taxonomyType)
      : trimmedLabel;
  };

  const priceSymbolByCurrency: Record<string, string> = {
    ARS: "$",
    USD: "US$",
    EUR: "€",
    BRL: "R$",
    JPY: "¥",
    GBP: "£",
  };

  const createEmptyBlockCategoryDraft = (
    parentDraftId = "",
    visibleInCardDefault = false,
  ): BlockCategoryDraft => ({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    lang: "es",
    parentDraftId,
    taxonomyType: "inherit",
    isPublicVisible: true,
    isPrimaryCategory: false,
    visibleInCard: !parentDraftId && visibleInCardDefault,
    iconImageUrl: "",
    cardImageUrl: "",
    nameI18n: { es: "", en: "", pt: "", it: "" },
  });

  const addBlockCategoryDraft = (parentDraftId = "") => {
    setBlockCategoryDrafts((prev) => [
      ...prev,
      createEmptyBlockCategoryDraft(parentDraftId, blockVisibleInCard),
    ]);
  };

  const updateBlockCategoryDraft = (draftId: string, updater: (prev: BlockCategoryDraft) => BlockCategoryDraft) => {
    setBlockCategoryDrafts((prev) => prev.map((item) => (item.id === draftId ? updater(item) : item)));
  };

  const removeBlockCategoryDraft = (draftId: string) => {
    setBlockCategoryDrafts((prev) => {
      const descendantIds = new Set<string>([draftId]);
      let changed = true;
      while (changed) {
        changed = false;
        prev.forEach((item) => {
          if (!descendantIds.has(item.id) && item.parentDraftId && descendantIds.has(item.parentDraftId)) {
            descendantIds.add(item.id);
            changed = true;
          }
        });
      }
      return prev.filter((item) => !descendantIds.has(item.id));
    });
  };

  const blockDraftChildrenByParent = useMemo(() => {
    const map = new Map<string, BlockCategoryDraft[]>();
    blockCategoryDrafts.forEach((draft) => {
      const key = draft.parentDraftId || "__root__";
      map.set(key, [...(map.get(key) ?? []), draft]);
    });
    return map;
  }, [blockCategoryDrafts]);

  const blockRootDrafts = useMemo(
    () => blockCategoryDrafts.filter((draft) => !draft.parentDraftId),
    [blockCategoryDrafts]
  );

  async function addCategory() {
    if (savingCategory || categoryLockRef.current) return;
    categoryLockRef.current = true;
    const baseDescription = firstNonEmpty(catI18n.es);
    if (!baseDescription) {
      setCatError("El nombre en Español es obligatorio.");
      categoryLockRef.current = false;
      return;
    }
    const selectedBlockId = catBlockId;
    if (!catParentId && !selectedBlockId) {
      setCatError("Tenés que seleccionar un bloque para la categoría.");
      categoryLockRef.current = false;
      return;
    }
    setCatError("");
    setSavingCategory(true);

    const parentId = catParentId || null;
    const parentCategory = parentId ? categories.find((c) => c.id === parentId) : null;
    const resolvedBlockId = parentCategory?.blockId ?? (selectedBlockId || null);
    const resolvedBlockTaxonomyType = resolvedBlockId ? String(filterGroupById.get(resolvedBlockId)?.taxonomyType ?? "").trim() : "";

    let taxonomyType = catTaxonomyType;
    if (parentId) {
      taxonomyType = catTaxonomyType === "inherit" ? parentSelectedTaxonomyType || resolvedBlockTaxonomyType || "categoria" : catTaxonomyType;
    }

    if (["inherit", "default", "predeterminado", ""].includes(String(taxonomyType ?? "").trim().toLowerCase())) {
      taxonomyType = parentSelectedTaxonomyType || resolvedBlockTaxonomyType || "categoria";
    }

    try {
      const resolvedCatIconImageUrl = catIsPrimaryCategory ? (catIconImageUrl.trim() || null) : null;
      const resolvedCatCardImageUrl = catIsPrimaryCategory ? (catCardImageUrl.trim() || null) : null;
      const payload = {
        description: baseDescription,
        descriptionI18n: {
          ...catI18n,
          es: baseDescription,
        },
        taxonomyType,
        parentId,
        blockId: resolvedBlockId,
        order: editingCategoryId
          ? categories.find((category) => category.id === editingCategoryId)?.order ?? 0
          : (() => {
              const siblingMax = categories
                .filter((category) => (category.parentId ?? null) === parentId && (category.blockId ?? null) === (resolvedBlockId ?? null))
                .reduce((max, category) => Math.max(max, Number(category.order ?? 0)), -1);
              return siblingMax + 1;
            })(),
        isPublicVisible: catIsPublicVisible,
        isPrimaryCategory: catIsPrimaryCategory,
        visibleInCard: catIsPrimaryCategory,
        iconImageUrl: editingCategoryId
          ? catIsPrimaryCategory
            ? (catIconImageTouched ? resolvedCatIconImageUrl : undefined)
            : null
          : resolvedCatIconImageUrl,
        cardImageUrl: editingCategoryId
          ? catIsPrimaryCategory
            ? (catCardImageTouched ? resolvedCatCardImageUrl : undefined)
            : null
          : resolvedCatCardImageUrl,
      };

      if (editingCategoryId) {
        await api(`/api/admin/categories/${encodeURIComponent(editingCategoryId)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await api("/api/admin/categories", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });

        try {
          const selectedBlock = resolvedBlockId ? filterGroupById.get(resolvedBlockId) : null;
          if (selectedBlock?.key === "price" && catPriceMin && catPriceMax) {
            const min = Number(catPriceMin);
            const max = Number(catPriceMax);
            if (Number.isFinite(min) && Number.isFinite(max) && min <= max) {
              const currency = String(catPriceCurrency || "ARS").trim().toUpperCase();
              const symbol = priceSymbolByCurrency[currency] ?? `${currency} `;
              await api("/api/admin/filter-options", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  groupId: selectedBlock.id,
                  label: `${symbol}${min} - ${symbol}${max}`,
                  labelI18n: { es: `${symbol}${min} - ${symbol}${max}` },
                  value: `${min}-${max}`,
                }),
              });

              const currencyOptionValue = `currency:${currency}`;
              const existsCurrencyOption = (selectedBlock.options ?? []).some(
                (option) => option.value.toLowerCase() === currencyOptionValue.toLowerCase()
              );
              if (!existsCurrencyOption) {
                await api("/api/admin/filter-options", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    groupId: selectedBlock.id,
                    label: currency,
                    labelI18n: { es: currency },
                    value: currencyOptionValue,
                  }),
                });
              }
            }
          } else if (selectedBlock) {
            const parentOptionId = parentCategory
              ? (selectedBlock.options ?? []).find((option) => option.label === parentCategory.description)?.id ?? ""
              : "";
            const alreadyExists = (selectedBlock.options ?? []).some(
              (option) => option.label === baseDescription && (option.parentId ?? "") === parentOptionId
            );
            if (!alreadyExists) {
              const fallback = Date.now().toString(36);
              const baseValue = slugifyFilterValue(baseDescription) || `opt-${fallback}`;
              const siblingValues = new Set(
                (selectedBlock.options ?? [])
                  .filter((option) => (option.parentId ?? "") === parentOptionId)
                  .map((option) => String(option.value ?? "").toLowerCase())
              );
              let value = baseValue;
              let suffix = 2;
              while (siblingValues.has(value.toLowerCase())) {
                value = `${baseValue}-${suffix}`;
                suffix += 1;
              }
              await api("/api/admin/filter-options", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  groupId: selectedBlock.id,
                  label: baseDescription,
                  labelI18n: {
                    ...catI18n,
                    es: baseDescription,
                  },
                  value,
                  parentId: parentOptionId || null,
                }),
              });
            }
          }
        } catch (syncError) {
          console.warn("Categoría creada, pero no se pudo sincronizar la opción en el bloque.", syncError);
        }
      }

      setCatI18n({ es: "" });
      setCatParentId("");
      setCatBlockId("");
      setEditingCategoryId(null);
      setCatPriceMin("");
      setCatPriceMax("");
      setCatPriceCurrency("ARS");
      setCatIsPublicVisible(true);
      setCatIsPrimaryCategory(false);
      setCatIconImageUrl("");
      setCatCardImageUrl("");
      setCatIconImageTouched(false);
      setCatCardImageTouched(false);
      setShowCategoryModal(false);
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo guardar la categoría.";
      setCatError(message);
      return;
    } finally {
      setSavingCategory(false);
      categoryLockRef.current = false;
    }
  }

  async function saveBlockFromModal() {
    if (savingFilterGroup || filterGroupLockRef.current) return;
    filterGroupLockRef.current = true;
    const label = firstNonEmpty(blockLabelI18n.es);
    if (!label) {
      setBlockError("El nombre del bloque en Español es obligatorio.");
      filterGroupLockRef.current = false;
      return;
    }
    setBlockError("");
    setSavingFilterGroup(true);

    try {
      const normalizedKey = normalizeBlockKey(label);
      const blockType = normalizedKey === "price" ? "range" : "multi";
      let savedBlockId = editingBlockId ?? "";
      if (editingBlockId) {
        await api(`/api/admin/filter-groups/${encodeURIComponent(editingBlockId)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            label,
            labelI18n: { ...blockLabelI18n, es: label },
            imageUrl: blockImageUrl.trim() || null,
            taxonomyType: blockTaxonomyType,
            isPublicVisible: blockIsPublicVisible,
            visibleInCard: blockVisibleInCard,
            type: blockType,
          }),
        });
        savedBlockId = editingBlockId;
      } else {
        const maxOrder = filterGroups.reduce((acc, group) => Math.max(acc, group.order ?? 0), 0);
        const createdGroup = await api<{ ok: true; group: FilterGroup }>("/api/admin/filters", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            key: normalizedKey,
            label,
            labelI18n: { ...blockLabelI18n, es: label },
            imageUrl: blockImageUrl.trim() || null,
            type: blockType,
            taxonomyType: blockTaxonomyType,
            isPublicVisible: blockIsPublicVisible,
            visibleInCard: blockVisibleInCard,
            order: maxOrder + 1,
          }),
        });
        savedBlockId = createdGroup.group.id;
      }

      if (!editingBlockId && savedBlockId && blockCategoryDrafts.length) {
        const normalizedDrafts = blockCategoryDrafts.map((draft) => ({
          ...draft,
          visibleInCard: blockVisibleInCard ? draft.visibleInCard : false,
        }));
        const draftById = new Map(normalizedDrafts.map((draft) => [draft.id, draft]));
        const draftIdsByParent = new Map<string, string[]>();
        normalizedDrafts.forEach((draft) => {
          const key = draft.parentDraftId || "__root__";
          draftIdsByParent.set(key, [...(draftIdsByParent.get(key) ?? []), draft.id]);
        });
        const createdCategoryIdByDraftId = new Map<string, string>();
        const createdTaxonomyTypeByDraftId = new Map<string, string>();
        const createdFilterOptionIdByDraftId = new Map<string, string>();
        const siblingValuesByParent = new Map<string, Set<string>>();
        const pendingDraftIds = new Set(blockCategoryDrafts.map((draft) => draft.id));
        const isPriceBlock = normalizedKey === "price";

        for (let guard = 0; guard < 200 && pendingDraftIds.size > 0; guard += 1) {
          let progressed = false;
          for (const draftId of Array.from(pendingDraftIds)) {
            const draft = draftById.get(draftId);
            if (!draft) {
              pendingDraftIds.delete(draftId);
              continue;
            }

            const baseDescription = firstNonEmpty(draft.nameI18n.es);
            if (!baseDescription) {
              pendingDraftIds.delete(draftId);
              continue;
            }

            const parentDraftId = draft.parentDraftId || "";
            if (parentDraftId && !createdCategoryIdByDraftId.has(parentDraftId)) continue;

            const parentId = parentDraftId ? createdCategoryIdByDraftId.get(parentDraftId) ?? null : null;
            const siblingKey = parentDraftId || "__root__";
            const siblingDraftIds = draftIdsByParent.get(siblingKey) ?? [];
            const order = Math.max(0, siblingDraftIds.indexOf(draftId));
            const normalizedDraftTaxonomy = normalizeTaxonomyTypeAlias(draft.taxonomyType || "");
            const inheritedTaxonomy = parentDraftId
              ? createdTaxonomyTypeByDraftId.get(parentDraftId) || blockTaxonomyType || "categoria"
              : blockTaxonomyType || "categoria";
            const taxonomyType = ["inherit", "default", "predeterminado", ""].includes(normalizedDraftTaxonomy)
              ? inheritedTaxonomy
              : normalizedDraftTaxonomy;

            const createdCategory = await api<{ ok: true; item: Category }>("/api/admin/categories", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                description: baseDescription,
                descriptionI18n: {
                  ...draft.nameI18n,
                  es: baseDescription,
                },
                taxonomyType,
                parentId,
                blockId: savedBlockId,
                order,
                isPublicVisible: draft.isPublicVisible,
                isPrimaryCategory: draft.isPrimaryCategory,
                visibleInCard: draft.visibleInCard,
                iconImageUrl: draft.visibleInCard ? (draft.iconImageUrl.trim() || null) : null,
                cardImageUrl: draft.visibleInCard ? (draft.cardImageUrl.trim() || null) : null,
              }),
            });

            createdCategoryIdByDraftId.set(draftId, createdCategory.item.id);
            createdTaxonomyTypeByDraftId.set(draftId, taxonomyType);

            if (!isPriceBlock) {
              const parentOptionId = parentDraftId ? createdFilterOptionIdByDraftId.get(parentDraftId) ?? "" : "";
              const siblingKey = parentOptionId || "__root__";
              if (!siblingValuesByParent.has(siblingKey)) siblingValuesByParent.set(siblingKey, new Set());
              const siblingValues = siblingValuesByParent.get(siblingKey)!;
              const fallback = Date.now().toString(36);
              const baseValue = slugifyFilterValue(baseDescription) || `opt-${fallback}`;
              let value = baseValue;
              let suffix = 2;
              while (siblingValues.has(value.toLowerCase())) {
                value = `${baseValue}-${suffix}`;
                suffix += 1;
              }
              siblingValues.add(value.toLowerCase());

              const createdOption = await api<{ ok: true; option: FilterOption }>("/api/admin/filter-options", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  groupId: savedBlockId,
                  label: baseDescription,
                  labelI18n: {
                    ...draft.nameI18n,
                    es: baseDescription,
                  },
                  value,
                  parentId: parentOptionId || null,
                }),
              });
              createdFilterOptionIdByDraftId.set(draftId, createdOption.option.id);
            }

            pendingDraftIds.delete(draftId);
            progressed = true;
          }
          if (!progressed) break;
        }
      }

      setBlockLabelI18n({ es: "" });
      setBlockImageUrl("");
      setBlockTaxonomyType("categoria");
      setBlockIsPublicVisible(true);
      setBlockVisibleInCard(false);
      setInitialBlockVisibleInCard(false);
      setBlockCategoryDrafts([]);
      setEditingBlockId(null);
      setShowCategoryModal(false);
      await refresh();
    } finally {
      setSavingFilterGroup(false);
      filterGroupLockRef.current = false;
    }
  }

  async function deleteCategory(id: string) {
    const category = categories.find((item) => item.id === id);
    const name = category?.description ? `"${category.description}"` : "esta categoría";
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar categoría",
      message: `¿Seguro que querés eliminar la categoría ${name}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        await api(`/api/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
        await refresh();
      },
    });
  }

  const openCreateCategoryModal = (parentId = "", blockId = "") => {
    const shouldStartAsPrimaryCategory = Boolean(
      blockId &&
      !parentId &&
    categories.some((category) => category.blockId === blockId && (category.visibleInCard ?? category.isPrimaryCategory) === true)
    );
    setCategoryModalMode("category");
    setCatError("");
    setEditingCategoryId(null);
    setEditingBlockId(null);
    setCatParentId(parentId);
    setCatBlockId(blockId);
    setCatTaxonomyType("inherit");
    setCatI18n({ es: "", en: "", pt: "", it: "" });
    setCatPriceMin("");
    setCatPriceMax("");
    setCatPriceCurrency("ARS");
    setCatIsPublicVisible(true);
    setCatIsPrimaryCategory(shouldStartAsPrimaryCategory);
    setCatIconImageUrl("");
    setCatCardImageUrl("");
    setCatIconImageTouched(false);
    setCatCardImageTouched(false);
    setShowCategoryModal(true);
  };

  const openCreateBlockModal = () => {
    setCategoryModalMode("block");
    setEditingCategoryId(null);
    setEditingBlockId(null);
    setBlockError("");
    setBlockLabelI18n({ es: "", en: "", pt: "", it: "" });
    setBlockImageUrl("");
    setBlockTaxonomyType("categoria");
    setBlockIsPublicVisible(true);
    setBlockVisibleInCard(false);
    setInitialBlockVisibleInCard(false);
    setBlockCategoryDrafts([]);
    setShowCategoryModal(true);
  };

  const openEditCategoryModal = (category: Category) => {
    setCategoryModalMode("category");
    setEditingCategoryId(category.id);
    setEditingBlockId(null);
    setCatParentId(category.parentId ?? "");
    setCatBlockId(category.blockId ?? "");
    setCatTaxonomyType(category.taxonomyType || "inherit");
    setCatI18n((category.descriptionI18n as I18nRecord) ?? { es: category.description });
    setCatPriceMin("");
    setCatPriceMax("");
    setCatPriceCurrency("ARS");
    setCatIsPublicVisible(category.isPublicVisible !== false);
    setCatIsPrimaryCategory(category.isPrimaryCategory === true);
    setCatIconImageUrl(category.iconImageUrl ?? "");
    setCatCardImageUrl(category.cardImageUrl ?? "");
    setCatIconImageTouched(false);
    setCatCardImageTouched(false);
    setShowCategoryModal(true);
  };

  const openEditBlockModal = (group: FilterGroup) => {
    setCategoryModalMode("block");
    setEditingBlockId(group.id);
    setEditingCategoryId(null);
    setBlockLang("es");
    const nextBlockLabelI18n = { es: "", en: "", pt: "", it: "", ...((group.labelI18n as I18nRecord) ?? { es: group.label }) };
    const rawSpanishLabel = String(nextBlockLabelI18n.es || group.label || "").trim();
    const taxonomyAlias = normalizeTaxonomyTypeAlias(group.taxonomyType ?? "categoria");
    if (normalizeComparable(rawSpanishLabel) === normalizeComparable(taxonomyAlias)) {
      nextBlockLabelI18n.es = formatAdminTaxonomyTypeLabel(taxonomyAlias);
    }
    setBlockLabelI18n(nextBlockLabelI18n);
    setBlockImageUrl(group.imageUrl ?? "");
    setBlockTaxonomyType(group.taxonomyType ?? "categoria");
    setBlockIsPublicVisible(group.isPublicVisible !== false);
    const hasVisibleInCard = group.visibleInCard === true;
    setBlockVisibleInCard(hasVisibleInCard);
    setInitialBlockVisibleInCard(hasVisibleInCard);
    setBlockCategoryDrafts([]);
    setShowCategoryModal(true);
  };

  async function addFilterGroup() {
    if (savingFilterGroup || filterGroupLockRef.current) return;
    filterGroupLockRef.current = true;
    const label = firstNonEmpty(fgLabelI18n.es, fgLabel);
    const slugify = (input: string) =>
      input
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");
    const key = slugify(label);
    const maxOrder = filterGroups.reduce((acc, group) => Math.max(acc, group.order ?? 0), 0);
    const order = maxOrder + 1;

    if (!key || !label) {
      setFgError("El nombre en Español es obligatorio.");
      filterGroupLockRef.current = false;
      return;
    }
    setFgError("");

    setSavingFilterGroup(true);
    try {
      await api("/api/admin/filters", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          key,
          label,
          labelI18n: {
            ...fgLabelI18n,
            es: label,
          },
          order,
          type: "multi",
          taxonomyType: fgTaxonomyType,
          isProfileBlock: fgIsProfileBlock,
        }),
      });

      setFgLabel("");
      setFgLabelI18n({ es: "" });
      setFgTaxonomyType("default");
      setFgIsProfileBlock(false);
      await refresh();
    } finally {
      setSavingFilterGroup(false);
      filterGroupLockRef.current = false;
    }
  }

  async function deleteFilterGroup(id: string) {
    const block = filterGroups.find((group) => group.id === id);
    if (block?.key === "price") {
      window.alert("El bloque Precio es obligatorio y no se puede eliminar.");
      return;
    }
    const name = block?.label ? `"${block.label}"` : "este bloque";
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar bloque",
      message: `¿Seguro que querés eliminar el bloque ${name}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        await api(`/api/admin/filters?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await refresh();
      },
    });
  }

  const getFoDraft = (groupId: string) => foDrafts[groupId] ?? defaultFilterOptionDraft;

  const updateFoDraft = (groupId: string, updater: (draft: FilterOptionDraft) => FilterOptionDraft) => {
    setFoDrafts((prev) => ({
      ...prev,
      [groupId]: updater(prev[groupId] ?? defaultFilterOptionDraft),
    }));
  };

  async function addFilterOption(groupId: string) {
    if (!groupId) return;
    if (filterOptionLockRef.current[groupId]) return;
    filterOptionLockRef.current[groupId] = true;
    const draft = getFoDraft(groupId);
    const label = firstNonEmpty(draft.labelI18n.es, draft.labelI18n[fgLang]);
    const slugify = (input: string) =>
      input
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");
    const value = draft.value.trim() || slugify(label);
    const group = filterGroups.find((item) => item.id === groupId);
    const maxOrder = (group?.options ?? []).reduce((acc, opt) => Math.max(acc, opt.order ?? 0), 0);
    const order = maxOrder + 1;
    const parentId = draft.parentId || null;
    if (!label || !value) {
      setFilterOptionError((prev) => ({ ...prev, [groupId]: "El label en Español es obligatorio." }));
      filterOptionLockRef.current[groupId] = false;
      return;
    }
    setFilterOptionError((prev) => ({ ...prev, [groupId]: "" }));

    try {
      await api("/api/admin/filter-options", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          groupId,
          label,
          labelI18n: {
            ...draft.labelI18n,
            es: label,
          },
          value,
          order,
          parentId,
        }),
      });

      setFoDrafts((prev) => ({
        ...prev,
        [groupId]: { ...defaultFilterOptionDraft },
      }));
      await refresh();
    } finally {
      filterOptionLockRef.current[groupId] = false;
    }
  }

  async function deleteFilterOption(id: string) {
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar opción de filtro",
      message: "¿Seguro que querés eliminar esta opción de filtro? Esta acción no se puede deshacer.",
      onConfirm: async () => {
        await api(`/api/admin/filter-options?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await refresh();
      },
    });
  }

  function toggleFilterOption(optionId: string, checked: boolean) {
    setPFilterOptionIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(optionId);
      else next.delete(optionId);
      return Array.from(next);
    });
  }

  async function handleImageUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const next = await Promise.all(Array.from(files).map((file) => uploadPublicationImage(file)));
    setPImageUploads((prev) => [...prev, ...next.map((asset) => asset.url)]);
    setPImageUploadAssets((prev) => [...prev, ...next]);
  }

  async function handleProviderLogoUpload(file: File | null) {
    if (!file) return;
    const next = await uploadPublicationImage(file);
    setPProviderLogo(next.url);
    setPFieldsBase((prev) => ({ ...prev, providerLogoAsset: next }));
  }

  useEffect(() => {
    if (isNewPublicationPage || section !== "publicaciones") return;
    const message = sessionStorage.getItem("publicationSaved");
    if (message) {
      setSaveMessage(message);
      sessionStorage.removeItem("publicationSaved");
    }
  }, [isNewPublicationPage, section]);

  async function uploadPublicationImage(file: File) {
    try {
      return await uploadImageToCloudinary(file, { folder: "admin/publications", maxSizeMB: 0.65, maxWidthOrHeight: 1600 });
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "No se pudo subir la imagen.");
      throw error;
    }
  }

  async function createPublication() {
    if (savingPublication || publicationLockRef.current) return;
    publicationLockRef.current = true;
    const prestacionHeroTitle = firstNonEmptyI18n(pPrestacionHeroTitleI18n);
    const isPrestacion = Boolean(pPrestacionCategory.trim() || prestacionHeroTitle || (editingId && pPrimaryGroupKey === "prestacion"));
    const fallbackPrestacionTitle = firstNonEmpty(
      pPrestacionResources[0]?.title,
      pPrestacionSteps[0]?.title,
      pPrestacionFaqs[0]?.question,
      "Prestación"
    );
    const fallbackPrestacionDescription = firstNonEmpty(
      pPrestacionResources[0]?.subtitle,
      pPrestacionColorBlocks[0]?.text,
      pPrestacionSteps[0]?.subtitle,
      "Contenido de prestación"
    );
    const title = isPrestacion
      ? firstNonEmpty(pPrestacionHeroTitleI18n.es, prestacionHeroTitle, fallbackPrestacionTitle, pTitleI18n.es, pTitle)
      : firstNonEmpty(pTitleI18n.es, pTitle);
    const titleI18n = isPrestacion
      ? { ...pTitleI18n, ...pPrestacionHeroTitleI18n, es: title }
      : { ...pTitleI18n, es: title };
    const description = isPrestacion
      ? firstNonEmpty(pPrestacionHeroSubtitleI18n.es, pDescriptionI18n.es, pDescription, fallbackPrestacionDescription)
      : firstNonEmpty(pDescriptionI18n.es, pDescription);
    if (!title || !description) {
      setSaveMessage(pEditorMode === "prestacion" ? "Completá el título del hero o seleccioná la prestación vinculada." : "Título y descripción en Español son obligatorios.");
      publicationLockRef.current = false;
      return;
    }
    try {
      if (isPrestacion) {
        const localizedImages = [pPrestacionHeroImageI18n, ...pPrestacionResources.map(card => card.imageI18n), ...pPrestacionSteps.map(step => step.imageI18n)];
        await validatePublicationImages([...localizedImages.flatMap(images => Object.values(images || {})), pPrestacionHeroImage, ...pPrestacionResources.map(card => card.image), ...pPrestacionSteps.map(step => step.image)]);
      }
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "Revisá la imagen de la prestación.");
      publicationLockRef.current = false;
      return;
    }
    setSaveMessage("");
    setSavingPublication(true);

    // Si el usuario olvidó traducir previamente a multilenguaje (EN, PT, IT), traducir automáticamente antes de publicar
    let effectiveTitleI18n = titleI18n;
    let effectiveDescI18n = {
      ...pDescriptionI18n,
      ...(isPrestacion ? pPrestacionHeroSubtitleI18n : {}),
      es: description,
    };
    let effectiveProviderInfoI18n = pProviderInfoI18n;
    let effectiveExtraDescriptions = pExtraDescriptions;
    let effectiveSocialLinksDetailed = pSocialLinksDetailed;

    if (
      isPublicationMissingTranslations({
        title,
        titleI18n: effectiveTitleI18n,
        description,
        descriptionI18n: effectiveDescI18n,
        providerInfoI18n: effectiveProviderInfoI18n,
        extraDescriptions: effectiveExtraDescriptions,
        socialLinksDetailed: effectiveSocialLinksDetailed,
      })
    ) {
      setTranslatingAll(true);
      setSaveMessage("🌐 Traduciendo automáticamente a multilenguaje (EN, PT, IT)...");
      try {
        const customKey = readValidStoredAiApiKey();
        const translated = await ensurePublicationTranslations(
          {
            title,
            titleI18n: effectiveTitleI18n,
            description,
            descriptionI18n: effectiveDescI18n,
            providerInfoI18n: effectiveProviderInfoI18n,
            extraDescriptions: effectiveExtraDescriptions,
            socialLinksDetailed: effectiveSocialLinksDetailed,
          },
          { apiKey: customKey }
        );

        if (translated.titleI18n) {
          effectiveTitleI18n = translated.titleI18n;
          setPTitleI18n(translated.titleI18n);
        }
        if (translated.descriptionI18n) {
          effectiveDescI18n = translated.descriptionI18n;
          setPDescriptionI18n(translated.descriptionI18n);
        }
        if (translated.providerInfoI18n) {
          effectiveProviderInfoI18n = translated.providerInfoI18n;
          setPProviderInfoI18n(translated.providerInfoI18n);
        }
        if (translated.extraDescriptions) {
          effectiveExtraDescriptions = translated.extraDescriptions as any;
          setPExtraDescriptions(translated.extraDescriptions as any);
        }
        if (translated.socialLinksDetailed) {
          effectiveSocialLinksDetailed = translated.socialLinksDetailed as any;
          setPSocialLinksDetailed(translated.socialLinksDetailed as any);
        }
      } catch (transErr) {
        console.warn("Auto-translation warning during save:", transErr);
      } finally {
        setTranslatingAll(false);
      }
    }

    const languages = pLanguages
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const socialLinksDetailed = effectiveSocialLinksDetailed
      .map((entry) => ({
        kind: String(entry.kind ?? "").trim(),
        label: String(entry.label ?? "").trim(),
        labelI18n: entry.labelI18n || (entry.label ? { es: String(entry.label).trim() } : undefined),
        url: (() => {
          const rawUrl = String(entry.url ?? "").trim();
          const kind = String(entry.kind ?? "").trim().toLowerCase();
          if (!rawUrl) return "";
          if (kind === "email") {
            if (rawUrl.startsWith("mailto:")) return rawUrl;
            return rawUrl.includes("@") ? `mailto:${rawUrl}` : rawUrl;
          }
          if (kind === "phone") {
            if (rawUrl.startsWith("tel:")) return rawUrl;
            return `tel:${rawUrl.replace(/[^\d+]/g, "")}`;
          }
          if (/^https?:\/\//i.test(rawUrl) || /^mailto:/i.test(rawUrl) || /^tel:/i.test(rawUrl)) return rawUrl;
          return `https://${rawUrl}`;
        })(),
      }))
      .filter((entry) => entry.kind && entry.url);
    const socialLinks = socialLinksDetailed.reduce<Record<string, string>>((acc, entry) => {
      if (!acc[entry.kind]) acc[entry.kind] = entry.url;
      return acc;
    }, {});

    const validFilterOptionIds = new Set(filterGroups.flatMap((group) => (group.options ?? []).map((option) => option.id)));
    const selectedGroupOptionIds = new Set<string>(pFilterOptionIds.filter((id) => validFilterOptionIds.has(id)));
    const prestacionGroup = filterGroups.find((group) => {
      const key = normalizeComparable(group.key);
      const taxonomyType = normalizeComparable(String(group.taxonomyType ?? ""));
      return ["prestacion", "prestaciones"].includes(key) || ["prestacion", "prestaciones"].includes(taxonomyType);
    });
    const selectedPrestacionesValues = isPrestacion
      ? (pPrestacionCategory ? [pPrestacionCategory] : [])
      : pPrestaciones.filter(Boolean);
    if (prestacionGroup?.options?.length) {
      const prestacionOptionIds = new Set(prestacionGroup.options.map((option) => option.id));
      Array.from(selectedGroupOptionIds).forEach((optionId) => {
        if (prestacionOptionIds.has(optionId)) {
          selectedGroupOptionIds.delete(optionId);
        }
      });
      selectedPrestacionesValues.forEach((prestacionValue) => {
        const matchedOption = prestacionGroup.options.find((option) =>
          normalizeComparable(option.value) === normalizeComparable(prestacionValue)
        );
        if (matchedOption?.id) selectedGroupOptionIds.add(matchedOption.id);
      });
    }

    const primaryDestination = normalizeLocation({
      country: pCountry,
      city: pCity,
      mapUrl: pLocationAddress,
    });
    const travelDestinations = uniqueLocations([primaryDestination]);
    const primaryHeadquarter = normalizeLocation({
      country: pHeadquarterCountry,
      city: pHeadquarterCity,
      mapUrl: pHeadquarterMapUrl,
    });
    const extraHeadquarters = pHeadquarterExtras.map((loc) =>
      normalizeLocation({
        country: loc.country,
        city: loc.city,
        mapUrl: loc.mapUrl,
      })
    );
    const headquarterLocations = uniqueLocations([primaryHeadquarter, ...extraHeadquarters]);
    const baseDestinationCountries = travelDestinations
      .map((dest) => dest.country)
      .filter(Boolean);
    const destinationCountries = isPrestacion
      ? Array.from(new Set(pPrestacionDestinationCountries.map((country) => String(country ?? "").trim()).filter(Boolean)))
      : baseDestinationCountries;

    const normalizedPrestacionCategory = isPrestacion
      ? firstNonEmpty(pPrestacionCategory)
      : "";
    const selectedPrestacionRoot = isPrestacion
      ? prestacionRoots.find((option) => normalizeComparable(option.description) === normalizeComparable(normalizedPrestacionCategory))
      : null;
    const selectedPrestacionCategoryI18n = normalizedPrestacionCategory
      ? (selectedPrestacionRoot?.descriptionI18n ?? { es: normalizedPrestacionCategory })
      : null;
    const existingImageAssets = Array.isArray((pFieldsBase as any).imageAssets)
      ? ((pFieldsBase as any).imageAssets as ImageAsset[])
      : [];
    const uploadedAssetsByUrl = new Map<string, ImageAsset>(pImageUploadAssets.map((asset) => [asset.url, asset] as const));
    const existingAssetsByUrl = new Map<string, ImageAsset>(
      existingImageAssets
        .map((asset) => [imageAssetToUrl(asset), asset] as const)
        .filter((entry): entry is readonly [string, ImageAsset] => Boolean(entry[0]))
    );
    const optimizedImageAssets: ImageAsset[] = imageList.length
      ? await Promise.all(imageList.map(async (url) => {
          const existingUpload = uploadedAssetsByUrl.get(url) || existingAssetsByUrl.get(url);
          return existingUpload || uploadRemoteImageAssetToCloudinary(url, { folder: "admin/publications" });
        }))
      : [];
    const optimizedImageList = optimizedImageAssets.map((asset) => asset.url).filter(Boolean);
    const existingProviderLogoAsset = (pFieldsBase as any).providerLogoAsset as ImageAsset | undefined;
    const optimizedProviderLogoAsset = pProviderLogo
      ? (existingProviderLogoAsset && imageAssetToUrl(existingProviderLogoAsset) === pProviderLogo
          ? existingProviderLogoAsset
          : await uploadRemoteImageAssetToCloudinary(pProviderLogo, { folder: "admin/providers" }))
      : null;
    const optimizedProviderLogo = optimizedProviderLogoAsset?.url || pProviderLogo;
    const effectiveCategorySelections = pCategorySelections.filter(Boolean);
    const effectiveSubcategorySelections = pSubcategorySelections.filter(Boolean);

    const primaryRoot = effectiveCategorySelections.map(name => primaryCategoryRoots.find(root => root.description === name)).find(Boolean);
    const primaryChild = effectiveSubcategorySelections.find(name =>
      primaryRoot && categories.some(child => child.description === name && child.parentId === primaryRoot.id)
    );
    const payload = {
      title,
      titleI18n: effectiveTitleI18n,
      description,
      descriptionI18n: effectiveDescI18n,
      publisherName: pPublisherName || null,
      status: pStatus,
      featured: pFeatured,

      category: isPrestacion
        ? (normalizedPrestacionCategory || null)
        : (primaryRoot?.description || (primaryCategoryRoots.length ? null : pCategory || null)),
      categoryI18n: isPrestacion
        ? selectedPrestacionCategoryI18n
        : (primaryRoot?.descriptionI18n || (primaryRoot ? { es: primaryRoot.description } : null)),
      subcategory: isPrestacion
        ? (normalizedPrestacionCategory || null)
        : (primaryChild || (primaryCategoryRoots.length ? null : pSubcategory || null)),
      subcategoryI18n: isPrestacion
        ? selectedPrestacionCategoryI18n
        : (primaryChild ? categories.find(child => child.parentId === primaryRoot?.id && child.description === primaryChild)?.descriptionI18n || { es: primaryChild } : null),
      primaryGroupKey: isPrestacion ? "prestacion" : "category",
      contentLanguage: pContentLanguage || null,

      country: pCountry || null,
      headquarterCountry: primaryHeadquarter.country || headquarterLocations[0]?.country || null,
      city: pCity || null,

      currency: /\d/.test(pPrice || "") ? pCurrency || null : null,
      price: pPrice || null,

      languages: languages.length ? languages : null,
      images: optimizedImageList.length ? optimizedImageList : null,
      website: pWebsite || null,
      fields: {
        ...pFieldsBase,
        isPaid: pIsPaid,
        billingType: pIsPaid ? "paga" : "gratis",
        partner: pPartner,
        providerEmail: pProviderEmail || null,
        locationAddress: pLocationAddress || null,
        providerInfoI18n: Object.keys(effectiveProviderInfoI18n).length ? effectiveProviderInfoI18n : null,
        providerRating: pProviderRating || null,
        providerReviewCount: pProviderReviewCount || null,
        providerCommentsUrl: pProviderCommentsUrl || null,
        providerStartYear: pProviderStartYear || null,
        providerActivity: pProviderActivities[0] || pProviderActivity || null,
        providerType: pProviderTypes[0] || pProviderType || null,
        providerModality: pProviderModalities[0] || null,
        providerActivities: pProviderActivities.filter(Boolean),
        providerTypes: pProviderTypes.filter(Boolean),
        providerModalities: pProviderModalities.filter(Boolean),
        categorySelections: effectiveCategorySelections,
        subcategorySelections: effectiveSubcategorySelections,
        prestaciones: selectedPrestacionesValues,
        prestationCategoryImage: isPrestacion ? selectedPrestacionRoot?.cardImageUrl || pFieldsBase.prestationCategoryImage || null : null,
        prestationHeroImage: firstNonEmptyI18n(pPrestacionHeroImageI18n, pPrestacionHeroImage) || null,
        prestationHeroImageI18n: pPrestacionHeroImageI18n,
        prestationHeroTitle: firstNonEmptyI18n(pPrestacionHeroTitleI18n),
        prestationHeroTitleI18n: pPrestacionHeroTitleI18n,
        prestationHeroSubtitle: firstNonEmptyI18n(pPrestacionHeroSubtitleI18n),
        prestationHeroSubtitleI18n: pPrestacionHeroSubtitleI18n,
        prestationHeroInfoBlocks: pPrestacionHeroInfoBlocks.map((entry) => ({
          ...entry,
          title: firstNonEmptyI18n(entry.titleI18n, entry.title),
          text: firstNonEmptyI18n(entry.textI18n, entry.text),
        })),
        prestationResources: pPrestacionResources.map((entry) => ({
          ...entry,
          title: firstNonEmptyI18n(entry.titleI18n, entry.title),
          subtitle: firstNonEmptyI18n(entry.subtitleI18n, entry.subtitle),
          image: firstNonEmptyI18n(entry.imageI18n, entry.image),
          imageI18n: entry.imageI18n,
          checkItems: (entry.checkItemsI18n ?? [])
            .map((it, idx) => firstNonEmptyI18n(it, entry.checkItems[idx]))
            .filter(Boolean),
          buttons: (entry.buttons ?? []).map((btn) => ({ ...btn, label: firstNonEmptyI18n(btn.labelI18n, btn.label) })),
          colorNoteTitle: firstNonEmptyI18n(entry.colorNoteTitleI18n, entry.colorNoteTitle),
          colorNoteText: firstNonEmptyI18n(entry.colorNoteTextI18n, entry.colorNoteText),
          prestationRef: normalizedPrestacionCategory || "",
        })),
        prestationSteps: pPrestacionSteps.map((entry) => ({ ...entry, title: firstNonEmptyI18n(entry.titleI18n, entry.title), subtitle: firstNonEmptyI18n(entry.subtitleI18n, entry.subtitle), image: firstNonEmptyI18n(entry.imageI18n, entry.image), imageI18n: entry.imageI18n, prestationRef: normalizedPrestacionCategory || "" })),
        prestationFaqs: pPrestacionFaqs.map((entry) => ({ ...entry, question: firstNonEmptyI18n(entry.questionI18n, entry.question), answer: firstNonEmptyI18n(entry.answerI18n, entry.answer), prestationRef: normalizedPrestacionCategory || "" })),
        prestationColorBlocks: pPrestacionColorBlocks.map((entry) => ({ ...entry, prestationRef: normalizedPrestacionCategory || "" })),
        prestationRelatedPublicationIds: pPrestacionRelatedIds,
        providerOrigin: pProviderOrigin || null,
        providerLogo: optimizedProviderLogo || null,
        providerLogoAsset: optimizedProviderLogoAsset || null,
        imageAssets: optimizedImageAssets,
        pricePeriod: pPricePeriod || null,
        priceByCurrency: pExtraPrices
          .map((entry) => ({
            currency: String(entry.currency ?? "").trim().toUpperCase(),
            amount: String(entry.amount ?? "").trim(),
          }))
          .filter((entry) => entry.currency && entry.amount),
        destinationCountries,
        receivingCountries: pReceivingCountriesMode === "all" ? [] : pReceivingCountries,
        receivingCountriesAll: pReceivingCountriesMode === "all",
        receivingCountriesMode: pReceivingCountriesMode,
        travelDestinations: isPrestacion
          ? destinationCountries.map((country) => ({ country, city: "", mapUrl: "" }))
          : travelDestinations,
        headquarterLocations,
        tourismType: pTourismType,
        extraDescriptions: effectiveExtraDescriptions
          .map((d) => {
            const title = firstNonEmpty(d.titleI18n?.es, d.titleI18n?.[pLang], d.title);
            const body = firstNonEmpty(d.bodyI18n?.es, d.bodyI18n?.[pLang], d.body);
            const blockPrompt = typeof (d as any)?.prompt === "string" ? String((d as any).prompt).trim().slice(0, 1500) : "";
            return {
              title,
              body,
              titleI18n: { ...d.titleI18n, es: firstNonEmpty(d.titleI18n?.es, title) },
              bodyI18n: { ...d.bodyI18n, es: firstNonEmpty(d.bodyI18n?.es, body) },
              visibleInCard: booleanLike(d.visibleInCard),
              ...(blockPrompt ? { prompt: blockPrompt } : {}),
            };
          })
          .filter((d) => d.title || d.body),
      },
      socialLinks: Object.keys(socialLinks).length ? socialLinks : null,
      expiration: buildExpirationIso(),

      // dynamic groups via many-to-many
      filterOptionIds: Array.from(selectedGroupOptionIds),
    };
    const existingAiMeta =
      pFieldsBase?.aiScraperMeta && typeof pFieldsBase.aiScraperMeta === "object"
        ? (pFieldsBase.aiScraperMeta as Record<string, any>)
        : null;
    const scrapedFacts = activeScrapedFactsRef.current;
    const savedTitlePrompt = String(scrapedFacts.customTitlePrompt || existingAiMeta?.customTitlePrompt || "").trim().slice(0, 1200);
    const savedDescPrompt = String(scrapedFacts.customDescPrompt || existingAiMeta?.customDescPrompt || "").trim().slice(0, 2000);
    const savedRawPageTitle = String(scrapedFacts.rawPageTitle || existingAiMeta?.rawPageTitle || "").trim().slice(0, 300);
    const savedScrapedHeadings = (scrapedFacts.scrapedHeadings?.length ? scrapedFacts.scrapedHeadings : existingAiMeta?.scrapedHeadings || [])
      .slice(0, 20)
      .map((h: unknown) => String(h ?? "").trim().slice(0, 200))
      .filter(Boolean);
    const savedScrapedParagraphs = (scrapedFacts.scrapedParagraphs?.length ? scrapedFacts.scrapedParagraphs : existingAiMeta?.scrapedParagraphs || [])
      .slice(0, 10)
      .map((p: unknown) => String(p ?? "").trim().slice(0, 500))
      .filter(Boolean);
    const savedScrapedText = String(scrapedFacts.scrapedTextContent || existingAiMeta?.scrapedTextContent || "").trim().slice(0, 4000);
    if (savedTitlePrompt || savedDescPrompt || savedRawPageTitle || savedScrapedText || savedScrapedHeadings.length || savedScrapedParagraphs.length) {
      (payload.fields as Record<string, any>).aiScraperMeta = {
        ...(savedTitlePrompt ? { customTitlePrompt: savedTitlePrompt } : {}),
        ...(savedDescPrompt ? { customDescPrompt: savedDescPrompt } : {}),
        ...(savedRawPageTitle ? { rawPageTitle: savedRawPageTitle } : {}),
        ...(savedScrapedHeadings.length ? { scrapedHeadings: savedScrapedHeadings } : {}),
        ...(savedScrapedParagraphs.length ? { scrapedParagraphs: savedScrapedParagraphs } : {}),
        ...(savedScrapedText ? { scrapedTextContent: savedScrapedText } : {}),
      };
    }
    if (socialLinksDetailed.length) {
      (payload.fields as Record<string, any>).socialLinksDetailed = socialLinksDetailed;
    }
    if (pStatus === "active") {
      (payload.fields as Record<string, any>).needsAdminReview = false;
      (payload.fields as Record<string, any>).adminReviewReason = null;
      (payload.fields as Record<string, any>).adminReviewResolvedAt = new Date().toISOString();
    }

    try {
      if (editingId) {
        await api(`/api/admin/publications?id=${encodeURIComponent(editingId)}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await api("/api/admin/publications", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      setSaveMessage(editingId ? "Cambios guardados." : "Publicación creada.");
      window.setTimeout(() => setSaveMessage(""), 4000);

      setPTitle("");
      setPTitleI18n({ es: "" });
      setPDescription("");
      setPDescriptionI18n({ es: "" });
      setPPublisherName("");
      setPProviderEmail("");
      setPFeatured(false);
      setPPartner(false);
      setPIsPaid(false);
      setEditingId(null);
      setPCategory("");
      setPCategoryI18n(null);
      setPSubcategory("");
      setPSubcategoryI18n(null);
      setPCategorySelections([]);
      setPSubcategorySelections([]);
      setPPrimaryGroupKey("category");
      setPCategoryOptionId("");
      setPSubcategoryOptionId("");
      setPContentLanguage("es");
      setPCountry("");
      setPHeadquarterCountry("");
      setPHeadquarterCity("");
      setPHeadquarterMapUrl("");
      setPHeadquarterExtras([]);
      setPCity("");
      setPPrice("");
      setPPricePeriod("month");
      setPExtraPrices([]);
      setPLanguages("");
      setPImageUrls("");
      setPImageUploads([]);
      setPWebsite("");
      setPLocationAddress("");
      setPExtraDescriptions([]);
      setPProviderInfoLang("es");
      setPProviderInfoI18n({ es: "" });
      setPProviderRating("4");
      setPProviderReviewCount("0");
      setPProviderCommentsUrl("");
      setPProviderStartYear("");
      setPProviderActivity("");
      setPProviderType("");
      setPProviderActivities([]);
      setPProviderTypes([]);
      setPProviderModalities([]);
      setPPrestaciones([]);
      setPPrestacionCategory("");
      setPPrestacionDestinationCountries([]);
      setPPrestacionHeroImage("");
      setPPrestacionHeroImageI18n({ es: "" });
      setPPrestacionHeroTitleI18n({ es: "" });
      setPPrestacionHeroSubtitleI18n({ es: "" });
      setPPrestacionHeroInfoBlocks([createEmptyPrestacionHeroInfoBlock()]);
      setPPrestacionRelatedIds([]);
      setPEditorMode("publicacion");
      setPPrestacionResources([createEmptyPrestacionResource()]);
      setPPrestacionSteps([createEmptyPrestacionStep()]);
      setPPrestacionFaqs([createEmptyPrestacionFaq()]);
      setPPrestacionColorBlocks([createEmptyPrestacionColorBlock()]);
      setPProviderOrigin("");
      setPProviderLogo("");
      setPFieldsBase({});
      setPSocialLinksDetailed([]);
      setPExpirationDate("");
      setPExpirationTime("");
      setPFilterOptionIds([]);
      setPTourismType("receptivo");
      if (activeDraftQueueIndex !== null) {
        try {
          if (typeof window !== "undefined") {
            const rawQueue = window.sessionStorage.getItem("tgn_ai_drafts_queue");
            if (rawQueue) {
              const q = JSON.parse(rawQueue);
              if (Array.isArray(q) && activeDraftQueueIndex >= 0 && activeDraftQueueIndex < q.length) {
                q.splice(activeDraftQueueIndex, 1);
                if (q.length > 0) {
                  window.sessionStorage.setItem("tgn_ai_drafts_queue", JSON.stringify(q));
                } else {
                  window.sessionStorage.removeItem("tgn_ai_drafts_queue");
                }
              }
            }
          }
        } catch {}
        setActiveDraftQueueIndex(null);
      }
      await refresh().catch(() => {});
      setPublicationTab("publicaciones");
      setPublicationSearch("");
      if (isNewPublicationPage) {
        sessionStorage.setItem("publicationSaved", editingId ? "Cambios guardados." : "Publicación creada.");
        router.push(`${basePath}?section=publicaciones`);
      } else {
        setShowPublicationEditor(false);
        window.setTimeout(() => publicationsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      }
    } catch (error: any) {
      const message = String(error?.message ?? "").trim();
      setSaveMessage(message ? `No se pudo guardar: ${message}` : "No se pudo guardar la publicación.");
    } finally {
      setSavingPublication(false);
      publicationLockRef.current = false;
    }
  }

  const applyAiDraftToForm = (draft: ScrapedPublicationDraft, index?: number) => {
    if (typeof index === "number") {
      setActiveDraftQueueIndex(index);
    }
    activeScrapedFactsRef.current = {
      scrapedHeadings: (draft as any).scrapedHeadings,
      scrapedParagraphs: (draft as any).scrapedParagraphs,
      scrapedTextContent: (draft as any).scrapedTextContent,
      rawPageTitle: (draft as any).rawPageTitle,
      customTitlePrompt: (draft as any).customTitlePrompt || (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_title_prompt") : null) || "",
      customDescPrompt: (draft as any).customDescriptionPrompt || (draft as any).customDescPrompt || (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_desc_prompt") : null) || "",
    };
    const cleanTitleStr = (s: string) => {
      if (!s) return "";
      const res = s
        .replace(/\s*[-–—|]\s*(?:Home|Inicio|Portada|Bienvenidos?|Sitio Oficial|Página Oficial|Web Oficial|Portal Oficial|Principal|Oficial)\s*$/i, "")
        .replace(/^(?:Home|Inicio|Portada|Bienvenidos?|Sitio Oficial|Página Oficial|Web Oficial|Portal Oficial|Principal|Oficial)\s*[-–—|]\s*/i, "")
        .trim();
      const parts = res.split(/\s*[-–—|]\s*/);
      if (parts.length >= 2 && parts[0].trim().toLowerCase() === parts[1].trim().toLowerCase()) {
        return parts[0].trim();
      }
      return res;
    };
    let titleEs = cleanTitleStr(draft.title || "");
    if (!titleEs || /^(?:sin[-_\s]*datos|no[-_\s]*disponible|n\/?a|untitled|sin[-_\s]*t[ií]tulo|title|titulo)$/i.test(titleEs)) {
      titleEs = "";
    }

    let pubName = cleanTitleStr(draft.publisherName || draft.title || "");
    const GENERIC_PUB_REGEX = /^(?:home(?:\s*page)?|homepage|inicio|portada|bienvenidos?|principal|sitio\s*oficial|p[aá]gina\s*(?:principal|oficial|de\s*inicio)?|web\s*oficial|portal(?:\s*oficial)?|login|acceso|contacto|novedades|art[ií]culo|untitled|sin\s*datos|no\s*disponible|n\/?a|oferente|establecimiento|empresa|instituci[oó]n)$/i;
    if (GENERIC_PUB_REGEX.test(pubName.trim())) {
      if (draft.url) {
        try {
          const hostParts = new URL(draft.url).hostname.replace(/^www\./, "").split(".").filter((p) => !/^(?:com|org|net|edu|gob|gov|ar|cl|uy|br|io|co|es|mx|lat|app|dev)$/i.test(p));
          if (hostParts.length > 0) {
            pubName = hostParts
              .map((part) => (part.length <= 4 && /^[a-z]+$/i.test(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()))
              .join(" ");
          } else {
            pubName = "";
          }
        } catch {
          pubName = "";
        }
      } else {
        pubName = "";
      }
    }
    setPPublisherName(pubName);

    if (!titleEs) {
      if (pubName) {
        titleEs = `Propuestas y servicios de ${pubName}`;
      } else if (draft.url) {
        try {
          const host = new URL(draft.url).hostname.replace(/^www\./, "");
          titleEs = `Publicación de ${host}`;
        } catch {
          titleEs = "Propuestas y servicios";
        }
      } else {
        titleEs = "Propuestas y servicios";
      }
    }
    const titleI18nInit = {
      es: titleEs,
      en: draft.titleI18n?.en || "",
      pt: draft.titleI18n?.pt || "",
      it: draft.titleI18n?.it || "",
    };
    setPTitle(titleEs);
    setPTitleI18n(titleI18nInit);

    const descEs = draft.descriptionI18n?.es || draft.description || "";
    const descI18nInit = {
      es: descEs,
      en: draft.descriptionI18n?.en || "",
      pt: draft.descriptionI18n?.pt || "",
      it: draft.descriptionI18n?.it || "",
    };
    setPDescription(descEs);
    setPDescriptionI18n(descI18nInit);

    const extraDescInit: ExtraDescription[] = (draft.extraDescriptions || []).map((d: any) => {
      const bTitleEs = d.titleI18n?.es || d.title || "";
      let bBodyEs = String(d.bodyI18n?.es || d.body || "").trim();
      if (!bBodyEs || /^(?:<p>)?\s*sin[-_\s]*datos\s*(?:<\/p>)?$/i.test(bBodyEs) || bBodyEs === "SIN_DATOS") {
        const realParas = (draft as any).scrapedParagraphs || activeScrapedFactsRef.current?.scrapedParagraphs;
        if (Array.isArray(realParas) && realParas.length > 0) {
          bBodyEs = `<p>${realParas[0].trim()}</p>`;
        } else {
          bBodyEs = "";
        }
      }
      return {
        title: bTitleEs,
        body: bBodyEs,
        titleI18n: {
          es: bTitleEs,
          en: "",
          pt: "",
          it: "",
        },
        bodyI18n: {
          es: bBodyEs,
          en: "",
          pt: "",
          it: "",
        },
        lang: (d.lang || "es") as Lang,
        visibleInCard: d.visibleInCard !== false,
        prompt: d.prompt,
      };
    });
    setPExtraDescriptions(extraDescInit);

    const provEs = draft.providerInfoI18n?.es || (draft as any).providerInfo || "";
    const providerInfoInit = {
      es: provEs,
      en: draft.providerInfoI18n?.en || "",
      pt: draft.providerInfoI18n?.pt || "",
      it: draft.providerInfoI18n?.it || "",
    };
    setPProviderInfoI18n(providerInfoInit);
    let startYear = draft.providerStartYear ? String(draft.providerStartYear).trim() : "0";
    if (!startYear) startYear = "0";
    setPProviderStartYear(startYear);
    setPProviderRating(draft.providerRating || "0");
    setPProviderReviewCount(draft.providerReviewCount ?? "0");
    setPProviderCommentsUrl(draft.providerCommentsUrl || "");

    const BAD_GFX = /(?:^|\/|[._-])(?:icons?|iconos?|ico|glyphs?|pictos?|pictograms?|pictogramas?|simbolos?|symbols?|vectores?|vectors?|cliparts?|illustrations?|ilustracions?|ilustraciones|drawings?|dibujos?|emojis?|stickers?|stamps?|badge|badges|button|buttons|boton|botones|btn|avatar|avatars|bullet|bullets|star|stars|rating|estrella|estrellas|check|tick|arrow|arrows|flecha|flechas|chevron|spinner|loader|loading|receipt|placeholder|megaphone|megafono|pixel|spacer|1x1|transparent|fav-?icon|flaticon|fontawesome|dashicons|material-icons|ionicons|app-store|google-play|visa|mastercard|amex|paypal|mercadopago|afip|data-fiscal|qr|qr-code|facebook|instagram|twitter|tiktok|youtube|whatsapp|linkedin|social|redes-sociales|telemedicina|turnos|residencias|citas|chat|contacto|mail|correo|envelope|telefono|phone|call|ubicacion|location|marker|pin|map-pin|map_pin|mapa-?small|static-?map|map-?thumbnail|calendar|calendario|clock|reloj|default[-_]?user|user[-_]?(?:avatar|icon|placeholder|thumb|profile)|usuario[-_]?(?:avatar|icono|placeholder|perfil)|patient[-_]?(?:icon|avatar)|paciente[-_]?(?:icono|avatar)|doctor-icon|med-icon|medical-icon|hospital-icon|school-icon|edu-icon|iosfa|iosfared|pami|ioma|osde|swissmedical|galeno|medife|omint|logo|logos|brand|brands|isologo|isologos|isotipo|isotipos|escudo|escudos|shield|shields|emblem|emblema|emblemas|sello|sellos)(?:[/._-]|\.[a-z0-9]{3,4}(?:\?|$))|\.svg(?:\?|$|\b)|\.ico(?:\?|$|\b)/i;
    const BAD_LOGO = /(?:^|\/|[._-])(?:pixel|spacer|1x1|transparent|spinner|loader|receipt|placeholder)(?:[/._-]|\.[a-z0-9]{3,4}(?:\?|$))/i;
    let cleanLogo = draft.providerLogo && !BAD_LOGO.test(draft.providerLogo) ? draft.providerLogo.trim() : "";
    if (!cleanLogo) {
      try {
        const siteUrl = draft.website || draft.url || "";
        if (siteUrl) {
          const host = new URL(siteUrl).hostname.replace(/^www\./, "");
          if (host) cleanLogo = `https://www.google.com/s2/favicons?domain=${host}&sz=128`;
        }
      } catch {}
    }
    setPProviderLogo(cleanLogo);
    if (Array.isArray(draft.images)) {
      const cleanImages = draft.images.filter((img) => img && !BAD_GFX.test(img));
      setPImageUrls(cleanImages.join("\n"));
    }
    setEditingId(null);
    setPFilterOptionIds([]);
    setPStatus(draft.status || "draft");
    setPPrimaryGroupKey("category");
    setPPrestacionHeroTitleI18n({ es: "" });
    setPPrestacionHeroSubtitleI18n({ es: "" });
    setPFieldsBase({ applicationDeadline: draft.applicationDeadline || null });
    setPExpirationDate("");
    setPExpirationTime("");
    setPPrestacionCategory("");
    setPEditorMode("publicacion");

    const headquarterRaw = Array.isArray(draft.headquarterLocations) && draft.headquarterLocations.length > 0
      ? draft.headquarterLocations
      : [
          {
            country: draft.headquarterCountry || "",
            city: draft.headquarterCity || "",
            mapUrl: draft.locationAddress || "",
          },
        ];

    const primaryHq = headquarterRaw[0] || {
      country: draft.headquarterCountry || "",
      city: draft.headquarterCity || "",
      mapUrl: draft.locationAddress || "",
    };

    const effectiveCountry = draft.country || "";
    const effectiveCity = draft.city || "";

    setPCountry(effectiveCountry);
    setPCity(effectiveCity);
    setPHeadquarterCountry(primaryHq.country || "");
    setPHeadquarterCity(primaryHq.city || "");
    setPHeadquarterMapUrl(primaryHq.mapUrl || draft.locationAddress || "");
    setPLocationAddress("");
    setPHeadquarterExtras(
      headquarterRaw.slice(1).map((loc: any) => ({
        country: loc.country || primaryHq.country || effectiveCountry,
        city: loc.city || loc.address || "",
        mapUrl: loc.mapUrl || "",
      }))
    );

    if (Array.isArray(draft.destinationCountries) && draft.destinationCountries.length > 0) {
      setPPrestacionDestinationCountries(draft.destinationCountries);
    }

    const draftReceivingList = Array.isArray(draft.receivingCountries)
      ? draft.receivingCountries.map((c) => String(c ?? "").trim()).filter(Boolean)
      : [];
    const draftReceivingMode: "all" | "only" | "except" =
      (draft.receivingCountriesMode === "only" || draft.receivingCountriesMode === "except") &&
      draftReceivingList.length > 0
        ? draft.receivingCountriesMode
        : "all";
    setPReceivingCountriesMode(draftReceivingMode);
    setPReceivingCountries(draftReceivingMode === "all" ? [] : draftReceivingList);

    const hasNumericDraftPrice = Boolean(draft.price && /\d/.test(String(draft.price)));
    setPCurrency(hasNumericDraftPrice ? (draft.currency || "") : "");
    setPPrice(hasNumericDraftPrice ? String(draft.price).trim() : "Precio a convenir");
    setPPricePeriod(hasNumericDraftPrice ? (draft.pricePeriod || "") : "");
    const resolvedLangs = new Set<string>();
    const rawLangs = (draft.languages || "Español")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    for (const rawLang of rawLangs) {
      const lNorm = rawLang.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const match = idiomaRoots.find((r) => {
        const rNorm = r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        return rNorm === lNorm || rNorm.includes(lNorm) || lNorm.includes(rNorm);
      });
      if (match) {
        resolvedLangs.add(match.description);
      } else if (rawLang.trim()) {
        resolvedLangs.add(rawLang.trim());
      }
    }
    const draftTextContext = `${draft.title} ${draft.publisherName || ""} ${draft.url || ""} ${draft.description || ""}`.toLowerCase();
    if (/\b(english|ingl[eé]s|bilingual|biling[uü]e|international|exchange|study abroad|toefl|ielts)\b/i.test(draftTextContext) || /\.(?:us|uk|ca|au|edu)(?:\/|$)/i.test(draft.url || "")) {
      const engRoot = idiomaRoots.find((r) => /ingl[eé]s/i.test(r.description));
      if (engRoot) resolvedLangs.add(engRoot.description);
    }
    if (/\b(portugu[eêé]s|brasil|brazil)\b/i.test(draftTextContext) || /\.br(?:\/|$)/i.test(draft.url || "")) {
      const ptRoot = idiomaRoots.find((r) => /portugu[eéè]s/i.test(r.description));
      if (ptRoot) resolvedLangs.add(ptRoot.description);
    }
    if (resolvedLangs.size === 0) {
      const espRoot = idiomaRoots.find((r) => /espa[ñn]ol/i.test(r.description));
      resolvedLangs.add(espRoot ? espRoot.description : "Español");
    }
    setPLanguages(Array.from(resolvedLangs).join(", "));
    const { website: parsedWebsite, socialLinks: parsedSocialLinks } = parseProviderLinks(draft.website || "");
    const effectiveWebsite = draft.website || parsedWebsite;
    setPWebsite(effectiveWebsite);

    const draftSocials = draft.socialLinksDetailed || [];
    const linkMap = new Map<string, SocialLinkDetail>();
    [...draftSocials, ...parsedSocialLinks].forEach((entry) => {
      if (entry && entry.url) {
        const kind = String(entry.kind || "web").toLowerCase().trim();
        let u = String(entry.url).trim();
        if (kind === "phone" && !u.startsWith("tel:")) {
          u = `tel:${u.replace(/[^\d+]/g, "")}`;
        }
        const key = `${kind}:${u}`;
        if (!linkMap.has(key)) {
          const defaultLabel = String(entry.label || "").trim() || (kind === "phone" ? "Teléfono de contacto" : kind === "whatsapp" ? "WhatsApp" : kind === "email" ? "Email de contacto" : "Página Oficial");
          linkMap.set(key, {
            kind,
            label: defaultLabel,
            labelI18n: (entry as any).labelI18n || { es: defaultLabel },
            url: u,
          });
        }
      }
    });
    setPSocialLinksDetailed(Array.from(linkMap.values()));

    const categoryNames = Array.from(new Set([draft.category, ...(draft.categorySelections || [])].filter(Boolean).map(normalizeComparable)));
    const subcategoryNames = Array.from(new Set([draft.subcategory, ...(draft.subcategorySelections || [])].filter(Boolean).map(normalizeComparable)));
    const root = categoryNames
      .map((name) => (primaryCategoryRoots.length ? primaryCategoryRoots : publicationCategoryRoots).find((r) => normalizeComparable(r.description) === name))
      .find(Boolean);
    const otherSelections = publicationCategoryRoots.filter(
      (candidate) =>
        candidate !== root &&
        !primaryCategoryRoots.includes(candidate) &&
        categoryNames.includes(normalizeComparable(candidate.description))
    );
    const finalCatSel = Array.from(new Set([...(root ? [root.description] : []), ...otherSelections.map((candidate) => candidate.description)]));
    const finalSubcatSel = root
      ? Array.from(
          new Set(
            categories
              .filter((c) => c.parentId === root.id && subcategoryNames.includes(normalizeComparable(c.description)))
              .map((c) => c.description)
          )
        )
      : [];

    const isEduDraft =
      !/\b(deportv|televisi[oó]n|streaming|canal de tv|deportes?|f[uú]tbol|automovilismo|tc|turismo carretera|noticias|radio)\b/i.test(`${draft.title} ${draft.publisherName || ""} ${draft.url || ""}`.toLowerCase()) &&
      /universidad|facultad|instituto universitario|colegio|escuela|academia/i.test(
        `${draft.title} ${draft.publisherName || ""} ${draft.url || ""}`.toLowerCase()
      );
    const isOngDraft = !isEduDraft && /\b(ong|voluntariado|fundación|asociación civil)\b/i.test(draft.title + " " + draft.publisherName);
    const draftTextFull = `${draft.title} ${draft.publisherName || ""} ${draft.url || ""} ${draft.description || ""}`.toLowerCase();
    const isSportsGymDraft =
      /\b(gimnasio|gym|fitness|crossfit|natatorio|nataci[oó]n|aquagym|pileta|hockey|polideportivo|club\s+deportivo|musculaci[oó]n)\b/i.test(draftTextFull) ||
      /gimnasio|gym|fitness/i.test(draft.url || "");

    setPCategorySelections(finalCatSel);
    setPCategory(finalCatSel[0] || "");

    setPSubcategorySelections(finalSubcatSel);
    setPSubcategory(finalSubcatSel[0] || "");

    const resolvedPrestaciones = Array.from(
      new Set(
        (draft.prestaciones || [])
          .map((raw) => {
            const norm = normalizeComparable(raw);
            if (!norm) return "";
            return prestacionRoots.find((r) => normalizeComparable(r.description) === norm)?.description || "";
          })
          .filter(Boolean)
      )
    );
    setPPrestaciones(resolvedPrestaciones);

    const resolvedActivities = new Set<string>();
    const rawActivities = Array.isArray(draft.providerActivities) && draft.providerActivities.length > 0
      ? draft.providerActivities
      : (draft.providerActivity ? [draft.providerActivity] : []);

    for (const rawAct of rawActivities) {
      const actNorm = rawAct.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const escapedAct = actNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = actividadRoots.find((r) => {
        const rNorm = r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const escapedR = rNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return (
          rNorm === actNorm ||
          new RegExp(`\\b${escapedAct}\\b`, "i").test(rNorm) ||
          new RegExp(`\\b${escapedR}\\b`, "i").test(actNorm)
        );
      });
      if (match) {
        resolvedActivities.add(match.description);
      }
    }

    if (isEduDraft) {
      for (const act of Array.from(resolvedActivities)) {
        if (/salud|asistencia\s*social|medic|hosteler|turism|alojam|profesional|tecnic|agricult|ganader|pesca|comercio/i.test(act)) {
          resolvedActivities.delete(act);
        }
      }
      const eduAct = actividadRoots.find((r) => /educaci|formaci/i.test(r.description.toLowerCase()));
      if (eduAct) resolvedActivities.add(eduAct.description);
    }

    const isLegalConsultingDraft = !isEduDraft && /abogad|estudio jur[ií]dico|notar|escriban|visas?|migra|consultor[ií]a legal|cbi|immi/i.test(
      `${draft.title} ${draft.publisherName || ""} ${draft.url || ""} ${draft.description || ""}`.toLowerCase()
    );
    if (isLegalConsultingDraft) {
      for (const act of Array.from(resolvedActivities)) {
        if (/inmobiliari|bienes\s*ra[ií]ces/i.test(act)) {
          resolvedActivities.delete(act);
        }
      }
      const profAct = actividadRoots.find((r) => /profesionales|t[eé]cnicos/i.test(r.description.toLowerCase()));
      if (profAct) resolvedActivities.add(profAct.description);
    }

    if (isSportsGymDraft) {
      for (const act of Array.from(resolvedActivities)) {
        if (/hosteler|turism|alojam|agricult|ganader|pesca|miner|construcci|inmobiliari|salud\s+y|asistencia\s+social|manufactura/i.test(act)) {
          resolvedActivities.delete(act);
        }
      }
      const sportsAct = actividadRoots.find((r) => /deporte|fitness|bienestar|gimnasio|actividad\s+f[ií]sica/i.test(r.description.toLowerCase()));
      if (sportsAct) {
        resolvedActivities.add(sportsAct.description);
      }
    }

    const actSel = Array.from(resolvedActivities);
    setPProviderActivities(actSel);
    setPProviderActivity(actSel[0] || "");

    const resolvedTypes = new Set<string>();
    const rawTypes = Array.isArray(draft.providerTypes) && draft.providerTypes.length > 0
      ? draft.providerTypes
      : (draft.providerType ? [draft.providerType] : []);

    for (const rawType of rawTypes) {
      const typeNorm = rawType.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const match = tipoRoots.find((r) => {
        const rNorm = r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        return rNorm === typeNorm || rNorm.includes(typeNorm) || typeNorm.includes(rNorm);
      });
      if (match) {
        resolvedTypes.add(match.description);
      }
    }

    const isPublicGov =
      /\b(\.gov|\.gob|\.mil)\b/i.test(draft.url || "") ||
      /\b(organismo p[uú]blico|hospital p[uú]blico|hospital nacional|samic|ministerio|secretar[ií]a|municipalidad|municipal|comunal|gobierno|universidad nacional|nacional de|ciudad de)\b/i.test(`${draft.title} ${draft.publisherName || ""} ${draft.url || ""}`.toLowerCase());

    if (isPublicGov) {
      for (const t of Array.from(resolvedTypes)) {
        if (/privad|agencia|empresa|profesional independiente/i.test(t)) {
          resolvedTypes.delete(t);
        }
      }
      const pubType = tipoRoots.find((r) => /p[uú]blico|estatal|gobiern|municipal/i.test(r.description.toLowerCase()));
      if (pubType) resolvedTypes.add(pubType.description);
    }

    if (isOngDraft) {
      for (const t of Array.from(resolvedTypes)) {
        if (/privad|empresa|profesional independiente/i.test(t)) {
          resolvedTypes.delete(t);
        }
      }
      const ongType = tipoRoots.find((r) => /\b(?:ong|sin fines de lucro|fundaci|asociaci)\b/i.test(r.description.toLowerCase()));
      if (ongType) resolvedTypes.add(ongType.description);
    }

    if (resolvedTypes.size === 0 && tipoRoots.length > 0) {
      const defaultMatch = isPublicGov
        ? (tipoRoots.find((r) => /p[uú]blico|estatal|gobiern|municipal/i.test(r.description.toLowerCase())) || tipoRoots[0])
        : isOngDraft
        ? (tipoRoots.find((r) => /\b(?:ong|sin fines de lucro|fundaci|asociaci)\b/i.test(r.description.toLowerCase())) || tipoRoots[0])
        : (tipoRoots.find((r) => /privad|empresa/i.test(r.description.toLowerCase())) || tipoRoots[0]);
      if (defaultMatch) resolvedTypes.add(defaultMatch.description);
    }

    const typeSel = Array.from(resolvedTypes);
    setPProviderTypes(typeSel);
    setPProviderType(typeSel[0] || "");

    const modSel = draft.providerModalities?.length ? [...draft.providerModalities] : [];
    if (isSportsGymDraft) {
      const onlineClasses = /clases?\s+online|clases?\s+virtuales|entrenamiento\s+a\s+distancia|app\s+de\s+entrenamiento/i.test(
        `${draft.title} ${draft.description || ""}`.toLowerCase()
      );
      let filteredMods = modSel.filter((m: string) => !/gesti[oó]n|tr[aá]mite/i.test(m));
      if (!onlineClasses) {
        filteredMods = filteredMods.filter((m: string) => !/online|virtual|remoto|distancia/i.test(m));
      }
      const presMod = modalidadRoots.find((r) => /presencial/i.test(r.description.toLowerCase()))?.description;
      if (presMod && !filteredMods.includes(presMod)) {
        filteredMods.unshift(presMod);
      }
      setPProviderModalities(filteredMods);
    } else {
      setPProviderModalities(modSel);
    }

    if (draft.images && draft.images.length) {
      setPImageUrls(draft.images.join("\n"));
    }
    setShowPublicationEditor(true);
    window.setTimeout(() => {
      publicationsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleApproveAiDraftDirectly = async (draft: ScrapedPublicationDraft): Promise<boolean> => {
    try {
      const customKey = readValidStoredAiApiKey();
      const targetDraft = isPublicationMissingTranslations(draft as any)
        ? await ensurePublicationTranslations(draft as any, { apiKey: customKey })
        : draft;

      const matchedFilterOptionIds: string[] = [];
      const draftActivities = targetDraft.providerActivities || [];
      const draftTypes = targetDraft.providerTypes || [];
      const draftModalities = targetDraft.providerModalities || [];
      const draftPrestaciones = (targetDraft as any).prestaciones || [];

      filterGroups.forEach((group) => {
        (group.options || []).forEach((opt: any) => {
          const optLabel = String(opt.label || opt.value || "").trim().toLowerCase();
          const matchAct = draftActivities.some((a: string) => a.toLowerCase().trim() === optLabel);
          const matchType = draftTypes.some((t: string) => t.toLowerCase().trim() === optLabel);
          const matchMod = draftModalities.some((m: string) => m.toLowerCase().trim() === optLabel);
          const matchPres = draftPrestaciones.some((p: string) => p.toLowerCase().trim() === optLabel);
          if (matchAct || matchType || matchMod || matchPres) {
            matchedFilterOptionIds.push(opt.id);
          }
        });
      });

      const root = [targetDraft.category, ...(targetDraft.categorySelections || [])]
        .map(name => primaryCategoryRoots.find(candidate => normalizeComparable(candidate.description) === normalizeComparable(name || ""))).find(Boolean);
      const children = root ? categories.filter(child => child.parentId === root.id) : [];
      const selectedChildren = Array.from(new Set([targetDraft.subcategory, ...(targetDraft.subcategorySelections || [])]
        .map(name => children.find(child => normalizeComparable(child.description) === normalizeComparable(name || ""))?.description)
        .filter((name): name is string => Boolean(name))));
      const hasNumericDirectPrice = Boolean(targetDraft.price && /\d/.test(String(targetDraft.price)));
      const directReceivingList = Array.isArray((targetDraft as any).receivingCountries)
        ? (targetDraft as any).receivingCountries.map((c: unknown) => String(c ?? "").trim()).filter(Boolean)
        : [];
      const directReceivingMode: "all" | "only" | "except" =
        ((targetDraft as any).receivingCountriesMode === "only" || (targetDraft as any).receivingCountriesMode === "except") &&
        directReceivingList.length > 0
          ? (targetDraft as any).receivingCountriesMode
          : "all";
      const payload = {
        title: targetDraft.title,
        titleI18n: targetDraft.titleI18n,
        description: targetDraft.description,
        descriptionI18n: targetDraft.descriptionI18n,
        publisherName: targetDraft.publisherName || null,
        status: targetDraft.status || "draft",
        headquarterCountry: targetDraft.headquarterCountry || null,
        featured: false,
        category: root?.description || (primaryCategoryRoots.length ? null : targetDraft.category || null),
        subcategory: selectedChildren[0] || (primaryCategoryRoots.length ? null : targetDraft.subcategory || null),
        primaryGroupKey: "category",
        country: targetDraft.country || null,
        city: targetDraft.city || null,
        currency: hasNumericDirectPrice ? (targetDraft.currency || null) : null,
        price: hasNumericDirectPrice ? String(targetDraft.price).trim() : "Precio a convenir",
        pricePeriod: hasNumericDirectPrice ? (targetDraft.pricePeriod || null) : null,
        languages: targetDraft.languages ? targetDraft.languages.split(",").map((s: string) => s.trim()).filter(Boolean) : null,
        images: targetDraft.images && targetDraft.images.length ? targetDraft.images : null,
        website: targetDraft.website || null,
        filterOptionIds: matchedFilterOptionIds,
        fields: {
          applicationDeadline: targetDraft.applicationDeadline || null,
          destinationCountries: targetDraft.country ? [targetDraft.country] : [],
          travelDestinations: targetDraft.country || targetDraft.city ? [{ country: targetDraft.country, city: targetDraft.city }] : [],
          receivingCountries: directReceivingMode === "all" ? [] : directReceivingList,
          receivingCountriesAll: directReceivingMode === "all",
          receivingCountriesMode: directReceivingMode,
          pricePeriod: hasNumericDirectPrice ? (targetDraft.pricePeriod || null) : null,
          locationAddress: null,
          headquarterLocations: targetDraft.headquarterLocations?.length ? targetDraft.headquarterLocations :
            (targetDraft.headquarterCity || targetDraft.headquarterCountry ? [{ city: targetDraft.headquarterCity || "", country: targetDraft.headquarterCountry || "", mapUrl: targetDraft.locationAddress || "" }] : []),
          providerInfoI18n: targetDraft.providerInfoI18n || null,
          providerRating: targetDraft.providerRating || null,
          providerReviewCount: targetDraft.providerReviewCount || null,
          providerCommentsUrl: targetDraft.providerCommentsUrl || null,
          providerStartYear: targetDraft.providerStartYear || null,
          extraDescriptions: targetDraft.extraDescriptions || [],
          socialLinksDetailed: targetDraft.socialLinksDetailed || [],
          providerLogo: targetDraft.providerLogo || null,
          categorySelections: targetDraft.categorySelections || (targetDraft.category ? [targetDraft.category] : []),
          subcategorySelections: primaryCategoryRoots.length ? selectedChildren : targetDraft.subcategorySelections || [],
          providerActivities: targetDraft.providerActivities || [],
          providerTypes: targetDraft.providerTypes || [],
          providerModalities: targetDraft.providerModalities || [],
          prestaciones: draftPrestaciones,
          ...(() => {
            const tPrompt = String((targetDraft as any).customTitlePrompt || "").trim().slice(0, 1200);
            const dPrompt = String((targetDraft as any).customDescriptionPrompt || (targetDraft as any).customDescPrompt || "").trim().slice(0, 2000);
            const rTitle = String((targetDraft as any).rawPageTitle || "").trim().slice(0, 300);
            const sHeadings = Array.isArray((targetDraft as any).scrapedHeadings)
              ? (targetDraft as any).scrapedHeadings.slice(0, 20).map((h: unknown) => String(h ?? "").trim().slice(0, 200)).filter(Boolean)
              : [];
            const sParas = Array.isArray((targetDraft as any).scrapedParagraphs)
              ? (targetDraft as any).scrapedParagraphs.slice(0, 10).map((p: unknown) => String(p ?? "").trim().slice(0, 500)).filter(Boolean)
              : [];
            const sText = String((targetDraft as any).scrapedTextContent || "").trim().slice(0, 4000);
            if (!tPrompt && !dPrompt && !rTitle && !sText && !sHeadings.length && !sParas.length) return {};
            return {
              aiScraperMeta: {
                ...(tPrompt ? { customTitlePrompt: tPrompt } : {}),
                ...(dPrompt ? { customDescPrompt: dPrompt } : {}),
                ...(rTitle ? { rawPageTitle: rTitle } : {}),
                ...(sHeadings.length ? { scrapedHeadings: sHeadings } : {}),
                ...(sParas.length ? { scrapedParagraphs: sParas } : {}),
                ...(sText ? { scrapedTextContent: sText } : {}),
              },
            };
          })(),
        },
      };

      await api("/api/admin/publications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      refresh().catch(() => {});
      return true;
    } catch (err) {
      console.error("Error approving AI draft directly:", err);
      return false;
    }
  };

  const handleDirectReformulateField = async (
    target: "title" | "description" | "provider_info" | { type: "extra_block"; index: number }
  ) => {
    const isExtra = typeof target === "object" && target.type === "extra_block";
    const fieldTypeKey: string = isExtra ? `extra-${(target as { index: number }).index}` : (target as string);
    if (directRefiningField) return;

    setDirectRefiningField(fieldTypeKey);
    reformulateCountersRef.current[fieldTypeKey] = (reformulateCountersRef.current[fieldTypeKey] || 0) + 1;
    const variationIndex = reformulateCountersRef.current[fieldTypeKey];
    const sourceLang = pLang || "es";
    const customKey = readValidStoredAiApiKey();

    try {
      let fieldType: RefineFieldType = "description";
      let currentVal = "";
      let currentTitleVal = "";
      let promptToUse = "";
      let blockIdx: number | undefined = undefined;

      if (target === "title") {
        fieldType = "title";
        currentVal = (pTitleI18n[sourceLang] || (sourceLang === "es" ? pTitle : "") || pTitleI18n.es || "").trim();
        const savedTitlePrompt =
          activeScrapedFactsRef.current.customTitlePrompt ||
          (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_title_prompt") : null) ||
          "";
        activeScrapedFactsRef.current.customTitlePrompt = savedTitlePrompt;
        promptToUse = savedTitlePrompt || "Reformular el título de manera comercial, atractiva, clara y profesional sin plantillas";
      } else if (target === "description") {
        fieldType = "description";
        currentVal = (pDescriptionI18n[sourceLang] || (sourceLang === "es" ? pDescription : "") || pDescriptionI18n.es || "").trim();
        const savedDescPrompt =
          activeScrapedFactsRef.current.customDescPrompt ||
          (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_desc_prompt") : null) ||
          "";
        activeScrapedFactsRef.current.customDescPrompt = savedDescPrompt;
        promptToUse = savedDescPrompt || "Reformular la descripción en párrafos HTML <p> fluidos, profesionales y naturales, destacando la propuesta de valor sin plantillas rígidas";
      } else if (target === "provider_info") {
        fieldType = "provider_info";
        currentVal = (pProviderInfoI18n[sourceLang] || pProviderInfoI18n.es || "").trim();
        promptToUse = "Mejorar la descripción institucional y trayectoria del oferente en 1 o 2 párrafos claros";
      } else if (isExtra) {
        fieldType = "extra_block";
        blockIdx = target.index;
        const block = pExtraDescriptions[blockIdx];
        currentTitleVal = (block?.titleI18n?.[sourceLang] || block?.titleI18n?.es || block?.title || "").trim();
        currentVal = (block?.bodyI18n?.[sourceLang] || block?.bodyI18n?.es || block?.body || "").trim();

        let savedBlockPrompt = (block as any)?.prompt || "";
        if (!savedBlockPrompt && typeof window !== "undefined") {
          try {
            const rawBlocks = window.localStorage.getItem("tgn_custom_scraper_blocks");
            if (rawBlocks) {
              const list: Array<{ title: string; prompt?: string }> = JSON.parse(rawBlocks);
              const found = list.find((b) => b.title?.toLowerCase().trim() === currentTitleVal.toLowerCase().trim());
              if (found?.prompt) savedBlockPrompt = found.prompt;
              else if (typeof blockIdx === "number" && list[blockIdx]?.prompt) savedBlockPrompt = list[blockIdx].prompt;
            }
          } catch {}
        }
        promptToUse = savedBlockPrompt || `Generar contenido estructurado y relevante para el bloque '${currentTitleVal || "Información adicional"}' en párrafos HTML <p>`;
      }

      const res = await fetch("/api/admin/ai-refine-field", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldType,
          currentText: currentVal,
          currentTitle: currentTitleVal,
          prompt: promptToUse,
          publisherName: pPublisherName || (pTitle ? pTitle.split(/\s*[-–—|]\s*/)[0].trim() : ""),
          category: pCategorySelections.join(", ") || pCategory || "",
          city: pCity || pHeadquarterCity || "",
          country: pCountry || pHeadquarterCountry || "",
          url: pWebsite || "",
          sourceLang,
          autoTranslate: false,
          apiKey: customKey,
          provider: (typeof window !== "undefined" ? window.localStorage.getItem("tgn_ai_scraper_provider") : null) || "auto",
          variationIndex,
          scrapedHeadings: activeScrapedFactsRef.current.scrapedHeadings || [],
          scrapedParagraphs: activeScrapedFactsRef.current.scrapedParagraphs || [],
          scrapedTextContent: activeScrapedFactsRef.current.scrapedTextContent || pDescription || currentVal || "",
          rawPageTitle: activeScrapedFactsRef.current.rawPageTitle || pTitle || "",
          mainDescription: (pDescriptionI18n[sourceLang] || (sourceLang === "es" ? pDescription : "") || pDescriptionI18n.es || "").trim(),
          previousBlocks: typeof blockIdx === "number"
            ? pExtraDescriptions.slice(0, blockIdx).map((b) => ({
                title: b.titleI18n?.[sourceLang] || b.titleI18n?.es || b.title || "",
                body: b.bodyI18n?.[sourceLang] || b.bodyI18n?.es || b.body || "",
              }))
            : [],
        }),
      });

      let data: any = null;
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await res.json().catch(() => null);
      } else {
        const rawText = await res.text().catch(() => "");
        const isVercelTimeout = /FUNCTION_INVOCATION_TIMEOUT|timed\s*out|504\s+Gateway/i.test(rawText);
        throw new Error(isVercelTimeout ? "El servicio de IA tardó en responder. Por favor intenta nuevamente en unos segundos." : (rawText && rawText.length < 160 && !rawText.includes("<") ? rawText : `El servicio de IA tardó en responder (${res.status}). Intenta nuevamente.`));
      }

      if (!res.ok || !data?.success || !data?.result) {
        throw new Error(data?.error || "No se pudo reformular el campo con IA.");
      }

      const { result } = data;

      if (fieldType === "title") {
        const resultText = result.title || result.text || "";
        if (resultText) {
          setPTitleI18n((prev) => ({
            ...prev,
            [sourceLang]: resultText,
            ...(sourceLang === "es" ? { es: resultText } : {}),
          }));
          if (sourceLang === "es" || !pTitle) setPTitle(resultText);
          setSaveMessage("✨ ¡Título reformulado con IA!");
        }
      } else if (fieldType === "description") {
        const resultText = result.description || result.text || "";
        if (resultText) {
          setPDescriptionI18n((prev) => ({
            ...prev,
            [sourceLang]: resultText,
            ...(sourceLang === "es" ? { es: resultText } : {}),
          }));
          if (sourceLang === "es" || !pDescription) setPDescription(resultText);
          setSaveMessage("✨ ¡Descripción reformulada con IA!");
        }
      } else if (fieldType === "provider_info") {
        const resultText = result.providerInfo || result.text || "";
        if (resultText) {
          setPProviderInfoI18n((prev) => ({
            ...prev,
            [sourceLang]: resultText,
            ...(sourceLang === "es" ? { es: resultText } : {}),
          }));
          setSaveMessage("✨ ¡Información del oferente reformulada!");
        }
      } else if (fieldType === "extra_block" && typeof blockIdx === "number") {
        const resultTitle = result.title || currentTitleVal;
        const resultText = result.body || result.description || result.text || "";
        if (resultText) {
          setPExtraDescriptions((prev) =>
            prev.map((d, i) => {
              if (i !== blockIdx) return d;
              const nextTitleI18n = { ...(d.titleI18n || {}), [sourceLang]: resultTitle || d.titleI18n?.[sourceLang] || "" };
              const nextBodyI18n = { ...(d.bodyI18n || {}), [sourceLang]: resultText };
              return {
                ...d,
                title: sourceLang === "es" && resultTitle ? resultTitle : (d.title || nextTitleI18n.es || resultTitle || ""),
                body: sourceLang === "es" ? resultText : (d.body || nextBodyI18n.es || resultText),
                titleI18n: nextTitleI18n,
                bodyI18n: nextBodyI18n,
                prompt: promptToUse || d.prompt,
              };
            })
          );
          setSaveMessage("✨ ¡Bloque reformulado con IA!");
        }
      }
    } catch (err: any) {
      console.error("Direct reformulate error:", err);
      alert(err.message || "Error al reformular con IA.");
    } finally {
      setDirectRefiningField(null);
    }
  };

  const handleTranslateAllFields = async () => {
    if (translatingAll) return;
    setTranslatingAll(true);
    try {
      const customKey = readValidStoredAiApiKey();
      const translated = await ensurePublicationTranslations(
        {
          title: pTitle,
          titleI18n: pTitleI18n,
          description: pDescription,
          descriptionI18n: pDescriptionI18n,
          providerInfoI18n: pProviderInfoI18n,
          extraDescriptions: pExtraDescriptions,
          socialLinksDetailed: pSocialLinksDetailed,
        },
        { apiKey: customKey, force: true }
      );

      if (translated.titleI18n) setPTitleI18n(translated.titleI18n);
      if (translated.descriptionI18n) setPDescriptionI18n(translated.descriptionI18n);
      if (translated.providerInfoI18n) setPProviderInfoI18n(translated.providerInfoI18n);
      if (translated.extraDescriptions) setPExtraDescriptions(translated.extraDescriptions as any);
      if (translated.socialLinksDetailed) setPSocialLinksDetailed(translated.socialLinksDetailed as any);

      setSaveMessage("🌐 ¡Toda la publicación fue traducida a EN, PT e IT con éxito!");
    } catch (err) {
      console.error("Error translating all fields:", err);
    } finally {
      setTranslatingAll(false);
    }
  };

  const handleSaveCurrentDraftBackToQueue = async () => {
    try {
      const stored = typeof window !== "undefined" ? window.sessionStorage.getItem("tgn_ai_drafts_queue") : null;
      let queue: ScrapedPublicationDraft[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(queue)) queue = [];

      let currentTitleI18n = { ...pTitleI18n, es: pTitleI18n.es || pTitle };
      let currentDescI18n = { ...pDescriptionI18n, es: pDescriptionI18n.es || pDescription };
      let currentExtraDescriptions = pExtraDescriptions.map((d) => ({
        title: d.titleI18n?.es || d.title,
        body: d.bodyI18n?.es || d.body,
        titleI18n: d.titleI18n,
        bodyI18n: d.bodyI18n,
        lang: d.lang,
        visibleInCard: d.visibleInCard,
        prompt: d.prompt,
      }));

      const needsTranslation =
        !currentTitleI18n.en || !currentTitleI18n.pt || !currentTitleI18n.it ||
        !currentDescI18n.en || !currentDescI18n.pt || !currentDescI18n.it;

      if (needsTranslation) {
        try {
          const customKey = readValidStoredAiApiKey();
          const translated = await ensurePublicationTranslations(
            {
              title: currentTitleI18n.es,
              titleI18n: currentTitleI18n,
              description: currentDescI18n.es,
              descriptionI18n: currentDescI18n,
              providerInfoI18n: pProviderInfoI18n,
              extraDescriptions: currentExtraDescriptions,
              socialLinksDetailed: pSocialLinksDetailed,
            },
            { apiKey: customKey }
          );
          if (translated.titleI18n) {
            currentTitleI18n = translated.titleI18n;
            setPTitleI18n(translated.titleI18n);
          }
          if (translated.descriptionI18n) {
            currentDescI18n = translated.descriptionI18n;
            setPDescriptionI18n(translated.descriptionI18n);
          }
          if (translated.extraDescriptions) {
            currentExtraDescriptions = translated.extraDescriptions as any;
            setPExtraDescriptions(translated.extraDescriptions as any);
          }
        } catch (transErr) {
          console.warn("Auto translation on save draft warning:", transErr);
        }
      }

      const currentImages = Array.isArray(imageList) && imageList.length > 0
        ? imageList
        : pImageUrls.split("\n").map((s) => s.trim()).filter(Boolean);

      const updatedDraft: ScrapedPublicationDraft = {
        url: pWebsite || (activeDraftQueueIndex !== null && queue[activeDraftQueueIndex]?.url) || "",
        title: currentTitleI18n.es || pTitle,
        titleI18n: currentTitleI18n,
        description: currentDescI18n.es || pDescription,
        descriptionI18n: currentDescI18n,
        publisherName: pPublisherName,
        category: pCategory,
        subcategory: pSubcategory,
        categorySelections: pCategorySelections,
        subcategorySelections: pSubcategorySelections,
        country: pCountry,
        city: pCity,
        headquarterCountry: pHeadquarterCountry,
        headquarterCity: pHeadquarterCity,
        locationAddress: pLocationAddress,
        website: pWebsite,
        currency: pCurrency,
        price: pPrice,
        pricePeriod: pPricePeriod,
        languages: pLanguages,
        providerRating: pProviderRating,
        providerReviewCount: pProviderReviewCount,
        providerCommentsUrl: pProviderCommentsUrl,
        providerStartYear: pProviderStartYear,
        providerLogo: pProviderLogo,
        providerInfoI18n: pProviderInfoI18n,
        destinationCountries: pReceivingCountries,
        images: currentImages,
        socialLinksDetailed: pSocialLinksDetailed,
        extraDescriptions: currentExtraDescriptions,
        applicationDeadline: pFieldsBase.applicationDeadline || undefined,
        prestaciones: pPrestaciones,
        status: (pStatus as any) || "draft",
      };

      if (activeDraftQueueIndex !== null && activeDraftQueueIndex >= 0 && activeDraftQueueIndex < queue.length) {
        queue[activeDraftQueueIndex] = { ...queue[activeDraftQueueIndex], ...updatedDraft };
      } else {
        const foundIdx = queue.findIndex((d) => d.website && d.website === pWebsite);
        if (foundIdx >= 0) {
          queue[foundIdx] = { ...queue[foundIdx], ...updatedDraft };
          setActiveDraftQueueIndex(foundIdx);
        } else {
          queue.push(updatedDraft);
          setActiveDraftQueueIndex(queue.length - 1);
        }
      }

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("tgn_ai_drafts_queue", JSON.stringify(queue));
        window.dispatchEvent(new CustomEvent("tgn_drafts_queue_updated", { detail: queue }));
      }
      setSaveMessage("✓ Borrador actualizado en la lista de webs escrapeadas.");
      setShowPublicationEditor(false);
      setActiveDraftQueueIndex(null);
      setEditingId(null);
      setAiModalOpen(true);
    } catch (err) {
      console.error("Error saving draft back to queue:", err);
      alert("Error al guardar el borrador en la lista.");
    }
  };

  const handleOpenAiRefineModal = (
    fieldType: RefineFieldType,
    blockIndex?: number
  ) => {
    const sourceLang = pLang || "es";
    let currentValue = "";
    let currentTitleValue = "";
    let initialPrompt = "";

    if (fieldType === "title") {
      currentValue = (pTitleI18n[sourceLang] || (sourceLang === "es" ? pTitle : "") || pTitleI18n.es || "").trim();
      initialPrompt = (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_title_prompt") : null) || "";
    } else if (fieldType === "description") {
      currentValue = (pDescriptionI18n[sourceLang] || (sourceLang === "es" ? pDescription : "") || pDescriptionI18n.es || "").trim();
      initialPrompt = (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_desc_prompt") : null) || "";
    } else if (fieldType === "provider_info") {
      currentValue = (pProviderInfoI18n[sourceLang] || pProviderInfoI18n.es || "").trim();
      initialPrompt = "Mejorar la descripción institucional y trayectoria del oferente";
    } else if (fieldType === "extra_block" && typeof blockIndex === "number") {
      const block = pExtraDescriptions[blockIndex];
      currentTitleValue = (block?.titleI18n?.[sourceLang] || block?.titleI18n?.es || block?.title || "").trim();
      currentValue = (block?.bodyI18n?.[sourceLang] || block?.bodyI18n?.es || block?.body || "").trim();
      initialPrompt = (block as any)?.prompt || "";
      if (!initialPrompt && typeof window !== "undefined") {
        try {
          const rawBlocks = window.localStorage.getItem("tgn_custom_scraper_blocks");
          if (rawBlocks) {
            const list: Array<{ title: string; prompt?: string }> = JSON.parse(rawBlocks);
            const found = list.find((b) => b.title?.toLowerCase() === currentTitleValue.toLowerCase());
            if (found?.prompt) initialPrompt = found.prompt;
          }
        } catch {}
      }
    } else if (fieldType === "new_extra_block") {
      currentValue = "";
      currentTitleValue = "";
      initialPrompt = "";
    }

    setAiRefineState({
      isOpen: true,
      fieldType,
      currentValue,
      currentTitleValue,
      initialPrompt,
      blockIndex,
    });
  };

  const handleAddCustomSavedBlocks = () => {
    let customList: Array<{ title: string; prompt?: string }> = [];
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_scraper_blocks") : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) customList = parsed;
      }
    } catch {}

    if (!customList.length) {
      alert("No hay bloques personalizados creados en el sistema.");
      return;
    }

    setPExtraDescriptions((prev) => {
      const existingTitles = new Set(prev.map((b) => b.title.trim().toLowerCase()));
      const toAdd: ExtraDescription[] = [];

      customList.forEach((c) => {
        const titleClean = String(c.title || "").trim();
        if (titleClean && !existingTitles.has(titleClean.toLowerCase())) {
          existingTitles.add(titleClean.toLowerCase());
          toAdd.push({
            title: titleClean,
            body: "",
            titleI18n: { es: titleClean },
            bodyI18n: { es: "" },
            lang: "es",
            visibleInCard: false,
            prompt: c.prompt,
          });
        }
      });

      if (!toAdd.length) {
        alert("Todos los bloques guardados ya están presentes en esta publicación.");
        return prev;
      }

      setSaveMessage(`✨ Se agregaron ${toAdd.length} bloque(s) guardado(s) con sus títulos.`);
      return [...prev, ...toAdd];
    });
  };

  const handleApplyAiRefinement = (data: {
    resultText: string;
    resultTitle?: string;
    translations?: {
      es?: string;
      en?: string;
      pt?: string;
      it?: string;
      titleI18n?: Record<string, string>;
      bodyI18n?: Record<string, string>;
    };
    blockIndex?: number;
    promptUsed?: string;
  }) => {
    const { resultText, resultTitle, translations, blockIndex, promptUsed } = data;
    const sourceLang = pLang || "es";

    if (aiRefineState.fieldType === "title") {
      if (translations && (translations.en || translations.pt || translations.it)) {
        setPTitleI18n((prev) => ({
          ...prev,
          ...translations,
          [sourceLang]: resultText,
          ...(sourceLang === "es" ? { es: resultText } : {}),
        }));
      } else {
        setPTitleI18n((prev) => ({ ...prev, [sourceLang]: resultText }));
      }
      if (sourceLang === "es" || !pTitle) setPTitle(resultText);
    } else if (aiRefineState.fieldType === "description") {
      if (translations && (translations.en || translations.pt || translations.it)) {
        setPDescriptionI18n((prev) => ({
          ...prev,
          ...translations,
          [sourceLang]: resultText,
          ...(sourceLang === "es" ? { es: resultText } : {}),
        }));
      } else {
        setPDescriptionI18n((prev) => ({
          ...prev,
          [sourceLang]: resultText,
          ...(sourceLang === "es" ? { es: resultText } : {}),
        }));
      }
      if (sourceLang === "es" || !pDescription) setPDescription(resultText);
    } else if (aiRefineState.fieldType === "provider_info") {
      if (translations && (translations.en || translations.pt || translations.it)) {
        setPProviderInfoI18n((prev) => ({
          ...prev,
          ...translations,
          [sourceLang]: resultText,
          ...(sourceLang === "es" ? { es: resultText } : {}),
        }));
      } else {
        setPProviderInfoI18n((prev) => ({ ...prev, [sourceLang]: resultText }));
      }
    } else if (aiRefineState.fieldType === "extra_block" && typeof blockIndex === "number") {
      setPExtraDescriptions((prev) =>
        prev.map((d, i) => {
          if (i !== blockIndex) return d;
          const nextTitleI18n = translations?.titleI18n
            ? { ...(d.titleI18n || {}), ...translations.titleI18n, [sourceLang]: resultTitle || d.titleI18n?.[sourceLang] || "" }
            : { ...(d.titleI18n || {}), [sourceLang]: resultTitle || d.titleI18n?.[sourceLang] || "" };
          const nextBodyI18n = translations?.bodyI18n
            ? { ...(d.bodyI18n || {}), ...translations.bodyI18n, [sourceLang]: resultText }
            : { ...(d.bodyI18n || {}), [sourceLang]: resultText };
          return {
            ...d,
            title: sourceLang === "es" && resultTitle ? resultTitle : (d.title || nextTitleI18n.es || resultTitle || ""),
            body: sourceLang === "es" ? resultText : (d.body || nextBodyI18n.es || resultText),
            titleI18n: nextTitleI18n,
            bodyI18n: nextBodyI18n,
            prompt: promptUsed || d.prompt,
          };
        })
      );
    } else if (aiRefineState.fieldType === "new_extra_block") {
      const newTitle = resultTitle || "Información adicional";
      const tMap = translations?.titleI18n || { es: newTitle, en: newTitle, pt: newTitle, it: newTitle };
      const bMap = translations?.bodyI18n || { es: resultText, en: resultText, pt: resultText, it: resultText };
      setPExtraDescriptions((prev) => [
        ...prev,
        {
          title: newTitle,
          body: resultText,
          titleI18n: tMap,
          bodyI18n: bMap,
          lang: "es",
          visibleInCard: false,
          prompt: promptUsed,
        },
      ]);
    }
    setAiRefineState((prev) => ({ ...prev, isOpen: false }));
  };

  async function deletePublication(id: string) {
    const publication = publications.find((item) => item.id === id);
    const label = publication?.primaryGroupKey === "prestacion" ? "prestación" : "publicación";
    const title = publication?.title ? `"${publication.title}"` : `esta ${label}`;
    setConfirmDeleteModal({
      isOpen: true,
      title: `Eliminar ${label}`,
      message: `¿Seguro que querés eliminar la ${label} ${title}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        setPublications((prev) => prev.filter((p) => p.id !== id));
        setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {} });
        await api(`/api/admin/publications?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
        await refresh();
      },
    });
  }

  async function deleteTravelService(id: string) {
    const service = travelServices.find((item) => item.id === id);
    const serviceExtra = parseTravelServiceExtra(service ?? ({} as any));
    const rootEmailKey = providerRootEmail(service ?? ({} as any)) || `service:${id}`;
    const nameByEmail = firstOferenteDisplayNameByEmail.get(rootEmailKey);
    const fallbackName = providerDisplayName(service ?? ({} as any));
    const name = nameByEmail || service?.email || fallbackName || "solicitud";
    const kind = providerRequestKindDisplayLabel(serviceExtra.requestKind) || "solicitud";

    setConfirmDeleteModal({
      isOpen: true,
      title: `Eliminar ${kind.toLowerCase()}`,
      message: `¿Seguro que querés eliminar la ${kind.toLowerCase()} de "${name}"? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        setTravelServices((prev) => prev.filter((item) => item.id !== id));
        if (detailTravelService?.id === id) {
          setDetailTravelService(null);
          setDetailImageExpanded(null);
        }
        setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {} });
        await api(`/api/travel-services?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
        await refresh();
      },
    });
  }

  async function updatePublicationStatus(id: string, status: "active" | "rejected" | "needs_info") {
    await api("/api/admin/publications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await refresh();
  }

  function editPublication(pub: Publication) {
    setShowPublicationEditor(true);
    window.setTimeout(() => publicationsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    setPTourismType("receptivo");
    setEditingId(pub.id);
    const cleanInitialTitle = pub.title && !/^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(pub.title).trim())
      ? pub.title
      : pub.publisherName
      ? `Publicación de ${pub.publisherName}`
      : "";
    setPTitle(cleanInitialTitle);
    setPTitleI18n(
      pub.titleI18n?.es && !/^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(pub.titleI18n.es).trim())
        ? pub.titleI18n
        : { es: cleanInitialTitle }
    );
    setPDescription(pub.description ?? "");
    setPDescriptionI18n(pub.descriptionI18n ?? { es: pub.description ?? "" });
    setPPublisherName(pub.publisherName ?? "");
    setPProviderEmail(String((pub.fields as any)?.providerEmail ?? ""));
    setPStatus(pub.status ?? "active");
    setPFeatured(Boolean(pub.featured));
    setPPartner(Boolean((pub.fields as any)?.partner));
    setPIsPaid(isPaidPublication(pub));
    setPCategory(pub.category ?? "");
    setPCategoryI18n(pub.categoryI18n ?? null);
    setPSubcategory(pub.subcategory ?? "");
    setPSubcategoryI18n(pub.subcategoryI18n ?? null);
    const fieldCategorySelections = Array.isArray((pub.fields as any)?.categorySelections)
      ? (pub.fields as any).categorySelections.map((entry: any) => String(entry ?? "").trim()).filter(Boolean)
      : [];
    const fieldSubcategorySelections = Array.isArray((pub.fields as any)?.subcategorySelections)
      ? (pub.fields as any).subcategorySelections.map((entry: any) => String(entry ?? "").trim()).filter(Boolean)
      : [];
    setPCategorySelections(fieldCategorySelections.length ? fieldCategorySelections : (pub.category ? [pub.category] : []));
    setPSubcategorySelections(fieldSubcategorySelections.length ? fieldSubcategorySelections : (pub.subcategory ? [pub.subcategory] : []));
    setPPrimaryGroupKey(pub.primaryGroupKey || "category");
    setPCategoryOptionId("");
    setPSubcategoryOptionId("");
    setPContentLanguage(pub.contentLanguage ?? "es");
    setPCountry(pub.country ?? "");
    const headquarterRaw = Array.isArray((pub.fields as any)?.headquarterLocations)
      ? (pub.fields as any).headquarterLocations
          .map((loc: any) => ({
            country: String(loc?.country ?? "").trim(),
            city: String(loc?.city ?? "").trim(),
            mapUrl: String(loc?.mapUrl ?? "").trim(),
          }))
          .filter((loc: any) => loc.country || loc.city || loc.mapUrl)
      : [];
    const primaryHeadquarter = headquarterRaw[0] ?? {
      country: String(pub.headquarterCountry ?? "").trim(),
      city: "",
      mapUrl: "",
    };
    setPHeadquarterCountry(primaryHeadquarter.country);
    setPHeadquarterCity(primaryHeadquarter.city);
    setPHeadquarterMapUrl(primaryHeadquarter.mapUrl);
    setPHeadquarterExtras(headquarterRaw.slice(1));
    setPCity(pub.city ?? "");
    setPCurrency(pub.currency ?? "");
    setPPrice(pub.price ?? "");
    setPPricePeriod((pub.fields as any)?.pricePeriod ?? "month");
    const normalizedPriceByCurrency = Array.isArray((pub.fields as any)?.priceByCurrency)
      ? (pub.fields as any).priceByCurrency
          .map((entry: any) => ({ currency: String(entry?.currency ?? "").trim(), amount: String(entry?.amount ?? "").trim() }))
          .filter((entry: ExtraPrice, index: number, self: ExtraPrice[]) => entry.currency && entry.amount && self.findIndex((item) => item.currency === entry.currency) === index)
      : [];
    setPExtraPrices(normalizedPriceByCurrency.filter((entry: ExtraPrice) => entry.currency !== String(pub.currency ?? "").trim()));
    setPLanguages(
      Array.isArray(pub.languages) ? pub.languages.join(", ") : (pub.languages ?? "")
    );
    const existingImages = Array.isArray(pub.images)
      ? pub.images
      : typeof pub.images === "string"
        ? splitLines(pub.images)
        : [];
    const imageAssets = Array.isArray((pub.fields as any)?.imageAssets) ? ((pub.fields as any).imageAssets as ImageAsset[]) : [];
    const existingImageEntries = Array.from(
      new Set(
        [
          ...existingImages.flatMap((img) => splitLines(String(img ?? ""))),
          ...imageAssets.map((asset) => imageAssetToUrl(asset)).map((url) => String(url ?? "").trim()).filter(Boolean),
        ].filter((url) => Boolean(url) && isUsableImageUrl(String(url)))
      )
    );
    const imageUrls = existingImageEntries.filter((img) => !String(img).startsWith("data:image"));
    const imageUploads = existingImageEntries.filter((img) => String(img).startsWith("data:image"));
    setPImageUrls(imageUrls.join("\n"));
    setPImageUploads(imageUploads);
    setPImageUploadAssets(imageAssets);
    setPWebsite(pub.website ?? "");
    setPFieldsBase((pub.fields as Record<string, any>) ?? {});
    const savedAiMeta =
      (pub.fields as any)?.aiScraperMeta && typeof (pub.fields as any).aiScraperMeta === "object"
        ? (pub.fields as any).aiScraperMeta
        : null;
    activeScrapedFactsRef.current = savedAiMeta
      ? {
          scrapedHeadings: Array.isArray(savedAiMeta.scrapedHeadings) ? savedAiMeta.scrapedHeadings : undefined,
          scrapedParagraphs: Array.isArray(savedAiMeta.scrapedParagraphs) ? savedAiMeta.scrapedParagraphs : undefined,
          scrapedTextContent: typeof savedAiMeta.scrapedTextContent === "string" ? savedAiMeta.scrapedTextContent : undefined,
          rawPageTitle: typeof savedAiMeta.rawPageTitle === "string" ? savedAiMeta.rawPageTitle : undefined,
          customTitlePrompt: typeof savedAiMeta.customTitlePrompt === "string" ? savedAiMeta.customTitlePrompt : "",
          customDescPrompt: typeof savedAiMeta.customDescPrompt === "string" ? savedAiMeta.customDescPrompt : "",
        }
      : {};
    setPLocationAddress((pub.fields as any)?.locationAddress ?? "");
    const destinationRaw = Array.isArray((pub.fields as any)?.travelDestinations)
      ? (pub.fields as any).travelDestinations
          .map((loc: any) => ({
            country: String(loc?.country ?? "").trim(),
            city: String(loc?.city ?? "").trim(),
            mapUrl: String(loc?.mapUrl ?? "").trim(),
          }))
          .filter((loc: any) => loc.country || loc.city || loc.mapUrl)
      : [];
    const fallbackLocations = Array.isArray((pub.fields as any)?.offerLocations)
      ? (pub.fields as any).offerLocations.map((loc: any) => ({
          country: String(loc?.country ?? "").trim(),
          city: String(loc?.region ?? "").trim(),
          mapUrl: String(loc?.address ?? "").trim(),
        }))
      : [];
    const fallbackDestinations = Array.isArray((pub.fields as any)?.destinationCountries)
      ? (pub.fields as any).destinationCountries.map((country: string) => ({
          country: String(country ?? "").trim(),
          city: "",
          mapUrl: "",
        }))
      : [];
    const useCountryFallback = !destinationRaw.length && !fallbackLocations.length;
    const combinedDestinations = uniqueLocations([
      ...destinationRaw,
      ...fallbackLocations,
      ...(useCountryFallback ? fallbackDestinations : []),
    ]);
    const primaryDestinationKey = locationKey(
      normalizeLocation({
        country: pub.country ?? "",
        city: pub.city ?? "",
        mapUrl: (pub.fields as any)?.locationAddress ?? "",
      })
    );
    const rawReceivingMode = String((pub.fields as any)?.receivingCountriesMode ?? "").toLowerCase();
    const resolvedReceivingMode =
      rawReceivingMode === "all" || rawReceivingMode === "only" || rawReceivingMode === "except"
        ? rawReceivingMode
        : (pub.fields as any)?.receivingCountriesAll === false
          ? "only"
          : "all";
    setPReceivingCountries(
      Array.isArray((pub.fields as any)?.receivingCountries)
        ? (pub.fields as any).receivingCountries
        : []
    );
    setPReceivingCountriesMode(resolvedReceivingMode as "all" | "only" | "except");
    setPProviderInfoI18n((pub.fields as any)?.providerInfoI18n ?? { es: "" });
    setPProviderInfoLang("es");
    setPProviderRating(String((pub.fields as any)?.providerRating ?? "4"));
    setPProviderReviewCount(String((pub.fields as any)?.providerReviewCount ?? "0"));
    setPProviderCommentsUrl((pub.fields as any)?.providerCommentsUrl ?? "");
    setPProviderStartYear((pub.fields as any)?.providerStartYear ?? "");
    setPProviderActivity((pub.fields as any)?.providerActivity ?? "");
    setPProviderType((pub.fields as any)?.providerType ?? "");
    const legacyProviderActivity = String((pub.fields as any)?.providerActivity ?? "").trim();
    const legacyProviderType = String((pub.fields as any)?.providerType ?? "").trim();
    const providerActivities = Array.isArray((pub.fields as any)?.providerActivities)
      ? (pub.fields as any).providerActivities.map((entry: any) => String(entry)).filter(Boolean)
      : [];
    const providerTypes = Array.isArray((pub.fields as any)?.providerTypes)
      ? (pub.fields as any).providerTypes.map((entry: any) => String(entry)).filter(Boolean)
      : [];
    setPProviderActivities(providerActivities.length ? providerActivities : (legacyProviderActivity ? [legacyProviderActivity] : []));
    setPProviderTypes(providerTypes.length ? providerTypes : (legacyProviderType ? [legacyProviderType] : []));
    setPProviderModalities(
      Array.isArray((pub.fields as any)?.providerModalities)
        ? (pub.fields as any).providerModalities.map((entry: any) => String(entry))
        : []
    );
    setPProviderOrigin((pub.fields as any)?.providerOrigin ?? "");
    setPProviderLogo((pub.fields as any)?.providerLogo ?? "");
    setPPrestaciones(
      Array.isArray((pub.fields as any)?.prestaciones)
        ? (pub.fields as any).prestaciones.map((entry: any) => String(entry))
        : []
    );
    const linkedPrestacionCategory =
      String((pub.fields as any)?.prestationResources?.[0]?.prestationRef ?? "").trim() ||
      String((pub.fields as any)?.prestationSteps?.[0]?.prestationRef ?? "").trim() ||
      String((pub.fields as any)?.prestationFaqs?.[0]?.prestationRef ?? "").trim() ||
      String((pub.fields as any)?.prestationColorBlocks?.[0]?.prestationRef ?? "").trim();
    const resolvedPrestacionCategory = linkedPrestacionCategory ||
      (Array.isArray((pub.fields as any)?.prestaciones) && (pub.fields as any).prestaciones.length
        ? String((pub.fields as any).prestaciones[0] ?? "").trim()
        : "");
    setPPrestacionCategory(pub.primaryGroupKey === "prestacion" ? resolvedPrestacionCategory : linkedPrestacionCategory);
    setPPrestacionDestinationCountries(
      Array.isArray((pub.fields as any)?.destinationCountries)
        ? (pub.fields as any).destinationCountries.map((entry: any) => String(entry ?? "")).filter(Boolean)
        : Array.isArray((pub.fields as any)?.travelDestinations)
          ? (pub.fields as any).travelDestinations.map((entry: any) => String(entry?.country ?? "")).filter(Boolean)
          : pub.country
            ? [String(pub.country)]
            : []
    );
    setPEditorMode(pub.primaryGroupKey === "prestacion" ? "prestacion" : "publicacion");
    setPPrestacionHeroImage(String((pub.fields as any)?.prestationHeroImage ?? ""));
    setPPrestacionHeroImageI18n((pub.fields as any)?.prestationHeroImageI18n ?? { es: String((pub.fields as any)?.prestationHeroImage ?? "") });
    setPPrestacionHeroTitleI18n((pub.fields as any)?.prestationHeroTitleI18n ?? { es: String((pub.fields as any)?.prestationHeroTitle ?? "") });
    setPPrestacionHeroSubtitleI18n((pub.fields as any)?.prestationHeroSubtitleI18n ?? { es: String((pub.fields as any)?.prestationHeroSubtitle ?? "") });
    setPPrestacionHeroInfoBlocks(
      Array.isArray((pub.fields as any)?.prestationHeroInfoBlocks)
        ? (pub.fields as any).prestationHeroInfoBlocks.map((entry: any) => ({
            title: String(entry?.title ?? ""),
            titleI18n: (entry?.titleI18n ?? { es: String(entry?.title ?? "") }) as I18nRecord,
            text: String(entry?.text ?? ""),
            textI18n: (entry?.textI18n ?? { es: String(entry?.text ?? "") }) as I18nRecord,
            bgColor: String(entry?.bgColor ?? "#DBEAFE"),
            textColor: String(entry?.textColor ?? "#1E3A8A"),
          }))
        : [createEmptyPrestacionHeroInfoBlock()]
    );
    setPPrestacionRelatedIds(
      Array.isArray((pub.fields as any)?.prestationRelatedPublicationIds)
        ? (pub.fields as any).prestationRelatedPublicationIds.map((entry: any) => String(entry)).filter(Boolean)
        : []
    );
    setPPrestacionResources(
      Array.isArray((pub.fields as any)?.prestationResources)
        ? (pub.fields as any).prestationResources.map((entry: any) => ({
            title: String(entry?.title ?? ""),
            titleI18n: (entry?.titleI18n ?? { es: String(entry?.title ?? "") }) as I18nRecord,
            subtitle: String(entry?.subtitle ?? ""),
            subtitleI18n: (entry?.subtitleI18n ?? { es: String(entry?.subtitle ?? "") }) as I18nRecord,
            image: String(entry?.image ?? ""),
            imageI18n: (entry?.imageI18n ?? { es: String(entry?.image ?? "") }) as I18nRecord,
            prestationRef: String(entry?.prestationRef ?? ""),
            checkItems: Array.isArray(entry?.checkItems)
              ? entry.checkItems.map((item: any) => String(item)).filter(Boolean)
              : [],
            checkItemsI18n: Array.isArray(entry?.checkItemsI18n)
              ? entry.checkItemsI18n.map((item: any, idx: number) => ((item ?? { es: String(entry?.checkItems?.[idx] ?? "") }) as I18nRecord))
              : Array.isArray(entry?.checkItems)
                ? entry.checkItems.map((item: any) => ({ es: String(item ?? "") }))
                : [],
            buttons: Array.isArray(entry?.buttons)
              ? entry.buttons
                  .map((btn: any) => ({
                    label: String(btn?.label ?? ""),
                    labelI18n: (btn?.labelI18n ?? { es: String(btn?.label ?? "") }) as I18nRecord,
                    url: String(btn?.url ?? ""),
                    style: btn?.style === "secondary" ? "secondary" : "primary",
                    bgColor: String(btn?.bgColor ?? (btn?.style === "secondary" ? "#FFFFFF" : "#2563EB")),
                    textColor: String(btn?.textColor ?? (btn?.style === "secondary" ? "#1D4ED8" : "#FFFFFF")),
                  }))
                  .filter((btn: any) => btn.label || btn.url)
              : [],
            colorNoteTitle: String(entry?.colorNoteTitle ?? ""),
            colorNoteTitleI18n: (entry?.colorNoteTitleI18n ?? { es: String(entry?.colorNoteTitle ?? "") }) as I18nRecord,
            colorNoteText: String(entry?.colorNoteText ?? ""),
            colorNoteTextI18n: (entry?.colorNoteTextI18n ?? { es: String(entry?.colorNoteText ?? "") }) as I18nRecord,
            colorNoteBgColor: String(entry?.colorNoteBgColor ?? "#EEF2FF"),
            colorNoteTextColor: String(entry?.colorNoteTextColor ?? "#1E3A8A"),
          }))
        : [createEmptyPrestacionResource()]
    );
    setPPrestacionSteps(
      Array.isArray((pub.fields as any)?.prestationSteps)
        ? (pub.fields as any).prestationSteps.map((entry: any) => ({
            title: String(entry?.title ?? ""),
            titleI18n: (entry?.titleI18n ?? { es: String(entry?.title ?? "") }) as I18nRecord,
            subtitle: String(entry?.subtitle ?? ""),
            subtitleI18n: (entry?.subtitleI18n ?? { es: String(entry?.subtitle ?? "") }) as I18nRecord,
            image: String(entry?.image ?? ""),
            imageI18n: (entry?.imageI18n ?? { es: String(entry?.image ?? "") }) as I18nRecord,
            prestationRef: String(entry?.prestationRef ?? ""),
          }))
        : [createEmptyPrestacionStep()]
    );
    setPPrestacionFaqs(
      Array.isArray((pub.fields as any)?.prestationFaqs)
        ? (pub.fields as any).prestationFaqs.map((entry: any) => ({ question: String(entry?.question ?? ""), questionI18n: (entry?.questionI18n ?? { es: String(entry?.question ?? "") }) as I18nRecord, answer: String(entry?.answer ?? ""), answerI18n: (entry?.answerI18n ?? { es: String(entry?.answer ?? "") }) as I18nRecord, prestationRef: String(entry?.prestationRef ?? "") }))
        : [createEmptyPrestacionFaq()]
    );
    setPPrestacionColorBlocks(
      Array.isArray((pub.fields as any)?.prestationColorBlocks)
        ? (pub.fields as any).prestationColorBlocks.map((entry: any) => ({
            title: String(entry?.title ?? ""),
            text: String(entry?.text ?? ""),
            bgColor: String(entry?.bgColor ?? "#EEF2FF"),
            textColor: String(entry?.textColor ?? "#312E81"),
            prestationRef: String(entry?.prestationRef ?? ""),
          }))
        : [createEmptyPrestacionColorBlock()]
    );
    setPExtraDescriptions(
      Array.isArray((pub.fields as any)?.extraDescriptions)
        ? (pub.fields as any).extraDescriptions.map((d: any) => {
            const title = String(d?.title ?? "");
            const body = String(d?.body ?? "");
            const titleI18n = (d?.titleI18n ?? null) as I18nRecord | null;
            const bodyI18n = (d?.bodyI18n ?? null) as I18nRecord | null;
            const fallbackTitle = titleI18n?.es ?? title;
            const fallbackBody = bodyI18n?.es ?? body;
            return {
              title: fallbackTitle,
              body: fallbackBody,
              titleI18n: titleI18n ?? { es: fallbackTitle },
              bodyI18n: bodyI18n ?? { es: fallbackBody },
              lang: "es" as Lang,
              visibleInCard: booleanLike(d?.visibleInCard),
              ...(typeof d?.prompt === "string" && d.prompt ? { prompt: d.prompt } : {}),
            };
          })
        : []
    );
    setPTourismType((pub.fields as any)?.tourismType === "emisivo" ? "emisivo" : "receptivo");
    const detailedLinks = Array.isArray((pub.fields as any)?.socialLinksDetailed)
      ? (pub.fields as any).socialLinksDetailed
          .map((entry: any) => ({
            kind: String(entry?.kind ?? ""),
            label: String(entry?.label ?? ""),
            ...(entry?.labelI18n ? { labelI18n: entry.labelI18n as I18nRecord } : {}),
            url: String(entry?.url ?? ""),
          }))
          .filter((entry: any) => entry.kind && entry.url)
      : [];
    if (detailedLinks.length) {
      setPSocialLinksDetailed(detailedLinks);
    } else {
      const legacyLinks = pub.socialLinks ?? {};
      const mapped = Object.entries(legacyLinks)
        .map(([kind, url]) => ({
          kind,
          label: "",
          url: String(url ?? ""),
        }))
        .filter((entry) => entry.url);
      setPSocialLinksDetailed(mapped);
    }
    if (pub.expiration) {
      const expirationDate = new Date(pub.expiration);
      if (!Number.isNaN(expirationDate.getTime())) {
        const year = expirationDate.getFullYear();
        const month = String(expirationDate.getMonth() + 1).padStart(2, "0");
        const day = String(expirationDate.getDate()).padStart(2, "0");
        const hours = String(expirationDate.getHours()).padStart(2, "0");
        const minutes = String(expirationDate.getMinutes()).padStart(2, "0");
        setPExpirationDate(`${year}-${month}-${day}`);
        setPExpirationTime(`${hours}:${minutes}`);
      } else {
        setPExpirationDate("");
        setPExpirationTime("");
      }
    } else {
      setPExpirationDate("");
      setPExpirationTime("");
    }
    setPFilterOptionIds((pub.filterOptions ?? []).map((f) => f.filterOptionId));
  }

  function copyPublication(pub: Publication) {
    editPublication(pub);
    setEditingId(null);
    setPStatus("draft");
    setPFeatured(false);
    setPPartner(false);
    setPIsPaid(false);
    setPTitleI18n((prev) => ({ ...prev, es: `${String(prev.es ?? pub.title ?? "").trim()} (copia)` }));
    setPTitle((prev) => `${String(prev || pub.title || "").trim()} (copia)`);
      setSaveMessage("Copia cargada. Editá los campos necesarios y guardá como nueva publicación.");
    window.setTimeout(() => setSaveMessage(""), 4500);
  }

  function cancelEdit() {
    setPPrestacionHeroTitleI18n({ es: "" });
    setPPrestacionHeroSubtitleI18n({ es: "" });
    setPEditorMode("publicacion");
    setPPrestacionCategory("");
    setActiveDraftQueueIndex(null);
    activeScrapedFactsRef.current = {};
    setEditingId(null);
    setSaveMessage("");
    setPTitle("");
    setPTitleI18n({ es: "" });
    setPDescription("");
    setPDescriptionI18n({ es: "" });
    setPPublisherName("");
    setPProviderEmail("");
    setPStatus("active");
    setPFeatured(false);
    setPPartner(false);
    setPIsPaid(false);
    setPCategory("");
    setPCategoryI18n(null);
    setPSubcategory("");
    setPSubcategoryI18n(null);
    setPCategorySelections([]);
    setPSubcategorySelections([]);
    setPPrimaryGroupKey("category");
    setPCategoryOptionId("");
    setPSubcategoryOptionId("");
    setPContentLanguage("es");
    setPCountry("");
    setPHeadquarterCountry("");
    setPHeadquarterCity("");
    setPHeadquarterMapUrl("");
    setPHeadquarterExtras([]);
    setPCity("");
    setPCurrency("ARS");
    setPPrice("");
    setPPricePeriod("month");
    setPLanguages("");
    setPImageUrls("");
    setPImageUploads([]);
    setPWebsite("");
    setPLocationAddress("");
    setPReceivingCountries([]);
    setPReceivingCountriesMode("all");
    setPTourismType("receptivo");
    setPExtraDescriptions([]);
    setPProviderInfoLang("es");
    setPProviderInfoI18n({ es: "" });
    setPProviderRating("4");
    setPProviderReviewCount("0");
    setPProviderCommentsUrl("");
    setPProviderStartYear("");
    setPProviderActivity("");
    setPProviderType("");
    setPProviderActivities([]);
    setPProviderTypes([]);
    setPProviderModalities([]);
    setPPrestaciones([]);
    setPPrestacionDestinationCountries([]);
    setPProviderOrigin("");
    setPProviderLogo("");
    setPFieldsBase({});
    setPSocialLinksDetailed([]);
    setPExpirationDate("");
    setPExpirationTime("");
    setPFilterOptionIds([]);
  }

  const adminFilterGroups = useMemo(() => filterGroups, [filterGroups]);
  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((category) => map.set(category.id, category));
    return map;
  }, [categories]);

  const resolveCategoryBlockId = (category: Category, seen = new Set<string>()): string | null => {
    if (seen.has(category.id)) return null;
    seen.add(category.id);
    if (category.blockId) return filterGroupById.has(category.blockId) ? category.blockId : null;
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (!parent) return null;
      return resolveCategoryBlockId(parent, seen);
    }
    return null;
  };

  const resolveCategoryTaxonomyType = (category: Category, seen = new Set<string>()): string | null => {
    if (seen.has(category.id)) return "categoria";
    seen.add(category.id);
    const ownTaxonomyType = normalizeTaxonomyTypeAlias(category.taxonomyType || "predeterminado");
    if (ownTaxonomyType && !["", "default", "inherit", "predeterminado"].includes(ownTaxonomyType)) return ownTaxonomyType;
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (parent) return resolveCategoryTaxonomyType(parent, seen);
    }
    const effectiveBlockId = resolveCategoryBlockId(category);
    if (effectiveBlockId) {
      const block = filterGroupById.get(effectiveBlockId);
      const blockTaxonomyType = normalizeTaxonomyTypeAlias(block?.taxonomyType || "predeterminado");
      if (blockTaxonomyType && !["", "default", "predeterminado"].includes(blockTaxonomyType)) return blockTaxonomyType;

      const blockLabelNorm = String(block?.label ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (blockLabelNorm.includes("categor") || blockLabelNorm.includes("proposito")) {
        return "categoria";
      }
      if (blockLabelNorm.includes("actividad") || blockLabelNorm.includes("sector")) {
        return "actividad";
      }
      if (blockLabelNorm.includes("tipo") || blockLabelNorm.includes("perfil")) {
        return "tipo";
      }
      if (blockLabelNorm.includes("modalidad")) {
        return "modalidad";
      }
      if (blockLabelNorm.includes("prestacion")) {
        return "prestacion";
      }
      if (blockLabelNorm.includes("idioma")) {
        return "idiomas";
      }
      const hasChildren = (childrenBy.get(category.id) ?? []).length > 0;
      if (!hasChildren) {
        return "filtro";
      }
    }
    return "categoria";
  };
  const resolveInheritedCategoryTaxonomyType = (category: Category): string | null => {
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (parent) return resolveCategoryTaxonomyType(parent);
    }
    const effectiveBlockId = resolveCategoryBlockId(category);
    if (effectiveBlockId) {
      const block = filterGroupById.get(effectiveBlockId);
      const blockTaxonomyType = normalizeTaxonomyTypeAlias(block?.taxonomyType || "predeterminado");
      if (blockTaxonomyType && !["", "default", "predeterminado"].includes(blockTaxonomyType)) return blockTaxonomyType;
      const blockLabelNorm = String(block?.label ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (blockLabelNorm.includes("categor") || blockLabelNorm.includes("proposito")) return "categoria";
      if (blockLabelNorm.includes("actividad") || blockLabelNorm.includes("sector")) return "actividad";
      if (blockLabelNorm.includes("tipo") || blockLabelNorm.includes("perfil")) return "tipo";
      if (blockLabelNorm.includes("modalidad")) return "modalidad";
      if (blockLabelNorm.includes("prestacion")) return "prestacion";
      if (blockLabelNorm.includes("idioma")) return "idiomas";
      const hasChildren = (childrenBy.get(category.id) ?? []).length > 0;
      if (!hasChildren) return "filtro";
    }
    return "categoria";
  };
  const getCategoryCustomTaxonomyNotice = (category: Category): string | null => {
    const resolved = resolveCategoryTaxonomyType(category);
    const inherited = resolveInheritedCategoryTaxonomyType(category);
    if (!resolved || !inherited) return null;
    if (resolved === inherited) return null;
    return `Tipo de filtro propio: ${resolved} (no hereda el tipo de filtro del bloque)`;
  };

  const isCategoryRenderable = (category: Category): boolean => {
    if (category.parentId && !categoryById.has(category.parentId)) return false;
    const resolvedTaxonomyType = resolveCategoryTaxonomyType(category);
    if (!resolvedTaxonomyType) return false;
    return true;
  };

  const validRoots = useMemo(
    () => roots.filter((root) => isCategoryRenderable(root)),
    [roots, categories, filterGroups]
  );

  const modalidadRoots = useMemo(
    () => validRoots.filter((root) => resolveCategoryTaxonomyType(root) === "modalidad"),
    [validRoots, categories, filterGroups]
  );
  const idiomaRoots = useMemo(
    () => validRoots.filter((root) => resolveCategoryTaxonomyType(root) === "idiomas"),
    [validRoots, categories, filterGroups]
  );
  const actividadRoots = useMemo(
    () => validRoots.filter((root) => resolveCategoryTaxonomyType(root) === "actividad"),
    [validRoots, categories, filterGroups]
  );
  const tipoRoots = useMemo(
    () => validRoots.filter((root) => ["tipo", "tipos"].includes(resolveCategoryTaxonomyType(root) || "")),
    [validRoots, categories, filterGroups]
  );
  const prestacionRoots = useMemo(
    () => validRoots.filter((root) => ["prestacion", "prestaciones"].includes(resolveCategoryTaxonomyType(root) || "")),
    [validRoots, categories, filterGroups]
  );

  const publicationCategoryRoots = useMemo(
    () =>
      validRoots.filter((root) => {
        const resolvedTaxonomyType = resolveCategoryTaxonomyType(root);
        return (
          resolvedTaxonomyType === "categoria" ||
          resolvedTaxonomyType === "filtro" ||
          !["actividad", "modalidad", "idiomas", "prestacion", "prestaciones", "tipo", "tipos"].includes(resolvedTaxonomyType || "")
        );
      }),
    [validRoots, categories, filterGroups]
  );

  const primaryCategoryRoots = publicationCategoryRoots.filter(root => {
    const group = filterGroupById.get(resolveCategoryBlockId(root) || "");
    return [group?.key, group?.label].some(value => /^(category|categories|categorias?)$/.test(normalizeComparable(value || "")));
  });

  const groupCategoriesForPublicationPicker = (items: Category[]) => {
    const groups = new Map<string, { label: string; items: Category[] }>();
    items.forEach((category) => {
      const blockId = resolveCategoryBlockId(category) ?? "__sin_bloque__";
      const block = blockId && blockId !== "__sin_bloque__" ? filterGroupById.get(blockId) : null;
      const label = block ? pickI18nText(block.labelI18n ?? null, pLang, block.label) : "Sin bloque";
      if (!groups.has(blockId)) groups.set(blockId, { label, items: [] });
      groups.get(blockId)!.items.push(category);
    });

    return Array.from(groups.entries())
      .map(([key, value]) => ({
        key,
        label: value.label,
        items: value.items.sort((a, b) =>
          pickI18nText(a.descriptionI18n ?? null, pLang, a.description).localeCompare(
            pickI18nText(b.descriptionI18n ?? null, pLang, b.description),
            "es"
          )
        ),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  };

  const publicationCategoryGroups = useMemo(
    () => groupCategoriesForPublicationPicker(publicationCategoryRoots),
    [publicationCategoryRoots, filterGroupById, pLang, categories, filterGroups]
  );

  const linkedPublicationCategoryRoots = useMemo(
    () =>
      validRoots.filter((root) => {
        const resolvedTaxonomyType = resolveCategoryTaxonomyType(root);
        return !["prestacion", "prestaciones"].includes(resolvedTaxonomyType || "");
      }),
    [validRoots, categories, filterGroups]
  );

  const linkedPublicationCategoryGroups = useMemo(
    () => groupCategoriesForPublicationPicker(linkedPublicationCategoryRoots),
    [linkedPublicationCategoryRoots, filterGroupById, pLang, categories, filterGroups]
  );

  const publicationSelectedRoots = useMemo(
    () => publicationCategoryRoots.filter((root) => pCategorySelections.includes(root.description)),
    [publicationCategoryRoots, pCategorySelections]
  );

  const publicationSubcategoryOptions = useMemo(() => {
    const byDescription = new Map<string, Category>();
    publicationSelectedRoots.forEach((root) => {
      (childrenBy.get(root.id) ?? []).forEach((child) => {
        if (!isCategoryRenderable(child) || resolveCategoryTaxonomyType(child) !== "categoria") return;
        byDescription.set(child.description, child);
      });
    });
    return Array.from(byDescription.values());
  }, [publicationSelectedRoots, childrenBy, categories, filterGroups]);

  const publicationSubcategoryPanelMeta = useMemo(() => {
    if (!publicationSelectedRoots.length) return null;
    return {
      selectedCount: publicationSelectedRoots.length,
      categoryLabels: publicationSelectedRoots.map((root) =>
        pickI18nText(root.descriptionI18n ?? null, pLang, root.description)
      ),
    };
  }, [publicationSelectedRoots, pLang]);

  useEffect(() => {
    const activeRoots = pEditorMode === "prestacion" ? linkedPublicationCategoryRoots : publicationCategoryRoots;
    if (!activeRoots.length) return;

    const validCategorySet = new Set(activeRoots.map((root) => root.description));
    const allRootsWithNorm = activeRoots.map((r) => ({
      original: r.description,
      norm: r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(),
      id: r.id,
    }));

    const mappedCategories: string[] = [];
    for (const val of pCategorySelections) {
      if (validCategorySet.has(val)) {
        if (!mappedCategories.includes(val)) mappedCategories.push(val);
        continue;
      }
      const valNorm = val.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (!valNorm) continue;
      const matched = allRootsWithNorm.find((r) => r.norm === valNorm || r.norm.includes(valNorm) || valNorm.includes(r.norm));
      if (matched && !mappedCategories.includes(matched.original)) {
        mappedCategories.push(matched.original);
      }
    }

    const categoriesChanged = mappedCategories.length !== pCategorySelections.length || mappedCategories.some((v, i) => v !== pCategorySelections[i]);
    if (categoriesChanged) {
      setPCategorySelections(mappedCategories);
      return;
    }

    const activeRootIds = new Set(activeRoots.filter((root) => mappedCategories.includes(root.description)).map((root) => root.id));
    const allowedSubcategories = categories.filter((category) => {
      if (!category.parentId || !activeRootIds.has(category.parentId)) return false;
      if (!isCategoryRenderable(category)) return false;
      const taxonomyType = resolveCategoryTaxonomyType(category);
      return pEditorMode === "prestacion"
        ? !["prestacion", "prestaciones"].includes(taxonomyType || "")
        : taxonomyType === "categoria";
    });

    const allowedSubcatSet = new Set(allowedSubcategories.map((c) => c.description));
    const allowedSubcatWithNorm = allowedSubcategories.map((c) => ({
      original: c.description,
      norm: c.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(),
    }));

    const mappedSubcategories: string[] = [];
    for (const val of pSubcategorySelections) {
      if (allowedSubcatSet.has(val)) {
        if (!mappedSubcategories.includes(val)) mappedSubcategories.push(val);
        continue;
      }
      const valNorm = val.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (!valNorm) continue;
      const matched = allowedSubcatWithNorm.find((c) => c.norm === valNorm || c.norm.includes(valNorm) || valNorm.includes(c.norm));
      if (matched && !mappedSubcategories.includes(matched.original)) {
        mappedSubcategories.push(matched.original);
      }
    }

    const subcategoriesChanged = mappedSubcategories.length !== pSubcategorySelections.length || mappedSubcategories.some((v, i) => v !== pSubcategorySelections[i]);
    if (subcategoriesChanged) {
      setPSubcategorySelections(mappedSubcategories);
      return;
    }

    if (pEditorMode === "prestacion") return;

    const firstCategory = mappedCategories[0] ?? "";
    if (pCategory !== firstCategory) {
      setPCategory(firstCategory);
      const root = publicationCategoryRoots.find((item) => item.description === firstCategory);
      setPCategoryI18n(root ? ((root.descriptionI18n as I18nRecord) ?? { es: root.description }) : null);
    }

    const firstSubcategory = mappedSubcategories[0] ?? "";
    if (pSubcategory !== firstSubcategory) {
      setPSubcategory(firstSubcategory);
      const child = publicationSubcategoryOptions.find((item) => item.description === firstSubcategory);
      setPSubcategoryI18n(child ? ((child.descriptionI18n as I18nRecord) ?? { es: child.description }) : null);
    }
  }, [
    pCategorySelections,
    pSubcategorySelections,
    publicationCategoryRoots,
    publicationSubcategoryOptions,
    linkedPublicationCategoryRoots,
    categories,
    filterGroups,
    pCategory,
    pSubcategory,
    pEditorMode,
    pTitle,
    pPublisherName,
    pProviderActivities,
    pProviderActivity,
    pDescription,
  ]);

  const splitLines = (v: string) =>
    v
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  const normalizeLocation = <T extends { country: string; city: string; mapUrl: string }>(loc: T) => ({
    country: loc.country.trim(),
    city: loc.city.trim(),
    mapUrl: loc.mapUrl.trim(),
  });
  const isLocationFilled = (loc: { country: string; city: string; mapUrl: string }) =>
    Boolean(loc.country || loc.city || loc.mapUrl);
  const normalizeAddressFingerprint = (rawAddr?: string | null): string => {
    if (!rawAddr || typeof rawAddr !== "string") return "";
    let clean = rawAddr.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    clean = clean.replace(/https?:\/\/[^\s]+/gi, "");
    clean = clean.replace(/\b(?:piso|of\.|oficina|dpto|depto|pb|planta\s+baja|timbre|bloque|edificio|torre|local|sector|puerta|c\.?p\.?|cp)\s*[^,.\n-]*/gi, " ");
    clean = clean.replace(/\b(?:tel|telefono|cel|celular|whatsapp|fax|interno|int\.)\s*:?[^,.\n-]*/gi, " ");
    clean = clean.replace(/[°º#"']/g, "");
    clean = clean.replace(/[,;–—\-_/]+/g, " ");
    clean = clean.replace(/\b(?:avenida|avda|av\.|av|calle|callejon|bv\.|bvd|boulevard|bulevar|pje\.|pje|pasaje|ruta\s+provincial|ruta\s+nacional|ruta|autopista|diagonal|lateral)\b/gi, " ");
    clean = clean.replace(/\s+/g, " ").trim();
    const numMatch = clean.match(/\b\d{1,5}\b/);
    if (numMatch) {
      const number = numMatch[0];
      const idx = clean.indexOf(number);
      let streetBefore = clean.slice(0, idx).trim();
      if (!streetBefore || streetBefore.length < 2) {
        streetBefore = clean.slice(idx + number.length).trim();
      }
      const words = streetBefore
        .split(" ")
        .filter((w) => w.length > 1 && !/^(?:de|del|la|las|los|el|y|e|en|al|n|no|num|numero)$/i.test(w))
        .sort()
        .join(" ");
      return (words + " " + number).trim();
    }
    const words = clean
      .split(" ")
      .filter((w) => w.length > 2 && !/^(?:de|del|la|las|los|el|y|e|en|al|provincia|departamento|ciudad|argentina|chile)$/i.test(w))
      .sort()
      .join(" ");
    return words;
  };

  const uniqueLocations = <T extends { country: string; city: string; mapUrl: string }>(locations: T[]) => {
    const seen = new Set<string>();
    const result: T[] = [];
    locations.forEach((loc) => {
      const normalized = normalizeLocation(loc) as T;
      if (!isLocationFilled(normalized)) return;
      const fp = normalizeAddressFingerprint(normalized.city);
      const key = `${normalized.country.toLowerCase()}|${fp || normalized.city.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      result.push(normalized);
    });
    return result;
  };
  const imageList = useMemo(() => {
    const urls = splitLines(pImageUrls);
    const uploads = pImageUploads.map((item) => String(item).trim()).filter(Boolean);
    const all = [...urls, ...uploads].filter(isUsableImageUrl);
    return Array.from(new Set(all));
  }, [pImageUrls, pImageUploads]);
  const removeImage = (img: string) => {
    setPImageUploads((prev) => prev.filter((item) => item !== img));
    setPImageUrls((prev) => splitLines(prev).filter((item) => item !== img).join("\n"));
    setPImageUploadAssets((prev) => prev.filter((asset) => imageAssetToUrl(asset) !== img));
  };
  const [draggedImageIdx, setDraggedImageIdx] = useState<number | null>(null);
  const reorderImages = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const currentList = [...imageList];
    if (fromIdx >= currentList.length || toIdx >= currentList.length) return;
    const [moved] = currentList.splice(fromIdx, 1);
    currentList.splice(toIdx, 0, moved);

    setPImageUrls(currentList.join("\n"));
    setPImageUploads((prev) => {
      return [...prev].sort((a, b) => currentList.indexOf(a) - currentList.indexOf(b));
    });
    setPImageUploadAssets((prev) => {
      return [...prev].sort((a, b) => {
        const urlA = imageAssetToUrl(a);
        const urlB = imageAssetToUrl(b);
        return currentList.indexOf(urlA) - currentList.indexOf(urlB);
      });
    });
  };
  const makeCoverImage = (img: string) => {
    const fromIdx = imageList.indexOf(img);
    if (fromIdx > 0) {
      reorderImages(fromIdx, 0);
    }
  };
  const [draggingFilterGroupId, setDraggingFilterGroupId] = useState<string | null>(null);
  const orderedFilterGroups = useMemo(
    () => [...adminFilterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [adminFilterGroups]
  );
  const persistFilterGroupOrder = async (nextGroups: FilterGroup[]) => {
    setFilterGroups(nextGroups);
    await Promise.all(
      nextGroups.map((group, index) =>
        api(`/api/admin/filter-groups/${group.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ order: index }),
        })
      )
    );
  };
  const moveFilterGroup = async (groupId: string, direction: -1 | 1) => {
    const movable = [...orderedFilterGroups];
    const currentIndex = movable.findIndex((group) => group.id === groupId);
    if (currentIndex === -1) return;
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= movable.length) return;
    const nextMovable = [...movable];
    [nextMovable[currentIndex], nextMovable[nextIndex]] = [nextMovable[nextIndex], nextMovable[currentIndex]];
    const normalized = nextMovable.map((group, index) => ({ ...group, order: index }));
    await persistFilterGroupOrder(normalized);
  };
  const persistCategoryOrder = async (nextCategories: Category[]) => {
    const byId = new Map(categories.map((category) => [category.id, category]));
    const updated = categories.map((category) => {
      const next = nextCategories.find((candidate) => candidate.id === category.id);
      return next ? { ...category, order: next.order } : category;
    });
    setCategories(updated);
    await Promise.all(
      nextCategories.map((category) => {
        const source = byId.get(category.id) ?? category;
        return api(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            description: source.description,
            descriptionI18n: source.descriptionI18n ?? { es: source.description },
            taxonomyType: source.taxonomyType,
            parentId: source.parentId ?? null,
            blockId: source.blockId ?? null,
            order: category.order ?? 0,
            isPublicVisible: source.isPublicVisible !== false,
            isPrimaryCategory: source.isPrimaryCategory === true,
            visibleInCard: source.isPrimaryCategory === true,
            iconImageUrl: source.isPrimaryCategory === true ? (source.iconImageUrl ?? null) : null,
            cardImageUrl: source.isPrimaryCategory === true ? (source.cardImageUrl ?? null) : null,
          }),
        });
      })
    );
  };
  const moveCategory = async (categoryId: string, direction: -1 | 1) => {
    const target = categories.find((category) => category.id === categoryId);
    if (!target) return;
    const siblings = categories
      .filter(
        (category) =>
          (category.parentId ?? null) === (target.parentId ?? null)
          && (category.blockId ?? null) === (target.blockId ?? null)
      )
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
    const currentIndex = siblings.findIndex((category) => category.id === categoryId);
    if (currentIndex === -1) return;
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[currentIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[currentIndex]];
    const normalized = reordered.map((category, index) => ({ ...category, order: index }));
    await persistCategoryOrder(normalized);
  };
  const handleFilterGroupDrop = async (targetId: string) => {
    if (!draggingFilterGroupId || draggingFilterGroupId === targetId) return;
    const movable = [...orderedFilterGroups];
    const fromIndex = movable.findIndex((group) => group.id === draggingFilterGroupId);
    const toIndex = movable.findIndex((group) => group.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;
    const nextMovable = [...movable];
    const [moved] = nextMovable.splice(fromIndex, 1);
    nextMovable.splice(toIndex, 0, moved);
    const normalized = nextMovable.map((group, index) => ({ ...group, order: index }));
    setDraggingFilterGroupId(null);
    await persistFilterGroupOrder(normalized);
  };
  const locationKey = (loc: { country: string; city: string; mapUrl: string }) =>
    `${loc.country.toLowerCase()}|${loc.city.toLowerCase()}|${loc.mapUrl.toLowerCase()}`;

  const renderLangTabs = (
    active: Lang,
    onChange: (lang: Lang) => void,
    labelBuilder?: (lang: Lang) => string
  ) => (
    <div className="flex flex-wrap gap-2">
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => onChange(lang)}
          className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
            active === lang ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]" : "border-slate-200 text-slate-500"
          }`}
        >
          {labelBuilder ? labelBuilder(lang) : lang}
        </button>
      ))}
    </div>
  );

  const renderSelectedBadges = (items: string[], onRemove?: (item: string) => void) => {
    if (!items.length) return null;
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-lg border border-[#00A9C6]/40 bg-[#00A9C6]/10 px-2.5 py-1 text-xs font-medium text-[#007D92]"
          >
            {item}
            {onRemove ? (
              <button type="button" onClick={() => onRemove(item)} className="text-[#007D92]/80 hover:text-[#007D92]">
                <X className="h-3 w-3" />
              </button>
            ) : null}
          </span>
        ))}
      </div>
    );
  };

  const renderTaxonomyTypeDropdown = (
    typeKey: string,
    rootsList: Category[],
    selectedValues: string[],
    onToggle: (value: string, checked: boolean) => void,
    emptyText: string,
    placeholderText = "Seleccionar opciones"
  ) => {
    if (!rootsList.length) return <div className="mt-2 text-xs text-slate-500">{emptyText}</div>;

    const options = rootsList.flatMap((item) => {
      const rootLabel = pickI18nText(item.descriptionI18n ?? null, pLang, item.description);
      const blockLabel = item.blockId
        ? pickI18nText(filterGroupById.get(item.blockId)?.labelI18n ?? null, pLang, filterGroupById.get(item.blockId)?.label ?? "")
        : "";
      const children = (childrenBy.get(item.id) ?? []).map((sub) => ({
        label: `${rootLabel} > ${pickI18nText(sub.descriptionI18n ?? null, pLang, sub.description)}`,
        value: pickI18nText(sub.descriptionI18n ?? null, pLang, sub.description),
        blockLabel,
      }));
      return [{ label: rootLabel, value: rootLabel, blockLabel }, ...children];
    });

    const isOpen = !!openTaxonomyTypePanels[typeKey];

    return (
      <>
        <button
          type="button"
          onClick={() => setOpenTaxonomyTypePanels((prev) => ({ ...prev, [typeKey]: !prev[typeKey] }))}
          className="mt-3 flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 px-3 text-left text-sm text-slate-700 hover:bg-slate-50"
        >
          <span>{selectedValues.length ? `${selectedValues.length} seleccionadas` : placeholderText}</span>
          {isOpen ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
        </button>

        {isOpen ? (
          <div className="mt-2 max-h-56 space-y-2 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
            {options.map((opt, index) => {
              const checked = selectedValues.includes(opt.value);
              return (
                <label key={`${typeKey}-${opt.value}-${index}`} className="flex items-start gap-2 rounded-lg px-2 py-1 text-sm text-slate-700 hover:bg-white">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onToggle(opt.value, e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                  />
                  <span className="min-w-0 break-words">
                    {opt.blockLabel ? (
                      <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-wide text-[#00A9C6]">
                        {opt.blockLabel}:
                      </span>
                    ) : null}
                    <span>{opt.label}</span>
                  </span>
                </label>
              );
            })}
          </div>
        ) : null}

        {renderSelectedBadges(selectedValues, (item) => onToggle(item, false))}
      </>
    );
  };

  const renderCategorySelection = (panel: "category" | "subcategory") => {
    const isPrestacionEditor = pEditorMode === "prestacion";
    const pickerRoots = isPrestacionEditor ? linkedPublicationCategoryRoots : publicationCategoryRoots;
    const pickerGroups = isPrestacionEditor ? linkedPublicationCategoryGroups : publicationCategoryGroups;
    const childIsSelectable = (child: Category) => {
      const taxonomyType = resolveCategoryTaxonomyType(child);
      return isPrestacionEditor
        ? !["prestacion", "prestaciones"].includes(taxonomyType || "")
        : taxonomyType === "categoria" ||
            taxonomyType === "filtro" ||
            !["actividad", "modalidad", "idiomas", "prestacion", "prestaciones", "tipo", "tipos"].includes(taxonomyType || "");
    };

    if (panel === "category") {
      if (!pickerRoots.length) {
      return <div className="mt-3 text-sm text-slate-500">No hay categorías disponibles.</div>;
      }
      return (
        <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          {pickerGroups.map((group) => (
            <div key={group.key} className="rounded-xl border border-slate-200 bg-white p-2">
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#00A9C6]">{group.label}</div>
              <div className="space-y-1">
                {group.items.map((category) => {
                  const checked = pCategorySelections.includes(category.description);
                  const label = pickI18nText(category.descriptionI18n ?? null, pLang, category.description);
                  const children = (childrenBy.get(category.id) ?? []).filter((child) => isCategoryRenderable(child) && childIsSelectable(child));
                  return (
                    <div key={category.id} className="rounded-lg border border-slate-100 p-2">
                      <label className="flex items-center gap-2 text-sm text-slate-700 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setPCategorySelections((prev) => prev.filter((value) => value !== category.description));
                              const childDescriptions = children.map((child) => child.description);
                              setPSubcategorySelections((prev) => prev.filter((value) => !childDescriptions.includes(value)));
                              return;
                            }
                            setPCategorySelections((prev) =>
                              prev.includes(category.description) ? prev : [...prev, category.description]
                            );
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                        />
                        <span className="font-medium">{label}</span>
                      </label>
                      {children.length ? (
                        <div className="mt-1 space-y-1 pl-6">
                          {children.map((subcategory) => {
                            const subChecked = pSubcategorySelections.includes(subcategory.description);
                            const subLabel = pickI18nText(subcategory.descriptionI18n ?? null, pLang, subcategory.description);
                            return (
                              <label key={subcategory.id} className="flex items-center gap-2 text-xs text-slate-600 hover:bg-slate-50">
                                <input
                                  type="checkbox"
                                  checked={subChecked}
                                  onChange={() => {
                                    if (subChecked) {
                                      setPSubcategorySelections((prev) => prev.filter((value) => value !== subcategory.description));
                                      return;
                                    }
                                    setPSubcategorySelections((prev) =>
                                      prev.includes(subcategory.description) ? prev : [...prev, subcategory.description]
                                    );
                                    setPCategorySelections((prev) =>
                                      prev.includes(category.description) ? prev : [...prev, category.description]
                                    );
                                  }}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#00A9C6]"
                                />
                                <span>{subLabel}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (!pCategorySelections.length) {
      return <div className="mt-3 text-sm text-slate-500">Primero seleccioná una categoría.</div>;
    }

    if (!publicationSubcategoryOptions.length) {
      return <div className="mt-3 text-sm text-slate-500">No hay subcategorías para la categoría seleccionada.</div>;
    }

    return (
      <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#00A9C6]">
            Subcategorías
          </div>
          <div className="px-2 pb-2 text-xs font-medium text-slate-500">
            {publicationSubcategoryPanelMeta
              ? `${publicationSubcategoryPanelMeta.selectedCount} categoría(s) seleccionada(s)`
              : null}
          </div>
          <div className="space-y-1">
            {publicationSubcategoryOptions.map((subcategory) => {
              const checked = pSubcategorySelections.includes(subcategory.description);
              const label = pickI18nText(subcategory.descriptionI18n ?? null, pLang, subcategory.description);
              return (
                <label key={subcategory.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-700 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      if (checked) {
                        setPSubcategorySelections((prev) => prev.filter((value) => value !== subcategory.description));
                        return;
                      }
                      setPSubcategorySelections((prev) =>
                        prev.includes(subcategory.description) ? prev : [...prev, subcategory.description]
                      );
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                  />
                  <span>{label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const today = new Date();
  const isCurrentMonthDate = (value?: string | null) => {
    if (!value) return false;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return false;
    return date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
  };

  const isItemExpiredNow = (item?: Publication | null) => {
    if (!item?.expiration) return false;
    const expTime = new Date(item.expiration).getTime();
    return !Number.isNaN(expTime) && expTime < Date.now();
  };
  const isHomeHowItem = (item?: Publication | null) =>
    String(item?.category ?? "").trim().toLowerCase() === "home-how-it-works" ||
    String(item?.primaryGroupKey ?? "").trim().toLowerCase() === "home-how-it-works";
  const isPrestacionItem = (item?: Publication | null) =>
    String(item?.primaryGroupKey ?? "").trim().toLowerCase() === "prestacion";
  const offerPublications = publications.filter((item) => !isHomeHowItem(item) && !isPrestacionItem(item));
  const prestacionPublications = publications.filter((item) => !isHomeHowItem(item) && isPrestacionItem(item));
  const activePublications = offerPublications.filter(
    (item) => String(item.status ?? "").toLowerCase().trim() === "active" && !isItemExpiredNow(item)
  );
  const monthlyActivePublications = activePublications.filter((item) => isCurrentMonthDate(item.createdAt)).length;

  const isPanelSection = section === "panel";
  const isUsersSection = section === "usuarios";
  const isCategoriesSection = section === "categorias";
  const isPublicationsSection = section === "publicaciones";
  const isFeedbackSection = section === "feedback";
  const isHowWorksSection = section === "como-funciona";
  const isConfigSection = section === "configuracion";
  const isContactSection = section === "contacto";


  const HOME_HOW_TAG = "home-how-it-works";
  const isHomeHowPublication = (item?: Publication | null) =>
    String(item?.category ?? "").trim().toLowerCase() === HOME_HOW_TAG ||
    String(item?.primaryGroupKey ?? "").trim().toLowerCase() === HOME_HOW_TAG;
  const isPrestacionRecord = (item?: Publication | null) =>
    String(item?.primaryGroupKey ?? "").trim().toLowerCase() === "prestacion";
  const isOfferPublication = (item?: Publication | null) =>
    !isHomeHowPublication(item) && !isPrestacionRecord(item);
  const homeHowPublication = publications.find((item) => isHomeHowPublication(item));
  const [homeHowTitle, setHomeHowTitle] = useState("Cómo funciona");
  const [homeHowTitleI18n, setHomeHowTitleI18n] = useState<I18nRecord>({ es: "Cómo funciona" });
  const [homeHowSteps, setHomeHowSteps] = useState<any[]>([{ title: "", titleI18n: { es: "" }, subtitle: "", subtitleI18n: { es: "" }, image: "", imageI18n: { es: "" } }]);
  const [homeHowSaving, setHomeHowSaving] = useState(false);
  const [homeHowSaveMessage, setHomeHowSaveMessage] = useState("");

  useEffect(() => {
    const steps = Array.isArray((homeHowPublication as any)?.fields?.prestationSteps) ? (homeHowPublication as any).fields.prestationSteps : [];
    const title = String((homeHowPublication as any)?.title ?? "Cómo funciona") || "Cómo funciona";
    setHomeHowTitle(title);
    setHomeHowTitleI18n((homeHowPublication as any)?.titleI18n ?? { es: title });
    setHomeHowSteps(steps.length ? steps : [{ title: "", titleI18n: { es: "" }, subtitle: "", subtitleI18n: { es: "" }, image: "", imageI18n: { es: "" } }]);
  }, [homeHowPublication?.id]);

  const homeHowHasContent = (step: any) => Boolean(
    step?.title || step?.subtitle || step?.image ||
    Object.values((step?.titleI18n ?? {}) as Record<string, string>).some(Boolean) ||
    Object.values((step?.subtitleI18n ?? {}) as Record<string, string>).some(Boolean) ||
    Object.values((step?.imageI18n ?? {}) as Record<string, string>).some(Boolean)
  );

  const deleteHomeHowPublication = async () => {
    if (!homeHowPublication?.id) return;
    const response = await fetch(`/api/admin/publications?id=${homeHowPublication.id}`, { method: "DELETE" });
    if (!response.ok) throw new Error("No se pudo quitar la seccion.");
    await refresh();
  };

  const removeHomeHowStep = (idx: number) => {
    const nextSteps = homeHowSteps.filter((_, i) => i !== idx);
    setHomeHowSteps(nextSteps);
    setHomeHowSaveMessage("");
    if (!nextSteps.some(homeHowHasContent) && homeHowPublication?.id) {
      setHomeHowSaving(true);
      void deleteHomeHowPublication()
        .then(() => setHomeHowSaveMessage("Se quito la publicacion de Como funciona."))
        .catch(() => setHomeHowSaveMessage("No se pudo quitar. Intenta nuevamente."))
        .finally(() => setHomeHowSaving(false));
    }
  };

  const saveHomeHowWorks = async () => {
    setHomeHowSaving(true);
    setHomeHowSaveMessage("");
    try {
      const stepsToPublish = homeHowSteps.filter(homeHowHasContent);
      if (!stepsToPublish.length) {
        await deleteHomeHowPublication();
        setHomeHowSaveMessage("No hay pasos para publicar.");
        setHomeHowSaving(false);
        return;
      }
      const resolvedTitle = firstNonEmptyI18n(homeHowTitleI18n, homeHowTitle) || "Cómo funciona";
      const payload = {
        title: resolvedTitle,
        titleI18n: { ...homeHowTitleI18n, es: homeHowTitleI18n.es || resolvedTitle },
        description: "Sección Home: Cómo funciona",
        status: "active",
        featured: false,
        category: HOME_HOW_TAG,
        primaryGroupKey: "home-how-it-works",
        fields: { prestationSteps: stepsToPublish },
        filterOptionIds: [],
      };
      const url = homeHowPublication?.id ? `/api/admin/publications?id=${homeHowPublication.id}` : "/api/admin/publications";
      const method = homeHowPublication?.id ? "PUT" : "POST";
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error("No se pudo guardar la seccion.");
      await refresh();
      setHomeHowSaveMessage("Se guardo exitosamente.");
    } catch {
      setHomeHowSaveMessage("No se pudo guardar. Intenta nuevamente.");
    } finally { setHomeHowSaving(false); }
  };
  const paidPublications = publications.filter((item) => isOfferPublication(item) && isPaidPublication(item));
  const freePublicationsList = publications.filter((item) => isOfferPublication(item) && !isPaidPublication(item));
  const freePublications = freePublicationsList.length;

  const userOferentes = travelServices.filter((item) => String(item.taxonomyType ?? "").toLowerCase() === "oferente");
  const userDemandantes = travelServices.filter((item) => String(item.taxonomyType ?? "").toLowerCase() !== "oferente");
  const uniqueUserOferentes = useMemo(() => {
    const grouped = new Map<string, TravelService>();
    userOferentes.forEach((item) => {
      const key = providerRootEmail(item) || `service:${item.id}`;
      const current = grouped.get(key);
      const currentTime = current ? travelServiceActivityTime(current) : 0;
      const nextTime = travelServiceActivityTime(item);
      if (!current || nextTime >= currentTime) grouped.set(key, item);
    });
    return Array.from(grouped.values()).sort((a, b) => travelServiceActivityTime(b) - travelServiceActivityTime(a));
  }, [userOferentes]);
  const firstOferenteDisplayNameByEmail = useMemo(() => {
    const grouped = new Map<string, TravelService>();
    userOferentes.forEach((item) => {
      const key = providerRootEmail(item) || `service:${item.id}`;
      const current = grouped.get(key);
      const currentTime = current?.createdAt ? new Date(current.createdAt).getTime() : Number.POSITIVE_INFINITY;
      const nextTime = item.createdAt ? new Date(item.createdAt).getTime() : Number.POSITIVE_INFINITY;
      if (!current || nextTime < currentTime) grouped.set(key, item);
    });
    return new Map(Array.from(grouped.entries()).map(([key, item]) => [key, providerDisplayName(item)]));
  }, [userOferentes]);
  const activeUserOferentes = uniqueUserOferentes.filter((item) => isActiveServiceLifecycle(serviceEffectiveStatus(item))).length;
  const inactiveUserOferentes = Math.max(uniqueUserOferentes.length - activeUserOferentes, 0);
  const activeUserDemandantes = userDemandantes.filter((item) => isActiveServiceLifecycle(serviceEffectiveStatus(item))).length;
  const inactiveUserDemandantes = Math.max(userDemandantes.length - activeUserDemandantes, 0);
  const oferentesPendientes = uniqueUserOferentes.filter((item) => serviceEffectiveStatus(item) === "pendiente").length;
  const oferentesAprobados = uniqueUserOferentes.filter((item) => serviceEffectiveStatus(item) === "aprobado").length;
  const oferentesRechazados = uniqueUserOferentes.filter((item) => serviceEffectiveStatus(item) === "rechazado").length;

  const categoryDashboardRows = useMemo(() => {
    const normalize = (value: string) =>
      String(value ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .trim();

    const publicationMeta = publications.map((publication) => ({
      item: publication,
      category: normalize(String(publication.category ?? "")),
      subcategory: normalize(String(publication.subcategory ?? "")),
      paid: isPaidPublication(publication),
      destination: firstNonEmpty(publication.country),
    }));

    const metricsForLabels = (labels: string[]) => {
      const target = new Set(labels.map(normalize).filter(Boolean));
      const matches = publicationMeta.filter((entry) => target.has(entry.category) || target.has(entry.subcategory));
      const paid = matches.filter((entry) => entry.paid).length;
      const free = matches.length - paid;
      const destination = new Set(matches.map((entry) => entry.destination).filter(Boolean)).size;
      return { total: matches.length, paid, free, destination };
    };

    const labelsForCategory = (category: Category) =>
      [category.description, ...Object.values((category.descriptionI18n ?? {}) as Record<string, string>)].filter(Boolean);

    const blockRows = categoryBlocks.map((block) => {
      const scoped = categories.filter((category) => category.blockId === block.id && category.isPublicVisible !== false);
      const rootsInBlock = scoped.filter((category) => !category.parentId);
      const childrenInBlock = scoped.filter((category) => Boolean(category.parentId));
      const allBlockLabels = scoped.flatMap((category) => labelsForCategory(category));
      const totals = metricsForLabels(allBlockLabels);

      return {
        id: block.id,
        name: pickI18nText(block.labelI18n ?? null, locale, block.label),
        ...totals,
        roots: rootsInBlock.map((root) => {
          const rootChildren = childrenInBlock.filter((child) => child.parentId === root.id);
          const rootMetrics = metricsForLabels(labelsForCategory(root));
          return {
            id: root.id,
            name: pickI18nText(root.descriptionI18n ?? null, locale, root.description),
            ...rootMetrics,
            children: rootChildren.map((child) => {
              const childMetrics = metricsForLabels(labelsForCategory(child));
              return {
                id: child.id,
                name: pickI18nText(child.descriptionI18n ?? null, locale, child.description),
                ...childMetrics,
              };
            }),
          };
        }),
      };
    });

    return { blockRows };
  }, [categories, categoryBlocks, locale, publications]);

  const resolveCountryName = useMemo(() => {
    const normalizedCatalog = countryCatalog.map((country) => ({
      raw: country,
      norm: normalizeCountryText(country),
    }));
    return (input: string | null | undefined) => {
      const normalizedInput = normalizeCountryText(String(input ?? ""));
      if (!normalizedInput) return null;
      const exact = normalizedCatalog.find((entry) => entry.norm === normalizedInput);
      if (exact) return exact.raw;
      const partial = normalizedCatalog.find((entry) => entry.norm.includes(normalizedInput) || normalizedInput.includes(entry.norm));
      if (partial) return partial.raw;
      const best = normalizedCatalog.reduce<{ raw: string; distance: number } | null>((current, entry) => {
        const distance = levenshteinDistance(normalizedInput, entry.norm);
        return !current || distance < current.distance ? { raw: entry.raw, distance } : current;
      }, null);
      if (!best) return null;
      const tolerance = Math.max(2, Math.floor(normalizedInput.length * 0.3));
      return best.distance <= tolerance ? best.raw : null;
    };
  }, [countryCatalog]);

  const destinationRows = useMemo(() => {
    const map = new Map<string, { total: number; paid: number; free: number; visits: number }>();
    const countriesBase = countryCatalog.length ? countryCatalog : [];
    countriesBase.forEach((country) => map.set(country, { total: 0, paid: 0, free: 0, visits: 0 }));

    publications.forEach((publication) => {
      const fields = (publication.fields as Record<string, any> | undefined) ?? {};
      const rawCountries = [
        publication.country,
        ...(Array.isArray(fields.destinationCountries) ? fields.destinationCountries : []),
        ...(Array.isArray(fields.travelDestinations) ? fields.travelDestinations.map((entry: any) => entry?.country) : []),
      ];
      const keys = Array.from(new Set(rawCountries.map((country) => resolveCountryName(String(country ?? ""))).filter(Boolean))) as string[];
      keys.forEach((key) => {
        const current = map.get(key) ?? { total: 0, paid: 0, free: 0, visits: 0 };
        current.total += 1;
        if (isPaidPublication(publication)) current.paid += 1;
        else current.free += 1;
        map.set(key, current);
      });
    });

    dashboardDestinationSearches.forEach((search) => {
      const key = resolveCountryName(search.destinationCountry);
      if (!key) return;
      const current = map.get(key) ?? { total: 0, paid: 0, free: 0, visits: 0 };
      current.total += 1;
      current.visits += 1;
      map.set(key, current);
    });

    return Array.from(map.entries())
      .map(([country, values]) => ({ country, ...values }))
      .sort((a, b) => b.visits - a.visits || b.total - a.total || a.country.localeCompare(b.country));
  }, [countryCatalog, dashboardDestinationSearches, publications, resolveCountryName]);

  const originRows = useMemo(() => {
    const map = new Map<string, { publications: number; paid: number; free: number; categories: number; destinations: number; categorySet: Set<string>; destinationSet: Set<string> }>();
    const countriesBase = countryCatalog.length ? countryCatalog : [];
    countriesBase.forEach((country) =>
      map.set(country, { publications: 0, paid: 0, free: 0, categories: 0, destinations: 0, categorySet: new Set(), destinationSet: new Set() })
    );

    dashboardServiceHistory
      .filter((entry) => normalizeLifecycleStatus(entry.taxonomyType) === "oferente")
      .forEach((entry) => {
        const key = resolveCountryName(firstNonEmpty(entry.country, entry.headquarterCountry));
        if (!key) return;
        const current = map.get(key) ?? { publications: 0, paid: 0, free: 0, categories: 0, destinations: 0, categorySet: new Set(), destinationSet: new Set() };
        current.publications += 1;
        if (["featured", "monthly", "featured_120d", "featured_monthly"].includes(normalizeLifecycleStatus(entry.publicationPlan))) current.paid += 1;
        else current.free += 1;
        (entry.categories ?? []).forEach((category) => {
          if (category) current.categorySet.add(category);
        });
        const destination = resolveCountryName(entry.destinationCountry);
        if (destination) current.destinationSet.add(destination);
        current.categories = current.categorySet.size;
        current.destinations = current.destinationSet.size;
        map.set(key, current);
      });

    return Array.from(map.entries())
      .map(([country, values]) => ({
        country,
        publications: values.publications,
        paid: values.paid,
        free: values.free,
        categories: values.categories,
        destinations: values.destinations,
      }))
      .sort((a, b) => b.publications - a.publications || a.country.localeCompare(b.country));
  }, [countryCatalog, dashboardServiceHistory, resolveCountryName]);

  const passportVisitsRows = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const grouped = new Map<string, { total: number; monthly: number; destinationSet: Set<string> }>();
    const countriesBase = countryCatalog.length ? countryCatalog : [];
    countriesBase.forEach((country) => grouped.set(country, { total: 0, monthly: 0, destinationSet: new Set() }));

    dashboardPassportSelections.forEach((selection) => {
      const passport = resolveCountryName(selection.country);
      if (!passport) return;
      const current = grouped.get(passport) ?? { total: 0, monthly: 0, destinationSet: new Set() };
      current.total += 1;
      if (selection.createdAt && new Date(selection.createdAt) >= monthStart) current.monthly += 1;
      grouped.set(passport, current);
    });

    dashboardDestinationSearches.forEach((search) => {
      const passport = resolveCountryName(search.passportCountry);
      const destination = resolveCountryName(search.destinationCountry);
      if (!passport || !destination) return;
      const current = grouped.get(passport) ?? { total: 0, monthly: 0, destinationSet: new Set() };
      current.total += 1;
      if (search.createdAt && new Date(search.createdAt) >= monthStart) current.monthly += 1;
      current.destinationSet.add(destination);
      grouped.set(passport, current);
    });

    return Array.from(grouped.entries())
      .map(([country, values]) => ({
        country,
        total: values.total,
        perDay: Math.round(values.monthly / Math.max(now.getDate(), 1)),
        perMonth: values.monthly,
        avgDestinations: values.destinationSet.size,
      }))
      .sort((a, b) => b.total - a.total || a.country.localeCompare(b.country));
  }, [countryCatalog, dashboardDestinationSearches, dashboardPassportSelections, resolveCountryName]);

  const visibleDestinationRows = useMemo(() => {
    const term = normalizeCountryText(destinationCountrySearch);
    if (!term) return destinationRows.slice(0, 10);
    return destinationRows.filter((row) => normalizeCountryText(row.country).includes(term));
  }, [destinationCountrySearch, destinationRows]);

  const visibleOriginRows = useMemo(() => {
    const term = normalizeCountryText(originCountrySearch);
    if (!term) return originRows.slice(0, 10);
    return originRows.filter((row) => normalizeCountryText(row.country).includes(term));
  }, [originCountrySearch, originRows]);

  const visiblePassportRows = useMemo(() => {
    const term = normalizeCountryText(passportCountrySearch);
    if (!term) return passportVisitsRows.slice(0, 10);
    return passportVisitsRows.filter((row) => normalizeCountryText(row.country).includes(term));
  }, [passportCountrySearch, passportVisitsRows]);


  const normalizeStringArray = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.map((item) => String(item ?? "").trim()).filter(Boolean);
    const clean = String(value ?? "").trim();
    return clean ? [clean] : [];
  };
  const parseDate = (value: string | undefined) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const toDates = (values: Array<string | undefined>) => values.map((value) => parseDate(value)).filter(Boolean) as Date[];

  const seriesFromDates = (aDates: Date[], bDates: Date[] = []) => (period: ChartPeriod, year: number): ChartPoint[] => {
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

  const oferenteHistoryRows = useMemo(
    () => dashboardServiceHistory.filter((item) => normalizeLifecycleStatus(item.taxonomyType) === "oferente"),
    [dashboardServiceHistory]
  );
  const demandanteHistoryRows = useMemo(
    () => dashboardServiceHistory.filter((item) => normalizeLifecycleStatus(item.taxonomyType) !== "oferente"),
    [dashboardServiceHistory]
  );
  const monthlyUserOferentes = uniqueUserOferentes.filter((item) => isCurrentMonthDate(item.createdAt)).length;
  const monthlyActiveUserOferentes = uniqueUserOferentes.filter(
    (item) => isActiveServiceLifecycle(serviceEffectiveStatus(item)) && isCurrentMonthDate(item.createdAt)
  ).length;
  const monthlyUserDemandantes = demandanteHistoryRows.filter((item) => isCurrentMonthDate(item.createdAt)).length;
  const monthlyActiveUserDemandantes = demandanteHistoryRows.filter(
    (item) => !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus) && isCurrentMonthDate(item.createdAt)
  ).length;
  const oferentesData = useMemo(
    () =>
      seriesFromDates(
        toDates(oferenteHistoryRows.filter((item) => !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus)).map((item) => item.createdAt)),
        toDates(oferenteHistoryRows.filter((item) => item.isDeleted || !isActiveServiceLifecycle(item.lifecycleStatus)).map((item) => item.createdAt))
      ),
    [oferenteHistoryRows]
  );
  const demandantesData = useMemo(
    () =>
      seriesFromDates(
        toDates(demandanteHistoryRows.filter((item) => !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus)).map((item) => item.createdAt)),
        toDates(demandanteHistoryRows.filter((item) => item.isDeleted || !isActiveServiceLifecycle(item.lifecycleStatus)).map((item) => item.createdAt))
      ),
    [demandanteHistoryRows]
  );
  const publicationsData = useMemo(
    () =>
      seriesFromDates(
        toDates(
          publications
            .filter((item) => isOfferPublication(item) && isPaidPublication(item))
            .map((item) => item.createdAt)
        ),
        toDates(
          publications
            .filter((item) => isOfferPublication(item) && !isPaidPublication(item))
            .map((item) => item.createdAt)
        )
    ),
    [publications]
  );
  const feedbackReports = useMemo(
    () => reports.filter(isFeedbackReport),
    [reports]
  );
  const complaintReports = useMemo(
    () => reports.filter((item) => !isFeedbackReport(item)),
    [reports]
  );
  const reportsData = useMemo(
    () => seriesFromDates(toDates(complaintReports.map((item) => item.createdAt))),
    [complaintReports]
  );

  const selectedUsers = (userTab === "oferentes" ? userOferentes : userDemandantes).filter((item) => {
    const query = userSearch.toLowerCase().trim();
    if (!query) return true;
    const extra = parseTravelServiceExtra(item);
    return [
      item.email,
      item.name,
      ...normalizeStringArray((extra.category as string[] | string | undefined) ?? item.category),
      item.country,
      item.destinationCountry,
      String(extra.whatSearching ?? ""),
      String(extra.whatStop ?? ""),
      ...normalizeStringArray((extra.typeProfile as string[] | string | undefined) ?? item.typeProfile),
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
  const selectedOferenteCards = useMemo(() => {
    const grouped = new Map<string, TravelService>();
    selectedUsers.forEach((item) => {
      if (String(item.taxonomyType ?? "").toLowerCase() !== "oferente") return;
      const key = providerRootEmail(item);
      if (!key) return;
      const current = grouped.get(key);
      const currentTime = current ? travelServiceActivityTime(current) : 0;
      const nextTime = travelServiceActivityTime(item);
      if (!current || nextTime >= currentTime) grouped.set(key, item);
    });
    return Array.from(grouped.values()).sort((a, b) => {
      const aTime = travelServiceActivityTime(a);
      const bTime = travelServiceActivityTime(b);
      return bTime - aTime;
    });
  }, [selectedUsers]);

  const approvedOferentes = useMemo(
    () => userOferentes.filter((item) => serviceEffectiveStatus(item) === "aprobado"),
    [userOferentes]
  );
  const serviceSubmissionCountsByEmail = useMemo(() => {
    const map = new Map<string, number>();
    travelServices.forEach((service) => {
      const email = providerRootEmail(service);
      if (!email) return;
      map.set(email, (map.get(email) ?? 0) + 1);
    });
    return map;
  }, [travelServices]);
  const filteredApprovedOferentes = useMemo(() => {
    const query = pApprovedProviderSearch.trim().toLowerCase();
    if (!query) return approvedOferentes;
    return approvedOferentes.filter((service) => {
      const label = providerDisplayName(service);
      return [label, service.email].some((value) => String(value ?? "").toLowerCase().includes(query));
    });
  }, [approvedOferentes, pApprovedProviderSearch]);
  const approvedOferentesGrouped = useMemo(() => {
    const groups = new Map<string, { email: string; label: string; services: TravelService[] }>();
    filteredApprovedOferentes.forEach((service) => {
      const email = providerRootEmail(service);
      if (!email) return;
      const label = providerDisplayName(service);
      const current = groups.get(email) ?? { email, label, services: [] };
      current.services.push(service);
      if (!current.label && label) current.label = label;
      groups.set(email, current);
    });
    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        services: [...group.services].sort((a, b) => {
          const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bTime - aTime;
        }),
      }))
      .sort((a, b) => {
        const aTime = a.services[0]?.createdAt ? new Date(a.services[0].createdAt).getTime() : 0;
        const bTime = b.services[0]?.createdAt ? new Date(b.services[0].createdAt).getTime() : 0;
        return bTime - aTime;
      });
  }, [filteredApprovedOferentes]);
  const visibleFeaturedPlanPrices = useMemo(
    () => featuredPlanPrices.filter((item) => item.planType !== "featured_monthly"),
    [featuredPlanPrices]
  );
  const visibleTravelServicePayments = useMemo(
    () => travelServicePayments.filter((item) => item.planType !== "featured_monthly"),
    [travelServicePayments]
  );
  const paymentCounts = useMemo(() => ({
    featured120: visibleTravelServicePayments.length,
    paid: visibleTravelServicePayments.filter((item) => item.status === "paid").length,
    pending: visibleTravelServicePayments.filter((item) => item.status === "pending" || item.status === "processing").length,
    rejected: visibleTravelServicePayments.filter((item) => item.status === "failed" || item.status === "cancelled").length,
    refunded: visibleTravelServicePayments.filter((item) => readRefundSnapshot(item.raw) !== "-").length,
  }), [visibleTravelServicePayments]);
  const paymentSections = useMemo(() => {
    const buildGroups = (items: TravelServicePaymentItem[]) => {
      const grouped = new Map<string, { email: string; label: string; latestAt: number; items: TravelServicePaymentItem[] }>();
      items.forEach((item) => {
        const email = String(item.payerEmail ?? "").trim().toLowerCase();
        if (!email) return;
        const relatedService = userOferentes.find((service) => String(service.email ?? "").trim().toLowerCase() === email);
        const current = grouped.get(email) ?? {
          email,
          label: relatedService ? providerDisplayName(relatedService) : (email.split("@")[0] || email),
          latestAt: 0,
          items: [],
        };
        current.items.push(item);
        const nextTime = item.createdAt ? new Date(item.createdAt).getTime() : 0;
        if (nextTime >= current.latestAt) {
          current.latestAt = nextTime;
          current.label = relatedService ? providerDisplayName(relatedService) : current.label;
        }
        grouped.set(email, current);
      });
      return Array.from(grouped.values())
        .map((group) => ({
          ...group,
          items: [...group.items].sort((a, b) => {
            const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return bTime - aTime;
          }),
        }))
        .sort((a, b) => b.latestAt - a.latestAt);
    };

    return [
      {
        key: "featured120",
        title: "Movimientos de pago",
        items: buildGroups(visibleTravelServicePayments),
      },
      {
        key: "paid",
        title: "Pagos aceptados",
        items: buildGroups(visibleTravelServicePayments.filter((item) => item.status === "paid")),
      },
      {
        key: "pending",
        title: "Pagos pendientes / en proceso",
        items: buildGroups(visibleTravelServicePayments.filter((item) => item.status === "pending" || item.status === "processing")),
      },
      {
        key: "rejected",
        title: "Pagos rechazados / cancelados",
        items: buildGroups(visibleTravelServicePayments.filter((item) => item.status === "failed" || item.status === "cancelled")),
      },
      {
        key: "refunded",
        title: "Reembolsos",
        items: buildGroups(visibleTravelServicePayments.filter((item) => readRefundSnapshot(item.raw) !== "-")),
      },
    ];
  }, [userOferentes, visibleTravelServicePayments]);
  const visiblePaymentSections = useMemo(() => {
    const query = paymentSearch.trim().toLowerCase();
    if (!query) return paymentSections;
    return paymentSections.map((section) => ({
      ...section,
      items: section.items.filter((group) =>
        [group.label, group.email].some((value) => String(value ?? "").toLowerCase().includes(query))
      ),
    }));
  }, [paymentSearch, paymentSections]);
  const selectedPaymentSection = visiblePaymentSections.find((section) => section.key === paymentSectionTab) ?? visiblePaymentSections[0] ?? null;

  const publicationsByProviderEmail = useMemo(() => {
    const map = new Map<string, Publication[]>();
    publications.forEach((publication) => {
      const fields = (publication.fields as any) ?? {};
      const candidateEmails = [
        fields.providerEmail,
        fields.publisherEmail,
        fields.email,
        fields.contactEmail,
        fields.portalOwnerEmail,
        fields.ownerEmail,
        fields.provider?.email,
        fields.oferente?.email,
      ]
        .map((value) => String(value ?? "").trim().toLowerCase())
        .filter((value, index, self) => value.includes("@") && self.indexOf(value) === index);
      candidateEmails.forEach((providerEmail) => {
        const current = map.get(providerEmail) ?? [];
        current.push(publication);
        map.set(providerEmail, current);
      });
    });
    return map;
  }, [publications]);

  const publicationsById = useMemo(() => {
    const map = new Map<string, Publication>();
    publications.forEach((publication) => map.set(String(publication.id), publication));
    return map;
  }, [publications]);

  const reviewableEditRequestByPublicationId = useMemo(() => {
    const map = new Map<string, TravelService>();
    [...travelServices]
      .sort((a, b) => travelServiceActivityTime(a) - travelServiceActivityTime(b))
      .forEach((service) => {
        const extra = parseTravelServiceExtra(service);
        let sourcePublicationId = String(extra.sourcePublicationId ?? "").trim();
        if (!sourcePublicationId) {
          const sourceServiceId = String(extra.sourceServiceId ?? "").trim();
          const matchedPublication = sourceServiceId
            ? publications.find((publication) => {
                const fields = (publication.fields && typeof publication.fields === "object" ? publication.fields : {}) as Record<string, unknown>;
                return (
                  String(fields.sourceServiceId ?? "").trim() === sourceServiceId ||
                  String((publication as any).sourceServiceId ?? "").trim() === sourceServiceId ||
                  String((publication as any).relatedSubmissionId ?? "").trim() === sourceServiceId
                );
              })
            : null;
          sourcePublicationId = matchedPublication ? String(matchedPublication.id) : "";
        }
        if (!isPublicationLinkedReviewRequest(extra) || !sourcePublicationId) return;
        if (!isReviewableTravelService(service, extra)) return;
        map.set(sourcePublicationId, service);
      });
    return map;
  }, [publications, travelServices]);

  const updateTravelServiceStatus = async (id: string, status: "aprobado" | "rechazado" | "falta info" | "pendiente") => {
    const currentService = travelServices.find((service) => service.id === id);
    const currentExtra = currentService ? parseTravelServiceExtra(currentService) : {};
    const isLinkedPublicationReview = isPublicationLinkedReviewRequest(currentExtra);
    const needsReason = status === "rechazado" || status === "falta info";
    const reason = needsReason
      ? window.prompt(`Ingresá el motivo visible para "${status}":`, "") ?? ""
      : "";
    if (needsReason && !reason.trim()) {
      window.alert("El motivo es obligatorio para marcar la solicitud como Rechazado o Falta info.");
      return;
    }

    const statusPayload =
      status === "rechazado"
        ? "rejected"
        : status === "falta info"
          ? "needs_info"
          : status;

    await api<{ ok: boolean }>("/api/travel-services", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status: statusPayload, reason: reason.trim() }),
    });
    await refresh();
    if (status === "aprobado" && isLinkedPublicationReview) {
      const requestKind = String(currentExtra.requestKind ?? "").trim().toLowerCase();
      const isRenewal = requestKind === "renew_free" || requestKind === "renew_featured_120d" || requestKind === "renew_featured_monthly";
      window.alert(isRenewal
        ? "Solicitud aprobada. La publicacion vinculada fue renovada y ya tiene nueva fecha de vencimiento."
        : "Solicitud aprobada. La publicacion vinculada quedo en Borrador para que la revises, ajustes y la guardes como Activo cuando este lista.");
    }
  };

  const updateRefundStatus = async (
    submissionId: string,
    action: "review" | "reject" | "approve_and_execute",
  ) => {
    const reason = action === "reject"
      ? (window.prompt("Ingresá el motivo interno para rechazar el reembolso:", "") ?? "").trim()
      : "";
    if (action === "reject" && !reason) {
      window.alert("El motivo es obligatorio para rechazar el reembolso.");
      return;
    }

    const response = await api<{ ok: boolean; item?: { refundStatus?: string; refundProviderError?: string } }>(
      "/api/admin/travel-service-payments/refund",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ submissionId, action, reason }),
      },
    );

    if (response?.item?.refundStatus === "refund_failed" && response?.item?.refundProviderError) {
      window.alert(`El refund quedó en estado fallido: ${response.item.refundProviderError}`);
    }

    if (detailTravelService?.id === submissionId) {
      setDetailTravelService(null);
      setDetailImageExpanded(null);
    }
    if (detailPaymentEmail) {
      setDetailPaymentEmail(null);
    }
    await refresh();
  };

  const applyOferenteToPublication = (serviceId: string) => {
    const selected = approvedOferentes.find((item) => item.id === serviceId);
    if (!selected) return;
    setPApprovedProviderSearch("");
    setApprovedProviderPickerOpen(false);
    setApprovedProviderExpandedEmail(null);
    const extra = parseTravelServiceExtra(selected);

    // General answers from the provider are category-taxonomy selections too.
    // Keep the main categories and these filters together when reconstructing the editor.
    const rawCategories = Array.from(new Set([
      ...normalizeStringArray((extra.category as string[] | string | undefined) ?? selected.category),
      ...normalizeStringArray(extra.filterSelections as string[] | string | undefined),
    ]));
    const byId = new Map(categories.map((category) => [category.id, category]));
    const resolveRoot = (category: Category) => {
      let current: Category | undefined = category;
      let depth = 0;
      while (current?.parentId && depth < 10) {
        current = byId.get(current.parentId);
        depth += 1;
      }
      return current ?? category;
    };
    const categoryAliasToMeta = new Map<string, { value: string; root: string; taxonomy: string | null; parentId: string | null }>();
    categories.forEach((category) => {
      const root = resolveRoot(category);
      const aliases = [category.description, ...Object.values((category.descriptionI18n ?? {}) as Record<string, string>)].filter(Boolean);
      aliases.forEach((alias) => categoryAliasToMeta.set(normalizeComparable(alias), {
        value: category.description,
        root: root.description,
        taxonomy: resolveCategoryTaxonomyType(category),
        parentId: category.parentId ?? null,
      }));
    });
    const selectedCategoryMetas = rawCategories.map((value) => categoryAliasToMeta.get(normalizeComparable(value)) ?? { value, root: value, taxonomy: "categoria", parentId: null });
    const mappedCategories = Array.from(new Set(selectedCategoryMetas.filter((item) => item.taxonomy === "categoria" || item.taxonomy === "filtro").map((item) => item.root).filter(Boolean)));
    const mappedSubcategories = Array.from(new Set(selectedCategoryMetas.filter((item) => (item.taxonomy === "categoria" || item.taxonomy === "filtro") && item.parentId).map((item) => item.value).filter(Boolean)));
    const categoryActivities = selectedCategoryMetas.filter((item) => item.taxonomy === "actividad").map((item) => item.root || item.value).filter(Boolean);
    const categoryModalities = selectedCategoryMetas.filter((item) => item.taxonomy === "modalidad").map((item) => item.root || item.value).filter(Boolean);
    const categoryTypes = selectedCategoryMetas.filter((item) => ["tipo", "tipos"].includes(item.taxonomy || "")).map((item) => item.root || item.value).filter(Boolean);
    const categoryPrestaciones = selectedCategoryMetas.filter((item) => ["prestacion", "prestaciones"].includes(item.taxonomy || "")).map((item) => item.root || item.value).filter(Boolean);
    const profileTypes = Array.from(new Set([...normalizeStringArray((extra.typeProfile as string[] | string | undefined) ?? selected.typeProfile), ...categoryTypes]));
    const activities = Array.from(new Set([...normalizeStringArray((extra.activity as string[] | string | undefined) ?? selected.activity), ...categoryActivities]));
    const modalities = Array.from(new Set([...normalizeStringArray((extra.modality as string[] | string | undefined) ?? selected.modality), ...categoryModalities]));
    const languages = normalizeStringArray((extra.languages as string[] | string | undefined) ?? selected.languages);
    const existingPub = extra.sourcePublicationId
      ? publications.find((p) => p.id === extra.sourcePublicationId)
      : null;

    let images = normalizeStringArray(extra.images as string[] | string | undefined);
    let imageAssets = Array.isArray(extra.imageAssets) ? (extra.imageAssets as ImageAsset[]) : [];
    
    const existingImages = existingPub && Array.isArray(existingPub.images) ? existingPub.images.map(String) : [];
    const imagesAreIdentical = images.length === existingImages.length &&
      images.every((img, idx) => img === existingImages[idx]);

    if ((images.length === 0 || imagesAreIdentical) && existingPub && Array.isArray(existingPub.images)) {
      images = existingPub.images.map(String);
      imageAssets = Array.isArray(existingPub.imageAssets) ? (existingPub.imageAssets as ImageAsset[]) : [];
    }

    const priceByCurrency = Array.isArray(extra.priceByCurrency)
      ? (extra.priceByCurrency as Array<Record<string, unknown>>)
          .map((entry) => ({ currency: String(entry.currency ?? "").trim(), amount: String(entry.amount ?? "").trim() }))
          .filter((entry, index, self) => entry.currency && entry.amount && self.findIndex((item) => item.currency === entry.currency) === index)
      : [];

    let providerLogo = String(extra.providerLogo ?? "").trim();
    let providerLogoAsset = (extra.providerLogoAsset as ImageAsset | undefined) ?? null;

    const existingLogo = existingPub ? String(existingPub.providerLogo ?? "").trim() : "";
    if ((!providerLogo || providerLogo === existingLogo) && existingPub && existingPub.providerLogo) {
      providerLogo = String(existingPub.providerLogo).trim();
      providerLogoAsset = (existingPub.providerLogoAsset as ImageAsset | undefined) ?? null;
    }

    const phoneOrWhatsapp = String(extra.whatsappLink ?? extra.phone ?? selected.phone ?? "").trim();
    const explicitLinks = [
      { kind: "linkedin", label: "Profesional", url: String(extra.professionalLink ?? "").trim() },
      { kind: "whatsapp", label: "WhatsApp", url: phoneOrWhatsapp },
      { kind: "web", label: "Contacto viajero", url: String(extra.travelerContactLink ?? "").trim() },
    ].filter((entry) => entry.url);
    const detailedFormLinks = Array.isArray(extra.socialLinksDetailed)
      ? (extra.socialLinksDetailed as Array<Record<string, unknown>>)
          .map((entry) => ({
            kind: String(entry.kind ?? "web").trim() || "web",
            label: String(entry.label ?? "").trim(),
            url: String(entry.url ?? "").trim(),
          }))
          .filter((entry) => entry.url)
      : [];
    const extraVenues = Array.isArray(extra.venues) ? extra.venues as Array<Record<string, unknown>> : [];
    const receivingMode = String(extra.receivingCountriesMode ?? "all").toLowerCase();
    const normalizedReceivingMode = receivingMode === "except" || receivingMode === "only" ? receivingMode : "all";
    const receivingCountries = normalizeStringArray(extra.receivingCountries as string[] | string | undefined);

    setPPublisherName(providerDisplayName(selected));
    setPProviderEmail(selected.email || "");
    const titleVal = String(extra.publicationTitle ?? "").trim();
    setPTitle(titleVal);
    setPTitleI18n({ es: titleVal });
    const planCandidate = String(
      extra.planType ??
      extra.publicationPlan ??
      extra.requestedPlan ??
      selected.publicationPlan ??
      ""
    ).trim().toLowerCase();
    const rawDurationDays = Number(
      extra.planDurationDays ??
      (extra.promoMeta as any)?.durationDays ??
      (selected as any).durationDays ??
      (extra.fields as any)?.planDurationDays ??
      0
    );
    const matchDays = planCandidate.match(/(\d+)\s*(días|dias|d)/i);
    const parsedDaysFromPlan = matchDays && matchDays[1] ? Number(matchDays[1]) : 0;
    const effectiveDays = rawDurationDays > 0 ? rawDurationDays : parsedDaysFromPlan;

    const isSelectedPaidPlan =
      ["featured", "featured_120d", "featured_180d", "monthly", "featured_monthly"].includes(planCandidate) ||
      planCandidate.includes("destacad") ||
      planCandidate.includes("featured") ||
      planCandidate.includes("mensual") ||
      planCandidate.includes("monthly") ||
      Boolean(effectiveDays > 0 && !planCandidate.includes("gratis") && !planCandidate.includes("free") && !planCandidate.includes("basic"));
    const isPartnerPromo = extra.promoMeta && typeof extra.promoMeta === "object" && (extra.promoMeta as any).scope === "partners";
    const isPaidDetected = Boolean(isSelectedPaidPlan || extra.isPaid === true || extra.billingType === "paga" || isPartnerPromo);
    setPFeatured(Boolean(isSelectedPaidPlan || isPartnerPromo));
    setPPartner(Boolean(selected.isIntermediario || extra.isIntermediario || extra.isIntermediario === "true" || extra.isIntermediario === true || isPartnerPromo));
    setPIsPaid(isPaidDetected);
    setPProviderLogo(providerLogo);
    setPFieldsBase((prev) => ({
      conditionalAnswers: extra.conditionalAnswers ?? {},
      conditionalDetails: extra.conditionalDetails ?? [],
      startDate: String(extra.startDate ?? ""),
      keyCountries: extra.keyCountries ?? [],
      travelOrientation: String(extra.travelOrientation ?? ""),
      ...prev,
      imageAssets,
      providerLogoAsset,
      sourceServiceId: selected.id,
      requestKind: String(extra.requestKind ?? "").trim() || null,
      previousPlan: String(extra.previousPlan ?? "").trim() || null,
      requestedPlan: String(extra.requestedPlan ?? extra.publicationPlan ?? selected.publicationPlan ?? "").trim() || null,
      planDurationDays: effectiveDays > 0 ? effectiveDays : null,
      publicationPlan:
        planCandidate.includes("monthly") || planCandidate.includes("mensual")
          ? "monthly"
          : isSelectedPaidPlan
            ? "featured"
            : "basic_free",
    }));
    const baseDescription = String(selected.contanos || extra.contanos || extra.description || "").trim();
    if (baseDescription) {
      setPDescription(baseDescription);
      setPDescriptionI18n((prev) => ({ ...prev, es: baseDescription }));
    }

    const newExtraDescriptions: ExtraDescription[] = [];
    const includedText = String(extra.included ?? (selected as any).included ?? (extra as any).fields?.included ?? "").trim();
    if (includedText) {
      newExtraDescriptions.push({
        title: "Incluye",
        body: includedText,
        titleI18n: { es: "Incluye" },
        bodyI18n: { es: includedText },
        lang: "es",
        visibleInCard: false,
      });
    }
    const notIncludedText = String(extra.notIncluded ?? (selected as any).notIncluded ?? (extra as any).fields?.notIncluded ?? "").trim();
    if (notIncludedText) {
      newExtraDescriptions.push({
        title: "No incluye",
        body: notIncludedText,
        titleI18n: { es: "No incluye" },
        bodyI18n: { es: notIncludedText },
        lang: "es",
        visibleInCard: false,
      });
    }

    const highlightBenefitText = String(extra.highlightBenefit ?? "").trim();
    if (highlightBenefitText) {
      newExtraDescriptions.push({
        title: "Beneficio destacado",
        body: highlightBenefitText,
        titleI18n: { es: "Beneficio destacado" },
        bodyI18n: { es: highlightBenefitText },
        lang: "es",
        visibleInCard: false,
      });
    }
    const durationScheduleText = String(extra.durationSchedule ?? "").trim();
    if (durationScheduleText) {
      newExtraDescriptions.push({
        title: "Duración y fechas",
        body: durationScheduleText,
        titleI18n: { es: "Duración y fechas" },
        bodyI18n: { es: durationScheduleText },
        lang: "es",
        visibleInCard: false,
      });
    }
    const deadlineText = String(extra.applicationDeadline ?? "").trim();
    if (deadlineText) {
      newExtraDescriptions.push({
        title: "Fecha límite de postulación",
        body: deadlineText,
        titleI18n: { es: "Fecha límite de postulación" },
        bodyI18n: { es: deadlineText },
        lang: "es",
        visibleInCard: false,
      });
    }
    const howToStartList = normalizeStringArray(extra.howToStartSteps as string[] | string | undefined);
    if (howToStartList.length) {
      const stepsBody = howToStartList.map((stepText, idx) => `${idx + 1}. ${stepText}`).join("\n");
      newExtraDescriptions.push({
        title: "Cómo empezar",
        body: stepsBody,
        titleI18n: { es: "Cómo empezar" },
        bodyI18n: { es: stepsBody },
        lang: "es",
        visibleInCard: false,
      });
    }
    const faqsList = Array.isArray(extra.faqs)
      ? (extra.faqs as Array<Record<string, unknown>>)
          .map((item) => ({
            question: String(item?.question ?? "").trim(),
            answer: String(item?.answer ?? "").trim(),
          }))
          .filter((item) => item.question || item.answer)
      : [];
    if (faqsList.length) {
      const faqsBody = faqsList
        .map((item) => [item.question ? `• ${item.question}` : "", item.answer].filter(Boolean).join("\n"))
        .join("\n\n");
      newExtraDescriptions.push({
        title: "Preguntas frecuentes",
        body: faqsBody,
        titleI18n: { es: "Preguntas frecuentes" },
        bodyI18n: { es: faqsBody },
        lang: "es",
        visibleInCard: false,
      });
    }

    const incomingExtraDescriptions = Array.isArray(extra.extraDescriptions)
      ? extra.extraDescriptions
      : Array.isArray((selected as any).extraDescriptions)
        ? (selected as any).extraDescriptions
        : Array.isArray((extra as any).fields?.extraDescriptions)
          ? (extra as any).fields.extraDescriptions
          : [];

    const existingExtraTitles = new Set(newExtraDescriptions.map((entry) => entry.title.trim().toLowerCase()));
    if (incomingExtraDescriptions.length) {
      incomingExtraDescriptions.forEach((d: any) => {
        const title = String(d?.title ?? "").trim();
        const body = String(d?.body ?? "").trim();
        const titleLower = title.toLowerCase();
        if (
          existingExtraTitles.has(titleLower) ||
          (titleLower === "incluye" && includedText) ||
          ((titleLower === "no incluye" || titleLower === "no_incluye") && notIncludedText)
        ) {
          return;
        }
        if (title || body) {
          const titleI18n = (d?.titleI18n ?? null) as I18nRecord | null;
          const bodyI18n = (d?.bodyI18n ?? null) as I18nRecord | null;
          const fallbackTitle = titleI18n?.es ?? title;
          const fallbackBody = bodyI18n?.es ?? body;
          newExtraDescriptions.push({
            title: fallbackTitle,
            body: fallbackBody,
            titleI18n: titleI18n ?? { es: fallbackTitle },
            bodyI18n: bodyI18n ?? { es: fallbackBody },
            lang: "es" as Lang,
            visibleInCard: booleanLike(d?.visibleInCard),
          });
        }
      });
    }
    const conditionalText = (Array.isArray(extra.conditionalDetails)?extra.conditionalDetails:[]).map((entry:any)=>[String(entry?.label??entry?.category??"").trim(),String(entry?.value??"").trim()]).filter(([label,value]:string[])=>label&&value).map(([label,value]:string[])=>label+": "+value).join("\n");
    const startText=String(extra.startDate??"").trim();
    for(const [title,body] of [["Requisitos",String(extra.requirements??"").trim()],["Disponibilidad",String(extra.availability??"").trim()],["Fecha de inicio",startText],["Datos adicionales de la oferta",conditionalText],["Orientación para tu viaje",String(extra.travelOrientation??"").trim()]]){
      if(body&&!newExtraDescriptions.some(entry=>entry.title===title))newExtraDescriptions.push({title,body,titleI18n:{es:title},bodyI18n:{es:body},lang:"es",visibleInCard:false});
    }
    setPExtraDescriptions(newExtraDescriptions);
    const providerProfileText = String(extra.providerDescription ?? extra.providerInfo ?? "").trim();
    setPProviderInfoI18n({ es: providerProfileText });
    setPProviderActivities(activities);
    setPProviderTypes(profileTypes);
    setPProviderModalities(modalities);
    setPPrestaciones(Array.from(new Set([...categoryPrestaciones, ...normalizeStringArray(extra.prestaciones as string[] | string | undefined)])));

    // Auto-fill real FilterOption IDs selected by the oferente (with label fallback)
    const validFilterOptionIds = new Set<string>();
    const optionIdByComparableLabel = new Map<string, string>();
    filterGroups.forEach((group) => {
      (group.options ?? []).forEach((opt) => {
        validFilterOptionIds.add(opt.id);
        const aliases = [
          opt.label,
          opt.value,
          ...Object.values((opt.labelI18n ?? {}) as Record<string, string>),
        ].filter(Boolean);
        aliases.forEach((alias) => {
          const key = normalizeComparable(alias);
          if (key && !optionIdByComparableLabel.has(key)) optionIdByComparableLabel.set(key, opt.id);
        });
      });
    });
    const matchedFilterIds = new Set<string>();
    normalizeStringArray(extra.filterOptionIds as string[] | string | undefined).forEach((optId) => {
      if (validFilterOptionIds.has(optId)) matchedFilterIds.add(optId);
    });
    const labelMap = extra.filterOptionLabels && typeof extra.filterOptionLabels === "object"
      ? (extra.filterOptionLabels as Record<string, unknown>)
      : {};
    [
      ...Object.values(labelMap).flatMap((v) => normalizeStringArray(v as string[] | string | undefined)),
      ...modalities,
      ...activities,
    ].forEach((lbl) => {
      const foundId = optionIdByComparableLabel.get(normalizeComparable(lbl));
      if (foundId) matchedFilterIds.add(foundId);
    });
    setPFilterOptionIds(Array.from(matchedFilterIds));

    setPLanguages(languages.join(", "));
    setPCategorySelections(mappedCategories);
    setPSubcategorySelections(mappedSubcategories);
    setPReceivingCountriesMode(normalizedReceivingMode as "all" | "except" | "only");
    setPReceivingCountries(normalizedReceivingMode === "all" ? [] : receivingCountries);
    setPCountry(selected.destinationCountry || String(extra.destinationCountry ?? ""));
    const primaryExtraVenue = extraVenues[0] ?? null;
    setPHeadquarterCountry(String(primaryExtraVenue?.country ?? extra.headquarterCountry ?? selected.headquarterCountry ?? "").trim());
    setPHeadquarterCity(String(primaryExtraVenue?.city ?? extra.headquarterCity ?? "").trim());
    setPHeadquarterMapUrl(String(primaryExtraVenue?.mapUrl ?? extra.headquarterMapUrl ?? "").trim());
    setPHeadquarterExtras(extraVenues.slice(1).map((venue) => ({
      country: String(venue.country ?? ""),
      city: String(venue.city ?? ""),
      mapUrl: String(venue.mapUrl ?? ""),
    })));
    setPLocationAddress(String(extra.destinationMapUrl ?? "").trim());
    setPCity(String(extra.destinationCity ?? selected.city ?? extra.city ?? "").trim());
    const { website, socialLinks } = parseProviderLinks(selected.website || String(extra.website ?? ""));
    setPWebsite(website);
    const linkByKey = new Map<string, SocialLinkDetail>();
    [...detailedFormLinks, ...socialLinks, ...explicitLinks].forEach((entry) => {
      const key = `${entry.kind}:${entry.url}`;
      if (!linkByKey.has(key)) linkByKey.set(key, entry);
    });
    setPSocialLinksDetailed(Array.from(linkByKey.values()));
    const isNegotiable = extra.priceNegotiable === true;
    const primaryPrice = isNegotiable ? "" : (selected.price || String(extra.price ?? "") || String(priceByCurrency[0]?.amount ?? ""));
    const primaryCurrency = String(selected.currency || extra.currency || priceByCurrency[0]?.currency || "").trim();
    setPPrice(primaryPrice);
    if (primaryCurrency) setPCurrency(primaryCurrency);
    const incomingPricePeriod = String(extra.pricePeriod ?? "").trim();
    setPPricePeriod(incomingPricePeriod || "month");
    setPExtraPrices(isNegotiable ? [] : priceByCurrency.filter((entry, index) => index > 0 || entry.currency !== primaryCurrency));
    const selectedExpirationRaw = String((selected as any).expirationAt || extra.expirationAt || "").trim();
    let resolvedExpirationDate: Date | null = null;
    if (selectedExpirationRaw) {
      const parsed = new Date(selectedExpirationRaw);
      if (!Number.isNaN(parsed.getTime())) resolvedExpirationDate = parsed;
    }
    if (!resolvedExpirationDate && effectiveDays > 0) {
      const now = new Date();
      resolvedExpirationDate = new Date(now.getTime() + effectiveDays * 24 * 60 * 60 * 1000);
    }
    if (resolvedExpirationDate) {
      setPExpirationDate(
        `${resolvedExpirationDate.getFullYear()}-${String(resolvedExpirationDate.getMonth() + 1).padStart(2, "0")}-${String(resolvedExpirationDate.getDate()).padStart(2, "0")}`
      );
      setPExpirationTime(
        `${String(resolvedExpirationDate.getHours()).padStart(2, "0")}:${String(resolvedExpirationDate.getMinutes()).padStart(2, "0")}`
      );
    } else {
      setPExpirationDate("");
      setPExpirationTime("");
    }
    const uploadImages = images.filter((item) => item.startsWith("data:image/"));
    const remoteImages = images.filter((item) => item.startsWith("http://") || item.startsWith("https://"));
    setPImageUploads(uploadImages);
    setPImageUploadAssets(imageAssets.filter((asset) => uploadImages.includes(imageAssetToUrl(asset))));
    setPImageUrls(remoteImages.join("\n"));
  };


  const detailExtra = detailTravelService ? parseTravelServiceExtra(detailTravelService) : null;
  const isDetailDemandante = String(detailTravelService?.taxonomyType ?? "").toLowerCase() === "demandante";
  const originalPub = detailTravelService && detailExtra?.sourcePublicationId
    ? publications.find((p) => p.id === detailExtra.sourcePublicationId)
    : null;
  const proposedImages = normalizeStringArray(detailExtra?.images);
  const activeImages = originalPub && Array.isArray(originalPub.images)
    ? originalPub.images.map((img) => String(img ?? "").trim()).filter(Boolean)
    : [];
  const imagesAreIdentical = proposedImages.length === activeImages.length &&
    proposedImages.every((img, idx) => img === activeImages[idx]);
  const detailLinkedPublications = detailTravelService && !isDetailDemandante
    ? (publicationsByProviderEmail.get(String(detailTravelService.email ?? "").toLowerCase()) ?? [])
    : [];
  const detailRelatedServices = detailTravelService && !isDetailDemandante
    ? userOferentes
        .filter((item) => String(item.email ?? "").trim().toLowerCase() === String(detailTravelService.email ?? "").trim().toLowerCase())
        .sort((a, b) => {
          const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bTime - aTime;
        })
    : [];
  const detailRelatedPayments = detailTravelService && !isDetailDemandante
    ? travelServicePayments.filter((item) => detailRelatedServices.some((service) => service.id === item.serviceId))
    : [];
  const detailCurrentPayment = detailTravelService && !isDetailDemandante
    ? [...detailRelatedPayments]
        .filter((item) => item.serviceId === detailTravelService.id)
        .sort((a, b) => {
          const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bTime - aTime;
        })[0] ?? null
    : null;
  const detailCurrentRefund = parseRefundSnapshot({
    ...(detailCurrentPayment?.raw && typeof detailCurrentPayment.raw === "object" ? detailCurrentPayment.raw as Record<string, unknown> : {}),
    ...(detailExtra ?? {}),
  });
  const detailResumeUrl = String(detailExtra?.resumeUrl ?? "").trim();
  const detailResubmittedAt = String(detailExtra?.resubmittedAt ?? "").trim();
  const detailVisibleStatus = !detailTravelService
    ? "-"
    : !isDetailDemandante
      ? (String(detailTravelService.status ?? "").trim().toLowerCase() === "needs_info" && detailResubmittedAt
        ? t("providerPortal.status.resubmittedForReview")
        : String(detailTravelService.status ?? "").trim().toLowerCase() === "needs_info"
          ? t("providerPortal.status.needsInfo")
          : String(detailTravelService.status ?? "").trim().toLowerCase() === "rejected"
            ? t("providerPortal.status.rejected")
            : serviceEffectiveStatus(detailTravelService))
      : serviceEffectiveStatus(detailTravelService);
  const detailPaymentServices = detailPaymentEmail
    ? userOferentes
        .filter((item) => String(item.email ?? "").trim().toLowerCase() === detailPaymentEmail)
        .sort((a, b) => {
          const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bTime - aTime;
        })
    : [];
  const detailPaymentItems = detailPaymentEmail
    ? travelServicePayments
        .filter((item) => String(item.payerEmail ?? "").trim().toLowerCase() === detailPaymentEmail)
        .sort((a, b) => {
          const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bTime - aTime;
        })
    : [];
  const detailPaymentLabel = detailPaymentServices[0]
    ? providerDisplayName(detailPaymentServices[0])
    : (detailPaymentEmail ? (detailPaymentEmail.split("@")[0] || detailPaymentEmail) : "");

  const detailTravelServiceModal = detailTravelService ? (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/40 p-4" onClick={() => { setDetailTravelService(null); setDetailImageExpanded(null); }}>
      <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-semibold text-slate-900">Detalle completo del {String(detailTravelService.taxonomyType ?? "").toLowerCase() === "oferente" ? "oferente" : "demandante"}</h3>
          <button type="button" onClick={() => { setDetailTravelService(null); setDetailImageExpanded(null); }} className="rounded-lg border border-slate-200 px-3 py-1 text-sm">Cerrar</button>
        </div>
        {isDetailDemandante ? (
          <div className="grid gap-2 text-sm text-slate-700 md:grid-cols-2">
            <div><b>Email:</b> {detailTravelService.email || "-"}</div>
            <div><b>Estado:</b> {serviceEffectiveStatus(detailTravelService)}</div>
            <div><b>País de pasaporte:</b> {detailTravelService.country || "-"}</div>
            <div><b>Destino:</b> {detailTravelService.destinationCountry || "-"}</div>
            <div className="md:col-span-2"><b>Categoría:</b> {normalizeStringArray((detailExtra?.category as string[] | string | undefined) ?? detailTravelService.category).join(", ") || "-"}</div>
            <div className="md:col-span-2"><b>¿Qué está buscando?:</b> {String(detailExtra?.whatSearching ?? "") || "-"}</div>
            <div className="md:col-span-2"><b>¿Qué le da dudas o preocupa?:</b> {String(detailExtra?.whatStop ?? "") || "-"}</div>
            <div><b>Fecha:</b> {detailTravelService.createdAt ? new Date(detailTravelService.createdAt).toLocaleDateString("es-AR") : "-"}</div>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-700">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-sm font-semibold text-slate-900">Solicitud</div>
                <div className="grid gap-2 md:grid-cols-2">
                  <div><b>Nombre:</b> {detailTravelService.name || String(detailExtra?.name ?? "-")}</div>
                  <div><b>Email:</b> {detailTravelService.email || "-"}</div>
                  <div><b>Teléfono:</b> {detailTravelService.phone || String(detailExtra?.phone ?? "-")}</div>
                  <div><b>Estado:</b> {detailVisibleStatus}</div>
                  <div><b>Tipo de solicitud:</b> {providerRequestKindDisplayLabel(detailExtra?.requestKind)}</div>
                  <div><b>Plan solicitado:</b> {normalizeProviderPlanLabel(detailExtra?.requestedPlan ?? detailExtra?.planType, detailExtra)}</div>
                  <div><b>Plan anterior:</b> {detailExtra?.previousPlan ? normalizeProviderPlanLabel(detailExtra?.previousPlan, detailExtra) : "-"}</div>
                  <div><b>{t("admin.request.reason")}:</b> {String(detailExtra?.statusReason ?? "-") || "-"}</div>
                  <div><b>Creada:</b> {detailTravelService.createdAt ? new Date(detailTravelService.createdAt).toLocaleString("es-AR") : "-"}</div>
                  <div><b>{t("admin.request.updatedAt")}:</b> {detailExtra?.statusUpdatedAt ? new Date(String(detailExtra.statusUpdatedAt)).toLocaleString("es-AR") : "-"}</div>
                  <div><b>{t("admin.request.resubmittedAt")}:</b> {detailResubmittedAt ? new Date(detailResubmittedAt).toLocaleString("es-AR") : "-"}</div>
                  <div><b>Origen:</b> {detailExtra?.sourceServiceId ? normalizeVisibleText(`solicitud/publicación ${String(detailExtra.sourceServiceId)}`) : "-"}</div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-sm font-semibold text-slate-900">Pago</div>
                <div className="grid gap-2 md:grid-cols-2">
                  <div><b>Estado:</b> {paymentStatusLabel(detailCurrentPayment?.status ?? detailExtra?.paymentStatus ?? "-")}</div>
                  <div><b>{t("admin.request.paymentReference")}:</b> {detailCurrentPayment?.externalReference || "-"}</div>
                  <div><b>Monto:</b> {String(detailCurrentPayment?.currency ?? "-")} {String(detailCurrentPayment?.amount ?? "-")}</div>
                  <div>
                    <b>Cupón:</b> {String(detailCurrentPayment?.promoCode ?? detailExtra?.promoCode ?? "").trim() || "-"}
                    {detailExtra?.promoMeta && typeof detailExtra.promoMeta === "object" ? (
                      <span className="ml-1 text-xs text-slate-500">
                        ({(detailExtra.promoMeta as any).customPrice !== null && (detailExtra.promoMeta as any).customPrice !== undefined ? `Base: $${(detailExtra.promoMeta as any).customPrice}, ` : ""}
                        {(detailExtra.promoMeta as any).discountPercent ? `${(detailExtra.promoMeta as any).discountPercent}% desc` : ""}
                        {(detailExtra.promoMeta as any).durationDays ? `, ${(detailExtra.promoMeta as any).durationDays} días` : ""})
                      </span>
                    ) : null}
                  </div>
                  <div><b>dLocal payment id:</b> {detailCurrentPayment?.providerPaymentId || "-"}</div>
                </div>
                {String(detailTravelService.status ?? "").trim().toLowerCase() === "needs_info" && detailResumeUrl ? (
                  <div className="mt-3 rounded-lg border border-cyan-200 bg-cyan-50 p-2 text-xs text-cyan-900">
                    <b>{t("admin.request.resumeLink")}:</b> <span className="break-all">{detailResumeUrl}</span>
                  </div>
                ) : null}
                {String(detailExtra?.monthlySubscriptionStatus ?? "").trim().toLowerCase() === "cancelled" ? (
                  <div className="mt-3 rounded-lg border border-violet-200 bg-violet-50 p-2 text-xs text-violet-900">
                    <b>Suscripción mensual cancelada:</b> esta publicación queda activa hasta {detailExtra?.expirationAt ? new Date(String(detailExtra.expirationAt)).toLocaleString("es-AR") : "su vencimiento actual"} y después queda pausada si no se reactiva.
                  </div>
                ) : null}
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {String(detailCurrentRefund.refundStatus ?? "").trim() ? (
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 text-sm font-semibold text-slate-900">Reembolso</div>
                <div className="grid gap-2 md:grid-cols-2">
                  <div><b>{t("admin.request.refundStatus")}:</b> {String(detailCurrentRefund.refundStatus ?? "").trim() ? refundStatusLabel(detailCurrentRefund.refundStatus) : "-"}</div>
                  <div><b>{t("admin.request.refundAmount")}:</b> {String(detailCurrentRefund.refundCurrency ?? detailCurrentPayment?.currency ?? "-")} {String(detailCurrentRefund.refundAmount ?? detailCurrentPayment?.amount ?? "-")}</div>
                  <div><b>Refund ref:</b> {String(detailCurrentRefund.refundProviderReference ?? "-") || "-"}</div>
                  <div><b>{t("admin.request.providerError")}:</b> {String(detailCurrentRefund.refundProviderError ?? "-") || "-"}</div>
                  <div><b>Solicitado:</b> {detailCurrentRefund.refundRequestedAt ? new Date(String(detailCurrentRefund.refundRequestedAt)).toLocaleString("es-AR") : "-"}</div>
                  <div><b>Procesando:</b> {detailCurrentRefund.refundProcessingAt ? new Date(String(detailCurrentRefund.refundProcessingAt)).toLocaleString("es-AR") : "-"}</div>
                </div>
                {String(detailCurrentRefund.refundStatus ?? "").trim().toLowerCase() === "refund_processing" ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                    {t("providerPortal.refund.pendingNotice")}
                  </div>
                ) : null}
              </div>
              ) : null}
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 text-sm font-semibold text-slate-900">Datos enviados</div>
                <div className="grid gap-2 md:grid-cols-2">
                  <div className="md:col-span-2"><b>Título de la publicación:</b> {String(detailExtra?.publicationTitle ?? "-")}</div>
                  {originalPub && originalPub.title !== detailExtra?.publicationTitle && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through">Actual: {originalPub.title || "-"}</div>
                  )}
                  <div><b>Tipo perfil:</b> {normalizeStringArray((detailExtra?.typeProfile as string[] | string | undefined) ?? detailTravelService.typeProfile).join(", ") || "-"}</div>
                  <div><b>Categorías:</b> {normalizeStringArray((detailExtra?.category as string[] | string | undefined) ?? detailTravelService.category).join(", ") || "-"}</div>
                  <div><b>Actividad:</b> {normalizeStringArray((detailExtra?.activity as string[] | string | undefined) ?? detailTravelService.activity).join(", ") || "-"}</div>
                  <div><b>Modalidad:</b> {normalizeStringArray((detailExtra?.modality as string[] | string | undefined) ?? detailTravelService.modality).join(", ") || "-"}</div>
                  <div><b>Idiomas:</b> {normalizeStringArray((detailExtra?.languages as string[] | string | undefined) ?? detailTravelService.languages).join(", ") || "-"}</div>
                  <div><b>Destino:</b> {detailTravelService.destinationCountry || "-"} / {detailTravelService.city || String(detailExtra?.city ?? "-")}</div>
                  <div><b>Sede principal:</b> {detailTravelService.headquarterCountry || String(detailExtra?.headquarterCountry ?? "-")}</div>
                  <div className="md:col-span-2"><b>Web/red:</b> {detailTravelService.website || "-"}</div>
                  <div className="md:col-span-2"><b>Enlace WhatsApp:</b> {String(detailExtra?.whatsappLink ?? "").trim() || "-"}</div>
                  {originalPub && String((originalPub.socialLinks as any)?.whatsapp ?? "").trim() !== String(detailExtra?.whatsappLink ?? "").trim() && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through">Actual: {String((originalPub.socialLinks as any)?.whatsapp ?? "-")}</div>
                  )}
                  <div className="md:col-span-2"><b>Enlace Profesional / LinkedIn:</b> {String(detailExtra?.professionalLink ?? "").trim() || "-"}</div>
                  {originalPub && String((originalPub.socialLinks as any)?.linkedin ?? "").trim() !== String(detailExtra?.professionalLink ?? "").trim() && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through">Actual: {String((originalPub.socialLinks as any)?.linkedin ?? "-")}</div>
                  )}
                  <div className="md:col-span-2"><b>Contacto Viajero / Web:</b> {String(detailExtra?.travelerContactLink ?? "").trim() || "-"}</div>
                  {originalPub && String((originalPub.socialLinks as any)?.web ?? "").trim() !== String(detailExtra?.travelerContactLink ?? "").trim() && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through">Actual: {String((originalPub.socialLinks as any)?.web ?? "-")}</div>
                  )}
                  <div className="md:col-span-2"><b>Descripción:</b> {detailTravelService.contanos || "-"}</div>
                  {originalPub && originalPub.description !== detailTravelService.contanos && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through max-h-20 overflow-y-auto pl-2 border-l border-rose-300">Actual: {originalPub.description || "-"}</div>
                  )}
                  <div className="md:col-span-2"><b>Incluye:</b> {String(detailExtra?.included ?? "").trim() || "-"}</div>
                  {originalPub && String((originalPub.fields as any)?.included ?? "").trim() !== String(detailExtra?.included ?? "").trim() && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through max-h-20 overflow-y-auto pl-2 border-l border-rose-300">Actual: {String((originalPub.fields as any)?.included ?? "-")}</div>
                  )}
                  <div className="md:col-span-2"><b>No incluye:</b> {String(detailExtra?.notIncluded ?? "").trim() || "-"}</div>
                  {originalPub && String((originalPub.fields as any)?.notIncluded ?? "").trim() !== String(detailExtra?.notIncluded ?? "").trim() && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through max-h-20 overflow-y-auto pl-2 border-l border-rose-300">Actual: {String((originalPub.fields as any)?.notIncluded ?? "-")}</div>
                  )}
                  {detailExtra?.filterOptionLabels && typeof detailExtra.filterOptionLabels === "object" && Object.keys(detailExtra.filterOptionLabels as Record<string, unknown>).length > 0 ? (
                    <div className="md:col-span-2">
                      <b>Filtros elegidos:</b>{" "}
                      {Object.entries(detailExtra.filterOptionLabels as Record<string, unknown>)
                        .map(([grp, vals]) => `${grp}: ${normalizeStringArray(vals as string[] | string | undefined).join(", ")}`)
                        .join(" · ")}
                    </div>
                  ) : null}
                  {String(detailExtra?.phone ?? detailTravelService.phone ?? "").trim() ? (
                    <div><b>Teléfono / WhatsApp:</b> {String(detailExtra?.phone ?? detailTravelService.phone ?? "").trim()}</div>
                  ) : null}
                  {String(detailExtra?.applicationDeadline ?? "").trim() ? (
                    <div><b>Fecha límite de postulación:</b> {String(detailExtra?.applicationDeadline ?? "").trim()}</div>
                  ) : null}
                  {String(detailExtra?.providerDescription ?? detailExtra?.providerInfo ?? "").trim() ? (
                    <div className="md:col-span-2"><b>Sobre el oferente:</b> {String(detailExtra?.providerDescription ?? detailExtra?.providerInfo ?? "").trim()}</div>
                  ) : null}
                  {String(detailExtra?.durationSchedule ?? "").trim() ? (
                    <div><b>Duración y fechas:</b> {String(detailExtra?.durationSchedule ?? "").trim()}</div>
                  ) : null}
                  {String(detailExtra?.highlightBenefit ?? "").trim() ? (
                    <div><b>Beneficio diferencial:</b> {String(detailExtra?.highlightBenefit ?? "").trim()}</div>
                  ) : null}
                  {Array.isArray(detailExtra?.howToStartSteps) && detailExtra.howToStartSteps.length > 0 ? (
                    <div className="md:col-span-2">
                      <b>Cómo empezar:</b>{" "}
                      {normalizeStringArray(detailExtra.howToStartSteps as string[]).map((st, idx) => `${idx + 1}. ${st}`).join(" · ")}
                    </div>
                  ) : null}
                  {Array.isArray(detailExtra?.faqs) && detailExtra.faqs.length > 0 ? (
                    <div className="md:col-span-2">
                      <b>Preguntas frecuentes ({detailExtra.faqs.length}):</b>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                        {(detailExtra.faqs as Array<Record<string, unknown>>).map((f, idx) => (
                          <li key={`det-faq-${idx}`}><b>{String(f.question ?? "")}:</b> {String(f.answer ?? "")}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {Array.isArray(detailExtra?.venues) && detailExtra.venues.length > 1 ? (
                    <div className="md:col-span-2">
                      <b>Sedes adicionales:</b>{" "}
                      {(detailExtra.venues as Array<Record<string, unknown>>)
                        .slice(1)
                        .map((v) => [String(v.country ?? "").trim(), String(v.city ?? "").trim()].filter(Boolean).join(" - "))
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  ) : null}
                  <div className="md:col-span-2">
                    <b>Precio del servicio:</b> {detailExtra?.price ? `${detailExtra.currency} ${detailExtra.price} / ${detailExtra.pricePeriod === "person" ? "Persona" : "Mes"}` : "Gratis / No especificado"}
                    {detailExtra?.priceNegotiable ? " (Negociable)" : ""}
                  </div>
                  {originalPub && (
                    (originalPub.price !== detailExtra?.price) ||
                    (originalPub.currency !== detailExtra?.currency) ||
                    (String((originalPub.fields as any)?.pricePeriod ?? "") !== String(detailExtra?.pricePeriod ?? "")) ||
                    (Boolean((originalPub.fields as any)?.priceNegotiable) !== Boolean(detailExtra?.priceNegotiable))
                  ) && (
                    <div className="md:col-span-2 -mt-1 text-xs text-rose-600 line-through">
                      Actual: {originalPub.price ? `${originalPub.currency} ${originalPub.price} / ${String((originalPub.fields as any)?.pricePeriod === "person" ? "Persona" : "Mes")}` : "Gratis / No especificado"}
                      {Boolean((originalPub.fields as any)?.priceNegotiable) ? " (Negociable)" : ""}
                    </div>
                  )}
                  {Array.isArray(detailExtra?.priceByCurrency) && detailExtra.priceByCurrency.length > 0 && (
                    <div className="md:col-span-2 text-xs text-slate-500">
                      <b>Precios alternativos:</b> {detailExtra.priceByCurrency.map((p: any) => `${p.currency} ${p.amount}`).join(", ")}
                    </div>
                  )}
                  <div className="md:col-span-2 mt-1">
                    <b>Logo del oferente:</b>
                    <div className="mt-2 flex items-center gap-4">
                      {detailExtra?.providerLogo ? (
                        <div className="text-center">
                          <div className="text-[10px] text-slate-500 font-medium mb-1">Propuesto:</div>
                          <img src={String(detailExtra.providerLogo)} alt="Logo propuesto" className="h-16 w-16 rounded-xl border border-slate-200 object-cover" />
                        </div>
                      ) : (
                        <span className="text-slate-500 text-xs">- (Sin logo propuesto)</span>
                      )}
                      {originalPub && originalPub.providerLogo && String(originalPub.providerLogo).trim() !== String(detailExtra?.providerLogo ?? "").trim() && (
                        <div className="text-center border-l border-rose-200 pl-4">
                          <div className="text-[10px] text-rose-600 font-medium mb-1">Actual:</div>
                          <img src={String(originalPub.providerLogo)} alt="Logo actual" className="h-16 w-16 rounded-xl border border-rose-200 object-cover opacity-60 line-through" />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="md:col-span-2"><b>¿Qué está buscando?:</b> {String(detailExtra?.whatSearching ?? "") || "-"}</div>
                  <div className="md:col-span-2"><b>¿Qué lo frena o preocupa?:</b> {String(detailExtra?.whatStop ?? "") || "-"}</div>
                  <div className="md:col-span-2">
                    <b>Tipos de viajeros:</b> {receivingModeLabel(detailExtra?.receivingCountriesMode)}
                    {normalizeStringArray(detailExtra?.receivingCountries).length
                      ? ` (${normalizeStringArray(detailExtra?.receivingCountries).join(", ")})`
                      : ""}
                  </div>
                </div>
                
                {/* Proposed gallery images */}
                <div className="mt-3">
                  <b>Imágenes propuestas en solicitud:</b>
                  <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
                    {originalPub && imagesAreIdentical ? (
                      <span className="text-slate-500 text-xs md:col-span-4">- (No se modificaron las imágenes)</span>
                    ) : normalizeStringArray(detailExtra?.images).length ? normalizeStringArray(detailExtra?.images).map((img, idx) => (
                      <button key={`${idx}-${img.slice(0, 20)}`} type="button" onClick={() => setDetailImageExpanded(img)} className="overflow-hidden rounded-lg border border-slate-200">
                        <img src={img} alt={`imagen-oferente-${idx + 1}`} className="h-24 w-full object-cover transition hover:scale-105" />
                      </button>
                    )) : <span className="text-slate-500 text-xs">- (No se enviaron imágenes nuevas)</span>}
                  </div>
                </div>

                {/* Original publication gallery images for comparison */}
                {originalPub && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <b className="text-slate-600 text-xs">Imágenes actuales de la publicación activa:</b>
                    <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
                      {Array.isArray(originalPub.images) && originalPub.images.length ? originalPub.images.map((img: any, idx: number) => (
                        <button key={`orig-img-${idx}`} type="button" onClick={() => setDetailImageExpanded(String(img))} className="overflow-hidden rounded-lg border border-slate-200">
                          <img src={String(img)} alt={`original-${idx}`} className="h-20 w-full object-cover transition hover:scale-105" />
                        </button>
                      )) : <span className="text-slate-500 text-xs">-</span>}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-sm font-semibold text-slate-900">Publicaciones vinculadas: {detailLinkedPublications.length}</div>
              {detailLinkedPublications.length ? (
                <div className="mt-2 space-y-1 text-xs text-slate-700">
                  {detailLinkedPublications.map((publication) => {
                    const metrics = readPublicationAnalytics(publication);
                    return (
                      <div key={`linked-${publication.id}`}>
                        <strong className="font-mono font-bold text-slate-900">{formatPublicationCode(publication)}</strong>{" "}
                        [{normalizeVisibleText(linkedPublicationPlanLabel(publication))}] {normalizeVisibleText(publication.title || "Sin título")} - {normalizeVisibleText(publication.publisherName || "Sin oferente")} | Visitas: {metrics.views} - Leads: {metrics.leads} - Favoritos: {metrics.favorites} - Compartidos: {metrics.shares}
                      </div>
                    );
                  })}
                </div>
              ) : <div className="mt-2 text-xs text-slate-500">Este oferente todavía no tiene publicaciones vinculadas.</div>}
            </div>
            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="text-sm font-semibold text-slate-900">Historial de solicitudes del oferente</div>
                <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{detailRelatedServices.length} solicitud(es)</span>
              </div>
              {detailRelatedServices.length > 1 ? (
                <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50/80 p-2.5 text-xs text-sky-900 flex items-start gap-2">
                  <span className="text-base leading-none">📌</span>
                  <div>
                    <span className="font-bold">Múltiples solicitudes ({detailRelatedServices.length}):</span>{" "}
                    Este oferente posee varias publicaciones. Haz clic en cualquiera de las tarjetas del historial a continuación para seleccionar e inspeccionar su información detallada.
                  </div>
                </div>
              ) : null}
              <div className="mt-3 space-y-2">
                {detailRelatedServices.map((service) => {
                  const extra = parseTravelServiceExtra(service);
                  const payment = detailRelatedPayments.find((item) => item.serviceId === service.id);
                  const currentStatus = serviceEffectiveStatus(service);
                  const canReviewUpdatedSubmission = isReviewableTravelService(service, extra);
                  const refundData = parseRefundSnapshot({
                    ...(payment?.raw && typeof payment.raw === "object" ? payment.raw as Record<string, unknown> : {}),
                    ...extra,
                  });
                  const refundStatus = String(refundData.refundStatus ?? "").trim().toLowerCase();
                  const canHandleRefund = ["refund_requested", "refund_reviewing"].includes(refundStatus)
                    && paymentConfirmedForRefund(payment?.status ?? extra.paymentStatus ?? "");
                  const isSelectedHistory = service.id === detailTravelService.id;
                  const pubTitle = String(extra.publicationTitle ?? "").trim() || "Sin título propuesto";

                  return (
                    <div
                      key={`history-${service.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailTravelService(service)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setDetailTravelService(service);
                        }
                      }}
                      className={`cursor-pointer rounded-xl border p-3 text-xs text-slate-700 outline-none transition hover:border-[#00A9C6]/70 hover:bg-cyan-50/40 focus:ring-2 focus:ring-[#00A9C6]/30 ${isSelectedHistory ? "border-[#00A9C6] bg-cyan-50 shadow-[0_0_0_3px_rgba(0,169,198,0.12)]" : "border-slate-200 bg-slate-50"}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white px-2 py-1 font-semibold">{normalizeProviderPlanLabel(extra.requestedPlan ?? extra.publicationPlan, extra)}</span>
                        <span className="rounded-full bg-white px-2 py-1">{providerRequestKindDisplayLabel(extra.requestKind)}</span>
                        <span className="rounded-full bg-white px-2 py-1">{currentStatus === "falta info" && extra.resubmittedAt ? t("providerPortal.status.resubmittedForReview") : currentStatus}</span>
                        <span className={`rounded-full px-2 py-1 ${paymentStatusClasses(payment?.status ?? extra.paymentStatus ?? "-")}`}>Pago: {paymentStatusLabel(payment?.status ?? extra.paymentStatus ?? "-")}</span>
                        {refundStatus ? <span className="rounded-full bg-white px-2 py-1">{refundStatusLabel(refundStatus)}</span> : null}
                      </div>
                      <div className="mt-2 rounded-lg border border-slate-200/90 bg-white p-2 text-xs font-semibold text-slate-900">
                        <span className="text-[#007D94] mr-1">📌 Publicación propuesta:</span>
                        <span>"{pubTitle}"</span>
                      </div>
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <div><b>ID solicitud:</b> {service.id}</div>
                        <div><b>Fecha:</b> {service.createdAt ? new Date(service.createdAt).toLocaleString("es-AR") : "-"}</div>
                        <div><b>Plan anterior:</b> {extra.previousPlan ? normalizeProviderPlanLabel(extra.previousPlan, extra) : "-"}</div>
                        <div><b>Referencia de pago:</b> {payment?.externalReference || "-"}</div>
                        <div><b>{t("admin.request.reason")}:</b> {String(extra.statusReason ?? "-") || "-"}</div>
                        <div><b>{t("admin.request.updatedAt")}:</b> {extra.statusUpdatedAt ? new Date(String(extra.statusUpdatedAt)).toLocaleString("es-AR") : "-"}</div>
                        <div><b>{t("admin.request.refundStatus")}:</b> {refundStatus ? refundStatusLabel(refundStatus) : "-"}</div>
                        <div><b>Refund ref:</b> {String(refundData.refundProviderReference ?? "-") || "-"}</div>
                      </div>
                      {refundStatus ? (
                        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                          <div><b>{t("admin.request.refundAmount")}:</b> {String(refundData.refundCurrency ?? payment?.currency ?? "-")} {String(refundData.refundAmount ?? payment?.amount ?? "-")}</div>
                          {String(refundData.refundAdminReason ?? "").trim() ? <div><b>Motivo admin:</b> {String(refundData.refundAdminReason)}</div> : null}
                          {String(refundData.refundProviderError ?? "").trim() ? <div><b>{t("admin.request.providerError")}:</b> {String(refundData.refundProviderError)}</div> : null}
                        </div>
                      ) : null}
                      {refundStatus === "refund_processing" ? (
                        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                          {t("providerPortal.refund.pendingNotice")}
                        </div>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {isSelectedHistory ? (
                          <span className="rounded-lg border border-[#00A9C6]/30 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#007D94]">Solicitud seleccionada</span>
                        ) : null}
                        {canReviewUpdatedSubmission ? (
                          <>
                            <button type="button" onClick={(event) => { event.stopPropagation(); updateTravelServiceStatus(service.id, "aprobado"); }} className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100">Aprobar esta solicitud</button>
                            <button type="button" onClick={(event) => { event.stopPropagation(); updateTravelServiceStatus(service.id, "rechazado"); }} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 font-semibold text-rose-800 hover:bg-rose-100">Rechazar</button>
                            <button type="button" onClick={(event) => { event.stopPropagation(); updateTravelServiceStatus(service.id, "falta info"); }} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 hover:bg-amber-100">Falta info</button>
                          </>
                        ) : null}
                        {canHandleRefund ? (
                          <>
                            {refundStatus === "refund_requested" ? (
                              <button type="button" onClick={(event) => { event.stopPropagation(); updateRefundStatus(service.id, "review"); }} className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 hover:bg-amber-50">Revisar refund</button>
                            ) : null}
                            <button type="button" onClick={(event) => { event.stopPropagation(); updateRefundStatus(service.id, "reject"); }} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 hover:bg-rose-50">Rechazar refund</button>
                            <button type="button" onClick={(event) => { event.stopPropagation(); updateRefundStatus(service.id, "approve_and_execute"); }} className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 hover:bg-emerald-50">Aprobar y ejecutar refund</button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {detailImageExpanded ? (
          <div className="fixed inset-0 z-[320] grid place-items-center bg-black/70 p-4" onClick={() => setDetailImageExpanded(null)}>
            <div className="max-h-[90vh] max-w-5xl overflow-hidden rounded-xl border border-white/20 bg-black/20" onClick={(e) => e.stopPropagation()}>
              <img src={detailImageExpanded} alt="imagen ampliada" className="max-h-[90vh] w-auto max-w-[95vw] object-contain" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  ) : null;

  const detailPaymentModal = detailPaymentEmail ? (
    <div className="fixed inset-0 z-[310] flex items-center justify-center bg-black/40 p-4" onClick={() => setDetailPaymentEmail(null)}>
      <div className="max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-semibold text-slate-900">{detailPaymentLabel}</h3>
            <p className="text-sm text-slate-500">{detailPaymentEmail}</p>
          </div>
          <button type="button" onClick={() => setDetailPaymentEmail(null)} className="rounded-lg border border-slate-200 px-3 py-1 text-sm">Cerrar</button>
        </div>
        <div className="space-y-3">
          {detailPaymentItems.map((item) => {
            const linkedService =
              detailPaymentServices.find((service) => service.id === item.serviceId) ||
              travelServices.find((service) => service.id === item.serviceId || String(service.id) === String(item.serviceId)) ||
              (item.serviceId ? ({
                id: item.serviceId,
                email: item.payerEmail || detailPaymentEmail || "-",
                taxonomyType: "oferente",
                createdAt: item.createdAt,
                status: "pendiente_pago",
                whatSearching: JSON.stringify({
                  name: item.payerEmail ? item.payerEmail.split("@")[0] : "Solicitante",
                  email: item.payerEmail || detailPaymentEmail || "-",
                  requestedPlan: item.planType,
                  paymentStatus: item.status,
                  serviceId: item.serviceId,
                  externalReference: item.externalReference,
                }),
              } as unknown as TravelService) : null);

            const linkedExtra = linkedService ? parseTravelServiceExtra(linkedService) : {};
            const canReviewUpdatedSubmission = linkedService ? isReviewableTravelService(linkedService, linkedExtra) : false;
            const refundData = parseRefundSnapshot({
              ...(item.raw && typeof item.raw === "object" ? item.raw as Record<string, unknown> : {}),
              ...linkedExtra,
            });
            const refundStatus = String(refundData.refundStatus ?? "").trim().toLowerCase();
            const canHandleRefund = Boolean(linkedService)
              && ["refund_requested", "refund_reviewing"].includes(refundStatus)
              && paymentConfirmedForRefund(item.status);

            const getDlocalGoHumanExplanation = (status?: string | null, returnStatus?: string | null) => {
              const s = String(status ?? "").trim().toLowerCase();
              const r = String(returnStatus ?? "").trim().toLowerCase();
              if (s === "paid") return "✅ Pago acreditado exitosamente por dLocal Go.";
              if (s === "processing") return "🔄 Pago en proceso de verificación por dLocal Go / red bancaria.";
              if (s === "cancelled" || r.includes("cancel")) return "❌ Checkout cancelado por el usuario antes de completar la transacción en dLocal Go.";
              if (s === "failed" || r.includes("fail") || r.includes("reject")) return "⛔ Transacción rechazada por dLocal Go o entidad bancaria.";
              return "⏳ Intento registrado. El usuario inició la transacción pero aún no completó los datos de cobro en dLocal Go.";
            };

            return (
              <div key={`detail-payment-${item.id}`} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.planType === "featured_monthly" ? "Plan mensual" : "Destacado 120 días"}</span>
                  <span className="rounded-full bg-white px-2 py-1">{item.paymentType === "monthly" ? "Suscripcion" : "Pago unico"}</span>
                  <span className="rounded-full bg-white px-2 py-1">{item.currency || "-"} {item.amount ?? "-"}</span>
                  <span className={`rounded-full px-2 py-1 ${paymentStatusClasses(item.status)}`}>{paymentStatusLabel(item.status)}</span>
                </div>
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  <div><b>Solicitud:</b> {item.serviceId}</div>
                  <div><b>Fecha:</b> {item.createdAt ? new Date(item.createdAt).toLocaleString("es-AR") : "-"}</div>
                  <div><b>Referencia:</b> {item.externalReference || "-"}</div>
                  <div><b>Pago dLocal:</b> {item.providerPaymentId || "-"}</div>
                  <div><b>Cupón:</b> {String(item.promoCode ?? linkedExtra.promoCode ?? "").trim() || "-"}</div>
                  <div><b>Pagado:</b> {item.paidAt ? new Date(item.paidAt).toLocaleString("es-AR") : "-"}</div>
                  <div><b>Retorno:</b> {item.returnStatus || "-"}</div>
                  {refundStatus ? <div><b>Reembolso:</b> {refundStatusLabel(refundStatus)}</div> : null}
                  {refundStatus ? <div><b>Refund ref:</b> {String(refundData.refundProviderReference ?? "-") || "-"}</div> : null}
                  <div><b>Tipo de solicitud:</b> {providerRequestKindDisplayLabel(linkedExtra.requestKind)}</div>
                </div>

                <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700">
                  <b>Informe dLocal Go:</b> {getDlocalGoHumanExplanation(item.status, item.returnStatus)}
                </div>
                {refundStatus ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <div><b>Monto:</b> {String(refundData.refundCurrency ?? item.currency ?? "-")} {String(refundData.refundAmount ?? item.amount ?? "-")}</div>
                    {String(refundData.refundAdminReason ?? "").trim() ? <div><b>Motivo admin:</b> {String(refundData.refundAdminReason)}</div> : null}
                    {String(refundData.refundProviderError ?? "").trim() ? <div><b>Error provider:</b> {String(refundData.refundProviderError)}</div> : null}
                  </div>
                ) : null}
                {linkedService ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setDetailPaymentEmail(null); setDetailTravelService(linkedService); }} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100">
                      Ver solicitud completa
                    </button>
                    {canReviewUpdatedSubmission ? (
                      <>
                        <button type="button" onClick={() => updateTravelServiceStatus(linkedService.id, "aprobado")} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100">Aprobado</button>
                        <button type="button" onClick={() => updateTravelServiceStatus(linkedService.id, "rechazado")} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100">Rechazado</button>
                        <button type="button" onClick={() => updateTravelServiceStatus(linkedService.id, "falta info")} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100">Falta info</button>
                      </>
                    ) : null}
                    {canHandleRefund ? (
                      <>
                        {refundStatus === "refund_requested" ? (
                          <button type="button" onClick={() => updateRefundStatus(linkedService.id, "review")} className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-amber-50">Revisar refund</button>
                        ) : null}
                        <button type="button" onClick={() => updateRefundStatus(linkedService.id, "reject")} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-rose-50">Rechazar refund</button>
                        <button type="button" onClick={() => updateRefundStatus(linkedService.id, "approve_and_execute")} className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-emerald-50">Aprobar y ejecutar refund</button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!detailPaymentItems.length ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">No hay movimientos para este usuario.</div>
          ) : null}
        </div>
      </div>
    </div>
  ) : null;

  const resetPromoForm = () => {
    setPromoEditId(null);
    setPromoCodeDraft("");
    setPromoDiscountDraft("10");
    setPromoDurationDaysDraft("");
    setPromoCustomPriceDraft("");
    setPromoExpiresDraft("");
    setPromoMaxUsesDraft("");
    setPromoScopeDraft("all");
    setPromoActiveDraft(true);
  };

  const resetPriceRuleForm = () => {
    setPriceRuleEditId(null);
    setPriceRuleCountryDraft("");
    setPriceRulePlanTypeDraft("featured_120d");
    setPriceRuleCurrencyDraft("USD");
    setPriceRuleAmountDraft("");
    setPriceRuleDurationDaysDraft("120");
    setPriceRuleDefaultDraft(false);
    setPriceRuleActiveDraft(true);
    setPriceRuleProviderModeDraft("api");
    setPriceRuleSubscriptionPlanIdDraft(null);
    setPriceRuleSubscriptionNameDraft("");
    setPriceRuleSubscriptionDescriptionDraft("");
    setPriceRuleSubscriptionDayOfMonthDraft("");
    setPriceRuleSubscriptionMaxPeriodsDraft("");
    setPriceRuleSubscriptionSuccessUrlDraft("");
    setPriceRuleSubscriptionBackUrlDraft("");
    setPriceRuleSubscriptionErrorUrlDraft("");
    setPriceRuleSubscriptionNotificationUrlDraft("");
    setPriceRuleSubscriptionManualUrlDraft("");
    setPriceRuleShowUrlConfigDraft(false);
  };

  const findSubscriptionPlanForPriceRule = (priceRuleId: string | null | undefined) =>
    dlocalSubscriptionPlans.find((item) => item.featuredPlanPriceId === priceRuleId) ?? null;

  const savePriceRule = async () => {
    setPriceRuleSaving(true);
    setPriceRuleMessage("");
    try {
      const isAllCountries = priceRuleCountryDraft === "__ALL__";
      const isDefaultRule = priceRuleDefaultDraft || isAllCountries;
      if (priceRulePlanTypeDraft === "featured_monthly") {
        const payload = {
          id: priceRuleSubscriptionPlanIdDraft ?? undefined,
          planType: "featured_monthly",
          country: isDefaultRule ? "" : priceRuleCountryDraft,
          providerCountry: isDefaultRule ? "Todos los países" : priceRuleCountryDraft,
          currency: priceRuleCurrencyDraft,
          amount: Number(priceRuleAmountDraft),
          durationDays: Number(priceRuleDurationDaysDraft || 120),
          isDefault: isDefaultRule,
          isActive: priceRuleActiveDraft,
          providerMode: priceRuleProviderModeDraft,
          name: priceRuleSubscriptionNameDraft,
          description: priceRuleSubscriptionDescriptionDraft,
          dayOfMonth: priceRuleSubscriptionDayOfMonthDraft || null,
          maxPeriods: priceRuleSubscriptionMaxPeriodsDraft || null,
          manualSubscribeUrl: priceRuleProviderModeDraft === "manual" ? (priceRuleSubscriptionManualUrlDraft || null) : null,
        };
        const response = await api<{ ok: true; items: DlocalSubscriptionPlanItem[]; priceItems: FeaturedPlanPriceItem[] }>("/api/admin/dlocal-subscription-plans", {
          method: priceRuleSubscriptionPlanIdDraft ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setDlocalSubscriptionPlans(Array.isArray(response.items) ? response.items : []);
        setFeaturedPlanPrices(Array.isArray(response.priceItems) ? response.priceItems : []);
      } else {
        const payload = {
          id: priceRuleEditId ?? undefined,
          planType: priceRulePlanTypeDraft,
          country: isDefaultRule ? "" : priceRuleCountryDraft,
          currency: priceRuleCurrencyDraft,
          amount: Number(priceRuleAmountDraft),
          durationDays: Number(priceRuleDurationDaysDraft || 120),
          isDefault: isDefaultRule,
          isActive: priceRuleActiveDraft,
        };
        const response = await api<{ ok: true; items: FeaturedPlanPriceItem[] }>("/api/admin/featured-plan-prices", {
          method: priceRuleEditId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setFeaturedPlanPrices(Array.isArray(response.items) ? response.items : []);
      }
      setPriceRuleMessage(priceRuleEditId || priceRuleSubscriptionPlanIdDraft ? "Precio actualizado." : "Precio creado.");
      resetPriceRuleForm();
    } catch (error) {
      setPriceRuleMessage(error instanceof Error ? error.message : "No se pudo guardar el precio.");
    } finally {
      setPriceRuleSaving(false);
    }
  };

  const editPriceRule = (item: FeaturedPlanPriceItem) => {
    const linkedPlan = item.planType === "featured_monthly" ? findSubscriptionPlanForPriceRule(item.id) : null;
    setPriceRuleEditId(item.id);
    setPriceRuleSubscriptionPlanIdDraft(linkedPlan?.id ?? null);
    setPriceRuleCountryDraft(item.isDefault ? "__ALL__" : (item.country ?? ""));
    setPriceRulePlanTypeDraft(item.planType);
    setPriceRuleCurrencyDraft(item.currency === "ARS" ? "ARS" : "USD");
    setPriceRuleAmountDraft(String(item.amount ?? ""));
    setPriceRuleDurationDaysDraft(String(item.durationDays ?? 120));
    setPriceRuleDefaultDraft(Boolean(item.isDefault));
    setPriceRuleActiveDraft(Boolean(item.isActive));
    setPriceRuleProviderModeDraft(linkedPlan?.providerMode === "manual" ? "manual" : "api");
    setPriceRuleSubscriptionNameDraft(linkedPlan?.name ?? "");
    setPriceRuleSubscriptionDescriptionDraft(linkedPlan?.description ?? "");
    setPriceRuleSubscriptionDayOfMonthDraft(linkedPlan?.dayOfMonth ? String(linkedPlan.dayOfMonth) : "");
    setPriceRuleSubscriptionMaxPeriodsDraft(linkedPlan?.maxPeriods ? String(linkedPlan.maxPeriods) : "");
    setPriceRuleSubscriptionSuccessUrlDraft("");
    setPriceRuleSubscriptionBackUrlDraft("");
    setPriceRuleSubscriptionErrorUrlDraft("");
    setPriceRuleSubscriptionNotificationUrlDraft("");
    setPriceRuleSubscriptionManualUrlDraft(linkedPlan?.manualSubscribeUrl ?? "");
    setPriceRuleShowUrlConfigDraft(false);
    setPriceRuleMessage("");
  };

  const deletePriceRule = (id: string) => {
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar precio",
      message: "¿Seguro que querés eliminar este precio configurado? Esta acción no se puede deshacer.",
      onConfirm: async () => {
        setPriceRuleSaving(true);
        setPriceRuleMessage("");
        try {
          const item = featuredPlanPrices.find((entry) => entry.id === id) ?? null;
          if (item?.planType === "featured_monthly") {
            const linkedPlan = findSubscriptionPlanForPriceRule(id);
            if (linkedPlan?.id) {
              const response = await api<{ ok: true; items: DlocalSubscriptionPlanItem[]; priceItems: FeaturedPlanPriceItem[] }>(
                `/api/admin/dlocal-subscription-plans?id=${encodeURIComponent(linkedPlan.id)}`,
                { method: "DELETE" },
              );
              setDlocalSubscriptionPlans(Array.isArray(response.items) ? response.items : []);
              setFeaturedPlanPrices(Array.isArray(response.priceItems) ? response.priceItems : []);
            } else {
              const response = await api<{ ok: true; items: FeaturedPlanPriceItem[] }>(`/api/admin/featured-plan-prices?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
              });
              setFeaturedPlanPrices(Array.isArray(response.items) ? response.items : []);
            }
          } else {
            const response = await api<{ ok: true; items: FeaturedPlanPriceItem[] }>(`/api/admin/featured-plan-prices?id=${encodeURIComponent(id)}`, {
              method: "DELETE",
            });
            setFeaturedPlanPrices(Array.isArray(response.items) ? response.items : []);
          }
          if (priceRuleEditId === id) resetPriceRuleForm();
          setPriceRuleMessage("Precio eliminado.");
        } catch (error) {
          setPriceRuleMessage(error instanceof Error ? error.message : "No se pudo eliminar el precio.");
        } finally {
          setPriceRuleSaving(false);
        }
      },
    });
  };

  const generateRandomPromoCode = () => {
    const token = `TG-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    setPromoCodeDraft(token);
  };

  const savePromoCode = async () => {
    setPromoSaving(true);
    setPromoMessage("");
    try {
      const normalizedExpiresAt = promoExpiresDraft
        ? (/^\d{4}-\d{2}-\d{2}$/.test(promoExpiresDraft) ? `${promoExpiresDraft}T00:00` : promoExpiresDraft)
        : null;
      const cleanNum = (val: string) => {
        const cleaned = String(val ?? "").replace(/[^0-9.]/g, "");
        return cleaned !== "" && Number.isFinite(Number(cleaned)) ? Number(cleaned) : null;
      };
      const cleanInt = (val: string) => {
        const cleaned = String(val ?? "").replace(/[^0-9]/g, "");
        return cleaned !== "" && Number.isFinite(Number(cleaned)) ? parseInt(cleaned, 10) : null;
      };

      const payload = {
        id: promoEditId ?? undefined,
        code: promoCodeDraft.trim().toUpperCase(),
        discountPercent: cleanNum(promoDiscountDraft) ?? 0,
        durationDays: cleanInt(promoDurationDaysDraft),
        customPrice: cleanNum(promoCustomPriceDraft),
        expiresAt: normalizedExpiresAt,
        maxUses: cleanInt(promoMaxUsesDraft),
        scope: promoScopeDraft,
        isActive: promoActiveDraft,
      };
      const response = await api<{ ok: true; items: PromoCodeItem[] }>("/api/admin/promo-codes", {
        method: promoEditId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setPromoCodes(Array.isArray(response.items) ? response.items : []);
      setPromoMessage(promoEditId ? "Código promocional actualizado." : "Código promocional creado.");
      resetPromoForm();
    } catch (error) {
      setPromoMessage(error instanceof Error ? error.message : "No se pudo guardar el codigo.");
    } finally {
      setPromoSaving(false);
    }
  };

  const editPromoCode = (item: PromoCodeItem) => {
    setPromoEditId(item.id);
    setPromoCodeDraft(item.code);
    setPromoDiscountDraft(String(item.discountPercent || 0));
    setPromoDurationDaysDraft(item.durationDays ? String(item.durationDays) : "");
    setPromoCustomPriceDraft(item.customPrice !== null && item.customPrice !== undefined ? String(item.customPrice) : "");
    setPromoExpiresDraft(item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : "");
    setPromoMaxUsesDraft(item.maxUses === null ? "" : String(item.maxUses));
    setPromoScopeDraft(item.scope === "partners" ? "partners" : "all");
    setPromoActiveDraft(Boolean(item.isActive));
    setPromoMessage("");
  };

  const deletePromoCode = (id: string) => {
    const promo = promoCodes.find((item) => item.id === id);
    const codeName = promo?.code ? `"${promo.code}"` : "este código promocional";
    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar código promocional",
      message: `¿Seguro que querés eliminar el código promocional ${codeName}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        setPromoSaving(true);
        setPromoMessage("");
        try {
          const response = await api<{ ok: true; items: PromoCodeItem[] }>(`/api/admin/promo-codes?id=${encodeURIComponent(id)}`, {
            method: "DELETE",
          });
          setPromoCodes(Array.isArray(response.items) ? response.items : []);
          if (promoEditId === id) resetPromoForm();
          setPromoMessage("Código promocional eliminado.");
        } catch (error) {
          setPromoMessage(error instanceof Error ? error.message : "No se pudo eliminar el codigo.");
        } finally {
          setPromoSaving(false);
        }
      },
    });
  };

  const confirmDeleteModalElement = confirmDeleteModal.isOpen ? (
    <div className="fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white p-6 text-slate-900 shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <Trash2 className="h-7 w-7" />
        </div>
        <div className="mt-4 text-center">
          <h3 className="text-lg font-bold text-slate-900">{confirmDeleteModal.title || "Confirmar eliminación"}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {confirmDeleteModal.message || "¿Seguro que querés eliminar este ítem? Esta acción no se puede deshacer."}
          </p>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={confirmDeleteModal.isLoading}
            onClick={() => setConfirmDeleteModal((prev) => ({ ...prev, isOpen: false }))}
            className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={confirmDeleteModal.isLoading}
            onClick={async () => {
              try {
                setConfirmDeleteModal((prev) => ({ ...prev, isLoading: true }));
                await confirmDeleteModal.onConfirm();
              } catch (error) {
                console.error("Error al eliminar", error);
              } finally {
                setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {}, isLoading: false });
              }
            }}
            className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-rose-700 disabled:opacity-50"
          >
            {confirmDeleteModal.isLoading ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const usersSectionCard = (
    <section className="space-y-6">
      {detailTravelServiceModal}
      {detailPaymentModal}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DashboardStatCard
          label="Total Oferentes"
          total={uniqueUserOferentes.length}
          active={activeUserOferentes}
          monthly={monthlyUserOferentes}
          activeMonthly={monthlyActiveUserOferentes}
          tone="blue"
        />
        <DashboardStatCard
          label="Total Demandantes"
          total={userDemandantes.length}
          active={activeUserDemandantes}
          monthly={monthlyUserDemandantes}
          activeMonthly={monthlyActiveUserDemandantes}
          tone="violet"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><b>Total oferentes registrados:</b> {uniqueUserOferentes.length}</div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><b>Activos/aprobados:</b> {oferentesAprobados}</div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><b>Pendientes:</b> {oferentesPendientes}</div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><b>Rechazados:</b> {oferentesRechazados}</div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-700">Oferentes por mes: activos vs inactivos</p>
          <MiniBars values={[68, 72, 61, 54, 50, 58]} tone="indigo" />
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-700">Demandantes por mes: activos vs inactivos</p>
          <MiniBars values={[71, 64, 55, 52, 60, 70]} tone="violet" />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div className="mb-3">
          <p className="text-sm font-semibold text-slate-900">Precios de planes por pais</p>
            <p className="text-xs text-slate-500">Configurá el precio y la duración de cada opción de pago único. Por cada opción se usa el precio del país o su regla por defecto.</p>
          </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-8">
            <select aria-label="Opción de Destacado" value={priceRulePlanTypeDraft} onChange={(event) => setPriceRulePlanTypeDraft(event.target.value === "featured_alternate" ? "featured_alternate" : "featured_120d")} className="h-10 rounded-xl border border-slate-200 px-3 text-sm">
              <option value="featured_120d">Destacado · Opción 1</option>
            <option value="featured_alternate">Destacado · Opción 2</option>
            </select>
            <select value={priceRuleCountryDraft} onChange={(event) => {
              const value = event.target.value;
            setPriceRuleCountryDraft(value);
            if (value === "__ALL__") {
              setPriceRuleDefaultDraft(true);
              setPriceRuleCurrencyDraft("USD");
            }
          }} disabled={priceRuleDefaultDraft && priceRuleCountryDraft !== "__ALL__"} className="h-10 rounded-xl border border-slate-200 px-3 text-sm disabled:bg-slate-100">
            <option value="">Seleccionar pais</option>
            <option value="__ALL__">Todos los paises</option>
            {countryCatalog.map((country) => <option key={`rule-country-${country}`} value={country}>{country}</option>)}
          </select>
          <select value={priceRuleCurrencyDraft} onChange={(event) => setPriceRuleCurrencyDraft((event.target.value === "ARS" ? "ARS" : "USD"))} className="h-10 rounded-xl border border-slate-200 px-3 text-sm">
            <option value="USD">USD</option>
            <option value="ARS">ARS</option>
          </select>
          <input value={priceRuleAmountDraft} onChange={(event) => setPriceRuleAmountDraft(event.target.value)} placeholder="Monto" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
          <input value={priceRuleDurationDaysDraft} onChange={(event) => setPriceRuleDurationDaysDraft(event.target.value.replace(/\D/g, ""))} placeholder="Días" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" title="Duración del pago único en días" />
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs text-slate-700">
            <input type="checkbox" checked={priceRuleDefaultDraft} onChange={(event) => {
              const checked = event.target.checked;
              setPriceRuleDefaultDraft(checked);
              if (checked) {
                setPriceRuleCountryDraft("__ALL__");
                setPriceRuleCurrencyDraft("USD");
              } else if (priceRuleCountryDraft === "__ALL__") {
                setPriceRuleCountryDraft("");
              }
            }} className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]" />
            Regla por defecto
          </label>
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs text-slate-700 md:col-span-1">
            <input type="checkbox" checked={priceRuleActiveDraft} onChange={(event) => setPriceRuleActiveDraft(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]" />
            Activo
          </label>
        </div>
        {priceRulePlanTypeDraft === "featured_monthly" ? (
          <div className="mt-3 rounded-2xl border border-cyan-100 bg-cyan-50/40 p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">Plan mensual real de dLocal Go</p>
                <p className="text-xs text-slate-500">
                  Podés crearlo por API o guardar un subscribe_url manual como fallback. Si elegís
                  {" "}
                  <span className="font-medium text-slate-700">Todos los países</span>
                  {" "}
                  se crea en dLocal Go con
                  {" "}
                  <span className="font-medium text-slate-700">Todos los países</span>
                  {" "}
                  y
                  {" "}
                  <span className="font-medium text-slate-700">moneda USD</span>.
                </p>
              </div>
              <span className="rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-slate-600">
                {priceRuleProviderModeDraft === "manual" ? "Modo manual" : "Modo API"}
              </span>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <select
                value={priceRuleProviderModeDraft}
                onChange={(event) => setPriceRuleProviderModeDraft(event.target.value === "manual" ? "manual" : "api")}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="api">Crear plan real por API</option>
                <option value="manual">Usar subscribe_url manual</option>
              </select>
              <input
                value={priceRuleSubscriptionNameDraft}
                onChange={(event) => setPriceRuleSubscriptionNameDraft(event.target.value)}
                placeholder="Nombre del plan"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              />
              <input
                value={priceRuleSubscriptionDescriptionDraft}
                onChange={(event) => setPriceRuleSubscriptionDescriptionDraft(event.target.value)}
                placeholder="Descripción"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm md:col-span-2"
              />
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 md:col-span-2">
                País de los suscriptores en dLocal Go:{" "}
                <span className="font-semibold text-slate-900">
                  {priceRuleCountryDraft && priceRuleCountryDraft !== "__ALL__" ? priceRuleCountryDraft : "Todos los países (regla global en USD)"}
                </span>
              </div>
              <input
                value={priceRuleSubscriptionDayOfMonthDraft}
                onChange={(event) => setPriceRuleSubscriptionDayOfMonthDraft(event.target.value)}
                placeholder="Día del mes (opcional)"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              />
              <input
                value={priceRuleSubscriptionMaxPeriodsDraft}
                onChange={(event) => setPriceRuleSubscriptionMaxPeriodsDraft(event.target.value)}
                placeholder="Máximo de períodos (opcional)"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              />
              {priceRuleProviderModeDraft === "manual" ? (
                <>
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={() => setPriceRuleShowUrlConfigDraft((current) => !current)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {priceRuleShowUrlConfigDraft ? "Ocultar URL manual" : "Añadir URL manual"}
                    </button>
                  </div>
                  {priceRuleShowUrlConfigDraft ? (
                    <input
                      value={priceRuleSubscriptionManualUrlDraft}
                      onChange={(event) => setPriceRuleSubscriptionManualUrlDraft(event.target.value)}
                      placeholder="manual_subscribe_url"
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm md:col-span-2"
                    />
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={savePriceRule} disabled={priceRuleSaving} className="rounded-lg bg-[#00A9C6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0095AE] disabled:opacity-60">
            {priceRuleEditId ? "Guardar precio" : "Crear precio"}
          </button>
          {priceRuleEditId ? (
            <button type="button" onClick={resetPriceRuleForm} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Cancelar edicion
            </button>
          ) : null}
          {priceRuleMessage ? <span className="text-xs font-medium text-emerald-600">{priceRuleMessage}</span> : null}
        </div>
        <div className="mt-3 space-y-2">
          {visibleFeaturedPlanPrices.length ? visibleFeaturedPlanPrices.map((item) => {
            const linkedPlan = item.planType === "featured_monthly" ? findSubscriptionPlanForPriceRule(item.id) : null;
            return (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.isDefault ? "DEFECTO" : (item.country || "-")}</span>
                  <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.planType === "featured_monthly" ? "MENSUAL" : `Opción ${item.planType === "featured_alternate" ? 2 : 1} · ${item.durationDays ?? 120} días`}</span>
                  <span>{item.currency}</span>
                  <span>{item.amount}</span>
                <span className="rounded-full bg-white px-2 py-1">
                  Modo: {item.planType === "featured_monthly" ? (linkedPlan?.providerMode === "manual" ? "Manual" : "dLocal API") : "dLocal API"}
                </span>
                  {item.planType === "featured_monthly" ? (
                    <>
                      {linkedPlan?.dlocalPlanId ? (
                        <span className="max-w-[280px] truncate rounded-full bg-white px-2 py-1">Plan: {linkedPlan.dlocalPlanId}</span>
                      ) : null}
                    </>
                  ) : item.providerResourceId ? (
                  <span className="max-w-[280px] truncate rounded-full bg-white px-2 py-1">Recurso: {item.providerResourceId}</span>
                ) : null}
                <span className="max-w-[320px] truncate">
                  {item.planType === "featured_monthly"
                    ? linkedPlan?.providerMode === "manual"
                      ? "Suscripción mensual con fallback manual activo"
                      : "Suscripción mensual real de dLocal Go"
                    : "Checkout: se genera por API al pagar"}
                </span>
                <span className={`rounded-full px-2 py-0.5 ${item.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{item.isActive ? "Activo" : "Inactivo"}</span>
              </div>
              <div className="flex items-center gap-2">
                {item.planType === "featured_monthly" && (linkedPlan?.subscribeUrl || linkedPlan?.manualSubscribeUrl) ? (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(linkedPlan?.subscribeUrl || linkedPlan?.manualSubscribeUrl || "");
                          setPriceRuleMessage("subscribe_url copiado.");
                        } catch {
                          setPriceRuleMessage("No se pudo copiar el subscribe_url.");
                        }
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100"
                    >
                      Copiar URL
                    </button>
                    <button
                      type="button"
                      onClick={() => window.open(linkedPlan?.subscribeUrl || linkedPlan?.manualSubscribeUrl || "", "_blank", "noopener,noreferrer")}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100"
                    >
                      Ver checkout
                    </button>
                  </>
                ) : null}
                <button type="button" onClick={() => editPriceRule(item)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100">Editar</button>
                <button type="button" onClick={() => { void deletePriceRule(item.id); }} className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-rose-700 hover:bg-rose-50">Eliminar</button>
              </div>
            </div>
          )}) : (
              <div className="rounded-xl border border-slate-100 p-3 text-xs text-slate-500">Aun no hay precios configurados.</div>
            )}
          </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Códigos promocionales</p>
            <p className="text-xs text-slate-500">Se aplican al plan mensual de publicación destacada.</p>
          </div>
          <button type="button" onClick={generateRandomPromoCode} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Generar aleatorio
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <input value={promoCodeDraft} onChange={(event) => setPromoCodeDraft(event.target.value.toUpperCase())} placeholder="Código" className="h-10 rounded-xl border border-slate-200 px-3 text-sm md:col-span-1" />
          <input value={promoDiscountDraft} onChange={(event) => setPromoDiscountDraft(event.target.value)} placeholder="% descuento" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
          <input value={promoDurationDaysDraft} onChange={(event) => setPromoDurationDaysDraft(event.target.value)} placeholder="Días (ej: 365)" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
          <input value={promoCustomPriceDraft} onChange={(event) => setPromoCustomPriceDraft(event.target.value)} placeholder="Precio fijo ($)" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
          <input type="datetime-local" value={promoExpiresDraft} onChange={(event) => setPromoExpiresDraft(event.target.value)} className="h-10 rounded-xl border border-slate-200 px-3 text-sm text-slate-700" title="Fecha de vencimiento" />
          <input value={promoMaxUsesDraft} onChange={(event) => setPromoMaxUsesDraft(event.target.value)} placeholder="Límite usos" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
          <select value={promoScopeDraft} onChange={(event) => setPromoScopeDraft(event.target.value === "partners" ? "partners" : "all")} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            <option value="all">Todas las personas</option>
            <option value="partners">Solo partners</option>
          </select>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={promoActiveDraft} onChange={(event) => setPromoActiveDraft(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]" />
            Activo
          </label>
          <button type="button" onClick={savePromoCode} disabled={promoSaving} className="rounded-lg bg-[#00A9C6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0095AE] disabled:opacity-60">
            {promoEditId ? "Guardar cambios" : "Crear código"}
          </button>
          {promoEditId ? (
            <button type="button" onClick={resetPromoForm} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Cancelar edición
            </button>
          ) : null}
          {promoMessage ? <span className="text-xs font-medium text-emerald-600">{promoMessage}</span> : null}
        </div>
        <div className="mt-3 space-y-2">
          {promoCodes.length ? promoCodes.map((item) => {
            const remaining = item.maxUses === null ? "Ilimitado" : Math.max(item.maxUses - item.usedCount, 0).toString();
            return (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.code}</span>
                  <span>{item.customPrice !== null && item.customPrice !== undefined ? `Precio fijo: $${item.customPrice}${item.discountPercent > 0 ? ` (${item.discountPercent}% desc)` : ""}` : `${item.discountPercent}% desc`}</span>
                  {item.durationDays ? <span className="rounded-full bg-cyan-50 px-2 py-0.5 font-medium text-cyan-800">{item.durationDays} días</span> : null}
                  <span>Usos: {item.usedCount}{item.maxUses !== null ? `/${item.maxUses}` : ""}</span>
                  <span>Disponibles: {remaining}</span>
                  <span>Vence: {item.expiresAt ? new Date(item.expiresAt).toLocaleString("es-AR") : "Sin vencimiento"}</span>
                  <span className={`rounded-full px-2 py-0.5 ${(item.scope ?? "all") === "partners" ? "bg-cyan-100 text-cyan-700" : "bg-white text-slate-600"}`}>
                    {(item.scope ?? "all") === "partners" ? "Solo partners" : "Todas las personas"}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 ${item.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{item.isActive ? "Activo" : "Inactivo"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => editPromoCode(item)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100">Editar</button>
                  <button type="button" onClick={() => { void deletePromoCode(item.id); }} className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-rose-700 hover:bg-rose-50">Eliminar</button>
                </div>
              </div>
            );
          }) : (
            <div className="rounded-xl border border-slate-100 p-3 text-xs text-slate-500">Aún no hay códigos promocionales.</div>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Pagos y cobros de planes</p>
            <p className="text-xs text-slate-500">Registro interno de cada intento y pago asociado a publicaciones destacadas de 120 dias.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{visibleTravelServicePayments.length} registros</span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            { key: "featured120", label: "Movimientos de pago", count: paymentCounts.featured120 },
            { key: "paid", label: "Pagos aceptados", count: paymentCounts.paid },
            { key: "pending", label: "Pagos pendientes", count: paymentCounts.pending },
            { key: "rejected", label: "Pagos rechazados/cancelados", count: paymentCounts.rejected },
            { key: "refunded", label: "Reembolsos", count: paymentCounts.refunded },
          ].map((item) => (
            <button
              key={`payment-tab-${item.key}`}
              type="button"
              onClick={() => setPaymentSectionTab(item.key as typeof paymentSectionTab)}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                paymentSectionTab === item.key
                  ? "border-[#00A9C6] bg-cyan-50 text-slate-950 shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white"
              }`}
            >
              <span className="font-semibold">{item.label}:</span> {item.count}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <input
            value={paymentSearch}
            onChange={(event) => setPaymentSearch(event.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:ring-2 focus:ring-indigo-200"
            placeholder="Buscar usuario por nombre o email..."
          />
        </div>
        <div className="mt-4">
          {selectedPaymentSection ? [selectedPaymentSection].map((section) => (
            <div key={`payment-section-${section.key}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-slate-900">{section.title}</div>
                <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-700">{section.items.length}</span>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {section.items.length ? section.items.map((group) => {
                  const latest = group.items[0];
                  const paidCount = group.items.filter((item) => item.status === "paid").length;
                  const pendingCount = group.items.filter((item) => item.status === "pending" || item.status === "processing").length;
                  const cancelledCount = group.items.filter((item) => item.status === "failed" || item.status === "cancelled").length;
                  return (
                    <div key={`${section.key}-${group.email}`} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs text-slate-700">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">{group.label}</div>
                          <div className="truncate text-slate-500">{group.email}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetailPaymentEmail(group.email)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
                        >
                          Detalle
                        </button>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="rounded-full bg-slate-100 px-2 py-1">Movimientos de pago: {group.items.length}</span>
                        <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">Pagos aceptados: {paidCount}</span>
                        <span className="rounded-full bg-sky-50 px-2 py-1 text-sky-700">Pagos pendientes: {pendingCount}</span>
                        <span className="rounded-full bg-rose-50 px-2 py-1 text-rose-700">Pagos cancelados/rechazados: {cancelledCount}</span>
                      </div>
                      {latest ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div><span className="font-semibold text-slate-800">Último plan:</span> {latest.planType === "featured_monthly" ? "Plan mensual" : (latest.requestedPlan || (latest.planType === "featured_120d" ? "Destacado 120 días" : latest.planType || "Destacado"))}</div>
                          <div><span className="font-semibold text-slate-800">Último estado:</span> {latest.provider === "promo_code" || Number(latest.amount) === 0 ? "Aceptado (Cupón 100%)" : paymentStatusLabel(latest.status)}</div>
                          <div><span className="font-semibold text-slate-800">Último monto:</span> {latest.provider === "promo_code" || Number(latest.amount) === 0 ? "USD 0 (Cupón 100%)" : `${latest.currency || "-"} ${latest.amount ?? "-"}`}</div>
                          <div><span className="font-semibold text-slate-800">Último movimiento:</span> {latest.createdAt ? new Date(latest.createdAt).toLocaleString("es-AR") : "-"}</div>
                        </div>
                      ) : null}
                    </div>
                  );
                }) : (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500">Sin registros en esta sección.</div>
                )}
              </div>
            </div>
          )) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
              Sin registros para mostrar.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
            <button type="button" onClick={() => setUserTab("oferentes")} className={`rounded-md px-3 py-1.5 font-medium ${userTab === "oferentes" ? "bg-white shadow" : "text-slate-500"}`}>Oferentes</button>
            <button type="button" onClick={() => setUserTab("demandantes")} className={`rounded-md px-3 py-1.5 font-medium ${userTab === "demandantes" ? "bg-white shadow" : "text-slate-500"}`}>Demandantes</button>
          </div>
          <input
            value={userSearch}
            onChange={(event) => setUserSearch(event.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:ring-2 focus:ring-indigo-200 sm:w-72"
            placeholder="Buscar por nombre o email..."
          />
        </div>

        <div className="space-y-3">
          {(userTab === "oferentes" ? selectedOferenteCards : selectedUsers).length ? (userTab === "oferentes" ? selectedOferenteCards : selectedUsers).map((service) => {
            const serviceExtra = parseTravelServiceExtra(service);
            const serviceStatus = serviceEffectiveStatus(service);
            const isDemandante = String(service.taxonomyType ?? "").toLowerCase() === "demandante";
            const serviceCategories = normalizeStringArray((serviceExtra.category as string[] | string | undefined) ?? service.category);
            const linkedPublications = isDemandante ? [] : publicationsByProviderEmail.get(String(service.email ?? "").toLowerCase()) ?? [];
            const totalSubmissionsByEmail = serviceSubmissionCountsByEmail.get(String(service.email ?? "").toLowerCase()) ?? 1;
            const aggregated = linkedPublications.reduce((acc, publication) => {
              const metrics = readPublicationAnalytics(publication);
              acc.views += metrics.views;
              acc.leads += metrics.leads;
              acc.favorites += metrics.favorites;
              acc.shares += metrics.shares;
              return acc;
            }, { views: 0, leads: 0, favorites: 0, shares: 0 });
            return (
            <article key={service.id} className="rounded-2xl border border-slate-100 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{service.taxonomyType}</span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">{serviceStatus}</span>
                    {!isDemandante ? normalizeStringArray(service.typeProfile).map((item) => <span key={item} className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">{item}</span>) : null}
                  </div>
                  {isDemandante ? (
                    <div className="mt-2 space-y-1 text-xs text-slate-600">
                      <p className="text-sm font-semibold text-slate-900">{service.email || "Sin email"}</p>
                      <p><b>Categoría:</b> {serviceCategories.join(", ") || "-"}</p>
                      <p><b>Pasaporte:</b> {service.country || "-"} <b className="ml-2">Destino:</b> {service.destinationCountry || "-"}</p>
                      <p><b>Busca:</b> {String(serviceExtra.whatSearching ?? "") || "-"}</p>
                      <p><b>Dudas/preocupación:</b> {String(serviceExtra.whatStop ?? "") || "-"}</p>
                    </div>
                  ) : (
                    <>
                      <p className="mt-2 text-sm font-semibold text-slate-900">{firstOferenteDisplayNameByEmail.get(providerRootEmail(service) || `service:${service.id}`) ?? providerDisplayName(service)}</p>
                      <p className="mt-1 text-xs text-slate-500">{service.email}</p>
                      <p className="mt-2 text-xs text-slate-600"><b>Este email envió:</b> {totalSubmissionsByEmail} solicitud(es)</p>
                      {totalSubmissionsByEmail > 1 ? (
                        <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">⚠️ Múltiples publicaciones ({totalSubmissionsByEmail}):</span>
                            <button type="button" onClick={() => setDetailTravelService(service)} className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 shadow-sm">
                              Ver todas en Detalle
                            </button>
                          </div>
                          <p className="mt-1 text-[11px] text-amber-800 leading-relaxed">
                            Este usuario cargó varias publicaciones. Revisa abajo el título de cada publicación antes de aprobar o rechazar.
                          </p>
                        </div>
                      ) : null}
                      {(() => {
                        const rootEmail = providerRootEmail(service) || String(service.email ?? "").toLowerCase();
                        const allUserServices = travelServices.filter((s) => (providerRootEmail(s) || String(s.email ?? "").toLowerCase()) === rootEmail);
                        if (!allUserServices.length) return null;
                        return (
                          <div className="mt-2.5 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                            <p className="font-bold text-slate-700 text-[11px] uppercase tracking-wide">
                              Solicitudes cargadas ({allUserServices.length}):
                            </p>
                            {allUserServices.map((subService) => {
                              const subExtra = parseTravelServiceExtra(subService);
                              const subStatus = serviceEffectiveStatus(subService);
                              const subTitle = String(subExtra.publicationTitle ?? "").trim() || "Sin título propuesto";
                              const subPlan = normalizeProviderPlanLabel(subExtra.requestedPlan ?? subExtra.publicationPlan);
                              const isCurrentActiveCard = subService.id === service.id;
                              const isPending = isReviewableTravelService(subService, subExtra);
                              return (
                                <div key={`user-sub-${subService.id}`} className={`rounded-xl border p-2.5 transition ${isCurrentActiveCard ? "border-[#00A9C6] bg-white shadow-sm" : "border-slate-200 bg-white"}`}>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-bold text-slate-900 text-xs">📌 "{subTitle}"</span>
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">{subPlan}</span>
                                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${subStatus === "aprobado" ? "bg-emerald-100 text-emerald-800" : subStatus === "rechazado" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>
                                          {subStatus}
                                        </span>
                                      </div>
                                      <div className="mt-1 text-[11px] text-slate-500">
                                        ID: {subService.id.slice(0, 8)}... | Solicitud: {providerRequestKindDisplayLabel(subExtra.requestKind)} | Fecha: {subService.createdAt ? new Date(subService.createdAt).toLocaleDateString("es-AR") : "-"}
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <button type="button" onClick={() => setDetailTravelService(subService)} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                                        Inspeccionar
                                      </button>
                                      {isPending ? (
                                        <>
                                          <button type="button" onClick={() => updateTravelServiceStatus(subService.id, "aprobado")} className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100" title={`Aprobar "${subTitle}"`}>
                                            Aprobar
                                          </button>
                                          <button type="button" onClick={() => updateTravelServiceStatus(subService.id, "rechazado")} className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100" title={`Rechazar "${subTitle}"`}>
                                            Rechazar
                                          </button>
                                          <button type="button" onClick={() => updateTravelServiceStatus(subService.id, "falta info")} className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100" title={`Pedir info para "${subTitle}"`}>
                                            Falta info
                                          </button>
                                        </>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                      <div className="mt-2 text-xs text-slate-600">
                        <b>Tiene {linkedPublications.length} publicación(es) activa(s)</b>
                        {linkedPublications.length ? (
                          <div className="mt-1 space-y-1">
                            {linkedPublications.slice(0, 3).map((publication) => (
                              <div key={`${service.id}-${publication.id}`}>
                                [{normalizeVisibleText(linkedPublicationPlanLabel(publication))}] {normalizeVisibleText(publication.title || "Sin título")} — {normalizeVisibleText(publication.publisherName || "Sin oferente")}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5">Visitas: {aggregated.views}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5">Leads: {aggregated.leads}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5">Favoritos: {aggregated.favorites}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5">Compartidos: {aggregated.shares}</span>
                      </div>
                      {String(serviceExtra.monthlySubscriptionStatus ?? "").trim().toLowerCase() === "cancelled" ? (
                        <p className="mt-2 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-xs text-violet-900">
                          <b>Suscripción mensual cancelada:</b> la publicación vinculada sigue activa hasta su vencimiento actual y luego queda pausada si no se reactiva.
                        </p>
                      ) : null}
                      {String(serviceExtra.statusReason ?? "").trim() ? (
                        <p className="mt-2 text-xs text-slate-600">
                          <b>Motivo estado:</b> {String(serviceExtra.statusReason)}
                        </p>
                      ) : null}
                      {serviceExtra.statusUpdatedAt ? (
                        <p className="mt-1 text-xs text-slate-600">
                          <b>Estado actualizado:</b> {new Date(String(serviceExtra.statusUpdatedAt)).toLocaleString("es-AR")}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button type="button" onClick={() => setDetailTravelService(service)} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Detalle</button>
                  {isReviewableTravelService(service, serviceExtra) ? (
                    <>
                      <button type="button" onClick={() => updateTravelServiceStatus(service.id, "aprobado")} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Aprobado</button>
                      <button type="button" onClick={() => updateTravelServiceStatus(service.id, "rechazado")} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Rechazado</button>
                      <button type="button" onClick={() => updateTravelServiceStatus(service.id, "falta info")} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Falta info</button>
                    </>
                  ) : null}
                  <button type="button" onClick={() => deleteTravelService(service.id)} className="rounded-lg border border-rose-200 px-3 py-1.5 text-rose-700 hover:bg-rose-50">Eliminar</button>
                </div>
              </div>
            </article>
          )}) : (
            <div className="rounded-xl border border-slate-100 p-4 text-sm text-slate-500">No hay usuarios para mostrar.</div>
          )}
        </div>
      </div>
    </section>
  );

  const openNewPublicationEditor = () => {
    router.push(`${basePath}/publicaciones/nueva`);
  };

  const publicationTypeLabel = (item: Publication) => (item.primaryGroupKey === "prestacion" ? "Prestación" : "Publicación");
  const publicationTypeColors = (item: Publication) =>
    item.primaryGroupKey === "prestacion"
      ? "bg-teal-100 text-teal-700 border-teal-200"
      : "bg-indigo-100 text-indigo-700 border-indigo-200";
  const publicationLanguages = (item: Publication) => {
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
  };

  const isFeaturedPublication = (p: Publication | null | undefined): boolean => {
    if (!p) return false;
    if (p.featured === true || (p as any).featured === "true" || (p as any).featured === 1 || (p as any).featured === "1") return true;
    const f = (p.fields as any)?.featured;
    if (f === true || f === "true" || f === 1 || f === "1") return true;
    const plan = String((p.fields as any)?.publicationPlan ?? (p as any).publicationPlan ?? "").toLowerCase();
    if (plan.includes("featured") || plan.includes("destacad")) return true;
    return false;
  };

  const isPartnerPublication = (p: Publication | null | undefined): boolean => {
    if (!p) return false;
    const partnerVal = (p.fields as any)?.partner ?? (p as any)?.partner;
    if (partnerVal === true || partnerVal === "true" || partnerVal === 1 || partnerVal === "1") return true;
    const partnerStatus = String((p.fields as any)?.partnerStatus ?? (p as any)?.partnerStatus ?? "").toLowerCase();
    if (partnerStatus === "approved" || partnerStatus === "active" || partnerStatus === "partner") return true;
    return false;
  };

  const availablePublicationCountries = useMemo(() => {
    const counts = new Map<string, number>();
    publications.forEach((p) => {
      if (!isOfferPublication(p)) return;
      const c = String(p.country ?? "").trim();
      if (c) {
        counts.set(c, (counts.get(c) ?? 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => a.country.localeCompare(b.country, "es", { sensitivity: "base" }));
  }, [publications]);

  const primaryCategories = useMemo(() => {
    const seen = new Set<string>();
    return categories.filter((c) => {
      const desc = String(c.description || "").trim();
      if (!desc || seen.has(desc.toLowerCase())) return false;
      const isPrimary = Boolean(c.isPrimaryCategory || c.visibleInCard);
      if (isPrimary) {
        seen.add(desc.toLowerCase());
        return true;
      }
      return false;
    });
  }, [categories]);

  const otherCategories = useMemo(() => {
    const seen = new Set<string>();
    primaryCategories.forEach((c) => seen.add(String(c.description || "").trim().toLowerCase()));
    return categories.filter((c) => {
      const desc = String(c.description || "").trim();
      if (!desc || seen.has(desc.toLowerCase())) return false;
      seen.add(desc.toLowerCase());
      return true;
    });
  }, [categories, primaryCategories]);

  const getCategoryPubCount = useCallback((catName: string) => {
    const target = catName.toLowerCase().trim();
    return publications.filter((p) => {
      if (!isOfferPublication(p)) return false;
      if (String(p.category ?? "").trim().toLowerCase() === target) return true;
      if (String(p.subcategory ?? "").trim().toLowerCase() === target) return true;
      if (Array.isArray(p.filterOptions)) {
        if (
          p.filterOptions.some(
            (fo: any) =>
              String(fo?.filterOption?.label ?? "").trim().toLowerCase() === target ||
              String(fo?.filterOption?.value ?? "").trim().toLowerCase() === target
          )
        )
          return true;
      }
      const fields = p.fields as any;
      if (fields && typeof fields === "object") {
        if (String(fields.category ?? "").trim().toLowerCase() === target) return true;
        if (String(fields.subcategory ?? "").trim().toLowerCase() === target) return true;
      }
      return false;
    }).length;
  }, [publications]);

  const handleTranslateSinglePublication = useCallback(async (pub: Publication) => {
    if (translatingPubId) return;
    setTranslatingPubId(pub.id);
    try {
      const fieldsToTranslate: TranslatablePublicationFields = {
        title: pub.title,
        titleI18n: pub.titleI18n as any,
        description: pub.description,
        descriptionI18n: pub.descriptionI18n as any,
        category: pub.category,
        categoryI18n: pub.categoryI18n as any,
        subcategory: pub.subcategory,
        subcategoryI18n: pub.subcategoryI18n as any,
        publisherName: pub.publisherName,
        providerInfoI18n: (pub.fields as any)?.providerInfoI18n,
        extraDescriptions: (pub.fields as any)?.extraDescriptions,
        socialLinksDetailed: (pub.fields as any)?.socialLinksDetailed,
      };

      const translated = await ensurePublicationTranslations(fieldsToTranslate, {
        force: true,
      });

      const res = await api<{ ok?: boolean; error?: string }>("/api/admin/publications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: pub.id,
          status: pub.status || "active",
          titleI18n: translated.titleI18n,
          descriptionI18n: translated.descriptionI18n,
          categoryI18n: translated.categoryI18n,
          subcategoryI18n: translated.subcategoryI18n,
          fields: {
            ...(typeof pub.fields === "object" && pub.fields ? pub.fields : {}),
            providerInfoI18n: translated.providerInfoI18n,
            extraDescriptions: translated.extraDescriptions,
            socialLinksDetailed: translated.socialLinksDetailed,
          },
          languages: ["es", "en", "pt", "it"],
        }),
      });

      if (res?.ok) {
        setPublications((prev) =>
          prev.map((item) => {
            if (item.id !== pub.id) return item;
            return {
              ...item,
              titleI18n: translated.titleI18n as Record<string, string>,
              descriptionI18n: translated.descriptionI18n as Record<string, string>,
              categoryI18n: translated.categoryI18n as Record<string, string>,
              subcategoryI18n: translated.subcategoryI18n as Record<string, string>,
              fields: {
                ...(typeof item.fields === "object" && item.fields ? item.fields : {}),
                providerInfoI18n: translated.providerInfoI18n,
                extraDescriptions: translated.extraDescriptions,
                socialLinksDetailed: translated.socialLinksDetailed,
              },
              languages: ["es", "en", "pt", "it"] as any,
            };
          })
        );
      } else {
        alert(res?.error || "Error al guardar la traducción de la publicación");
      }
    } catch (err: any) {
      console.error("Error translating publication:", err);
      alert(err?.message || "Error al traducir la publicación con IA");
    } finally {
      setTranslatingPubId(null);
    }
  }, [translatingPubId]);

  const baseFilteredByCountry = useMemo(() => {
    return publications.filter((p) => {
      if (!isOfferPublication(p)) return false;
      if (publicationCountryFilter === "todos") return true;
      const itemCountry = String(p.country ?? "").trim().toLowerCase();
      const targetCountry = publicationCountryFilter.toLowerCase().trim();
      if (itemCountry === targetCountry) return true;
      const hqs = Array.isArray((p.fields as any)?.headquarterLocations) ? (p.fields as any).headquarterLocations : [];
      return hqs.some((hq: any) => String(hq.country ?? "").trim().toLowerCase() === targetCountry);
    });
  }, [publications, publicationCountryFilter]);

  const typeFilterCounts = useMemo(() => {
    let pub = 0;
    let prest = 0;
    const targetCountry = publicationCountryFilter.toLowerCase().trim();
    const targetCat = publicationCategoryFilter.toLowerCase().trim();
    publications.forEach((item) => {
      if (isHomeHowPublication(item)) return;
      if (publicationCountryFilter !== "todos") {
        const itemCountry = String(item.country ?? "").trim().toLowerCase();
        const hqs = Array.isArray((item.fields as any)?.headquarterLocations) ? (item.fields as any).headquarterLocations : [];
        const matchesCountry =
          itemCountry === targetCountry ||
          hqs.some((hq: any) => String(hq.country ?? "").trim().toLowerCase() === targetCountry);
        if (!matchesCountry) return;
      }
      if (publicationCategoryFilter !== "todas") {
        const matchesCategory =
          String(item.category ?? "").trim().toLowerCase() === targetCat ||
          String(item.subcategory ?? "").trim().toLowerCase() === targetCat ||
          (Array.isArray(item.filterOptions) &&
            item.filterOptions.some(
              (fo: any) =>
                String(fo?.filterOption?.label ?? "").trim().toLowerCase() === targetCat ||
                String(fo?.filterOption?.value ?? "").trim().toLowerCase() === targetCat
            )) ||
          (item.fields && typeof item.fields === "object" &&
            (String((item.fields as any).category ?? "").trim().toLowerCase() === targetCat ||
             String((item.fields as any).subcategory ?? "").trim().toLowerCase() === targetCat));
        if (!matchesCategory) return;
      }
      if (isPrestacionRecord(item)) prest++;
      else pub++;
    });
    return { all: pub, pub, prest };
  }, [publications, publicationCountryFilter, publicationCategoryFilter]);

  const isPublicationExpired = (item: Publication) => {
    if (!item.expiration) return false;
    const expTime = new Date(item.expiration).getTime();
    return !Number.isNaN(expTime) && expTime < Date.now();
  };

  const statusFilterCounts = useMemo(() => {
    const counts = { todos: 0, active: 0, draft: 0, paused: 0, hidden: 0, expired: 0 };
    publications.forEach((item) => {
      if (publicationTypeFilter === "prestacion") {
        if (isHomeHowPublication(item) || !isPrestacionRecord(item)) return;
      } else {
        if (!isOfferPublication(item)) return;
      }
      counts.todos += 1;
      const st = String(item.status ?? "").toLowerCase().trim();
      const expired = isPublicationExpired(item);
      if (expired) counts.expired += 1;
      if (st === "active" && !expired) counts.active += 1;
      else if (st === "draft") counts.draft += 1;
      else if (st === "paused") counts.paused += 1;
      else if (st === "hidden") counts.hidden += 1;
    });
    return counts;
  }, [publications, publicationTypeFilter]);

  const filteredPublications = publications
    .filter((item) => {
      if (isHomeHowPublication(item)) return false;
      const itemStatus = String(item.status ?? "").toLowerCase().trim();
      const itemExpired = isPublicationExpired(item);
      const matchesStatus =
        publicationStatusFilter === "todos"
          ? true
          : publicationStatusFilter === "expired"
            ? itemExpired
            : publicationStatusFilter === "active"
              ? itemStatus === "active" && !itemExpired
              : itemStatus === publicationStatusFilter;
      if (!matchesStatus) return false;
      const query = publicationSearch.toLowerCase().trim();
      const pubCode = formatPublicationCode(item);
      const matchesSearch = !query || [
        pubCode,
        item.codeNumber != null ? String(item.codeNumber) : null,
        item.title,
        item.id,
        item.publisherName,
        item.category,
        item.subcategory,
        item.city,
        item.country,
        item.titleI18n?.es,
        item.titleI18n?.en,
        item.titleI18n?.pt,
        item.titleI18n?.it,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesType =
        publicationTypeFilter === "prestacion"
          ? isPrestacionRecord(item)
          : !isPrestacionRecord(item);

      const isFeatured = isFeaturedPublication(item);
      const isPartner = isPartnerPublication(item);
      const matchesFeature =
        publicationFeatureFilter === "todas"
          || (publicationFeatureFilter === "destacadas" && isFeatured)
          || (publicationFeatureFilter === "partner" && isPartner);

      const itemCountry = String(item.country ?? "").trim().toLowerCase();
      const targetCountry = publicationCountryFilter.toLowerCase().trim();
      const matchesCountry =
        publicationCountryFilter === "todos"
          || itemCountry === targetCountry
          || (Array.isArray((item.fields as any)?.headquarterLocations) &&
              (item.fields as any).headquarterLocations.some(
                (hq: any) => String(hq.country ?? "").trim().toLowerCase() === targetCountry
              ));

      const matchesCategory = (() => {
        if (publicationCategoryFilter === "todas") return true;
        const targetCat = publicationCategoryFilter.toLowerCase().trim();
        if (String(item.category ?? "").trim().toLowerCase() === targetCat) return true;
        if (String(item.subcategory ?? "").trim().toLowerCase() === targetCat) return true;
        if (Array.isArray(item.filterOptions)) {
          if (
            item.filterOptions.some(
              (fo: any) =>
                String(fo?.filterOption?.label ?? "").trim().toLowerCase() === targetCat ||
                String(fo?.filterOption?.value ?? "").trim().toLowerCase() === targetCat
            )
          )
            return true;
        }
        const fields = item.fields as any;
        if (fields && typeof fields === "object") {
          if (String(fields.category ?? "").trim().toLowerCase() === targetCat) return true;
          if (String(fields.subcategory ?? "").trim().toLowerCase() === targetCat) return true;
        }
        return false;
      })();

      return matchesSearch && matchesType && matchesFeature && matchesCountry && matchesCategory;
    })
    .sort((a, b) => {
      // Ordenar estrictamente desde la publicación más reciente creada hasta la más antigua
      const getCreatedTime = (item: Publication) => {
        if (item.createdAt) {
          const t = new Date(item.createdAt).getTime();
          if (!Number.isNaN(t) && t > 0) return t;
        }
        if ((item as any).updatedAt) {
          const t = new Date((item as any).updatedAt).getTime();
          if (!Number.isNaN(t) && t > 0) return t;
        }
        return 0;
      };
      const timeDiff = getCreatedTime(b) - getCreatedTime(a);
      if (timeDiff !== 0) return timeDiff;
      return String(b.id || "").localeCompare(String(a.id || ""));
    });

  const totalPublicationPages = Math.max(1, Math.ceil(filteredPublications.length / PUBLICATIONS_PER_PAGE));
  const safePublicationPage = Math.min(Math.max(1, publicationCurrentPage), totalPublicationPages);
  const paginatedPublications = filteredPublications.slice(
    (safePublicationPage - 1) * PUBLICATIONS_PER_PAGE,
    safePublicationPage * PUBLICATIONS_PER_PAGE
  );
  const filteredReports = complaintReports.filter((item) => {
    const query = publicationSearch.toLowerCase().trim();
    if (!query) return true;
    const reportedPub = publicationsById.get(String(item.publicationId ?? ""));
    return [
      reportedPub ? formatPublicationCode(reportedPub) : null,
      item.publicationId,
      item.publicationTitle,
      item.fullName,
      item.email,
      item.contact,
      item.details,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
  const filteredFeedbackReports = feedbackReports.filter((item) => {
    const query = feedbackSearch.toLowerCase().trim();
    if (!query) return true;
    return [item.fullName, item.email, item.details, item.createdAt]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
  const selectedFeedback =
    filteredFeedbackReports.find((item) => item.id === selectedFeedbackId) ??
    filteredFeedbackReports[0] ??
    null;

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <div className="animate-pulse space-y-3">
          <div className="h-6 w-48 rounded bg-slate-100" />
          <div className="h-10 rounded bg-slate-100" />
          <div className="h-10 rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  return (
    <div ref={adminRootRef} className="min-w-0 space-y-4 sm:space-y-6">
      {isPanelSection ? (
      <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard
          label="Usuarios Oferentes"
          total={uniqueUserOferentes.length}
          active={activeUserOferentes}
          monthly={monthlyUserOferentes}
          activeMonthly={monthlyActiveUserOferentes}
          tone="blue"
        />
        <DashboardStatCard
          label="Usuarios Demandantes"
          total={userDemandantes.length}
          active={activeUserDemandantes}
          monthly={monthlyUserDemandantes}
          activeMonthly={monthlyActiveUserDemandantes}
          tone="violet"
        />
        <DashboardStatCard
          label="Publicaciones Activas"
          total={activePublications.length}
          active={activePublications.length}
          monthly={monthlyActivePublications}
          activeMonthly={monthlyActivePublications}
          tone="emerald"
        />
        <div className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-rose-100 p-5 text-rose-700 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-500" />
            <span className="text-xs font-semibold uppercase tracking-widest opacity-70">Reportes / Denuncias</span>
          </div>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <p className="text-4xl font-bold tracking-tight">{complaintReports.length.toLocaleString()}</p>
              <p className="text-xs opacity-70">en el mes</p>
            </div>
            <div className="text-right">
              <p className="text-xl font-semibold">{new Set(complaintReports.map((report) => report.publicationId).filter(Boolean)).size.toLocaleString()}</p>
              <p className="text-xs opacity-70">usuarios afectados</p>
            </div>
          </div>
          <div className="mt-3 border-t border-rose-200 pt-2 text-xs">+ {complaintReports.length.toLocaleString()} acumulado</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <StatsChartCard title="Oferentes: activos vs inactivos" labelA="Activos" labelB="Inactivos" colorA="#6366f1" colorB="#c7d2fe" getData={oferentesData} />
        <StatsChartCard title="Demandantes: activos vs inactivos" labelA="Activos" labelB="Inactivos" colorA="#8b5cf6" colorB="#ddd6fe" getData={demandantesData} />
        <StatsChartCard title="Publicaciones: pagas vs gratis" labelA="Pagas" labelB="Gratis" colorA="#10b981" colorB="#a7f3d0" getData={publicationsData} />
        <StatsChartCard title="Denuncias por período" labelA="Denuncias" colorA="#f43f5e" getData={reportsData} single />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Total Publicaciones</p>
          <p className="mt-2 text-3xl font-bold text-slate-800">{offerPublications.length.toLocaleString()}</p>
          <p className="mt-1 text-xs text-slate-500">
            {activePublications.length.toLocaleString()} activas · {Math.max(offerPublications.length - activePublications.length, 0).toLocaleString()} no activas
            {prestacionPublications.length > 0 ? ` · +${prestacionPublications.length.toLocaleString()} prestaciones` : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-violet-100 bg-violet-50 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-500">Pagas</p>
          <p className="mt-2 text-3xl font-bold text-violet-700">{paidPublications.length.toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">Gratis</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">{freePublications.toLocaleString()}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-cyan-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <MapPinned className="h-4 w-4 text-[#00A9C6]" />
              Seleccionar los destino disponible para el registro del oferente
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Solo modifica el campo País destino que aplica tu propuesta en el registro de oferentes.
            </p>
          </div>
          {oferenteDestinationSaved ? (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              Cambios aplicado
            </span>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <input
              type="radio"
              name="oferente-destination-mode-dashboard"
              checked={oferenteDestinationMode === "all"}
              onChange={() => setOferenteDestinationMode("all")}
            />
            Habilitar todos los destinos
          </label>
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <input
              type="radio"
              name="oferente-destination-mode-dashboard"
              checked={oferenteDestinationMode === "some"}
              onChange={() => setOferenteDestinationMode("some")}
            />
            Habilitar algunos
          </label>
        </div>

        {oferenteDestinationMode === "some" ? (
          <div className="mt-4">
            <CountryMultiSelect
              label="Destinos habilitados"
              selected={oferenteDestinationCountries}
              onChange={setOferenteDestinationCountries}
              placeholder="Seleccioná uno o más países destino"
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={applyOferenteDestinationConfig}
          disabled={oferenteDestinationSaving}
          className="mt-4 rounded-xl bg-[#00A9C6] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0193ab] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {oferenteDestinationSaving ? "Aplicando..." : "Aplicar cambios"}
        </button>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-sm font-semibold text-slate-700">Categorías</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="bg-slate-50 text-slate-400 uppercase tracking-wider"><th className="text-left px-5 py-3 font-semibold">Categoría</th><th className="text-center px-3 py-3 font-semibold">Total</th><th className="text-center px-3 py-3 font-semibold">Pagas</th><th className="text-center px-3 py-3 font-semibold">Gratis</th><th className="text-center px-3 py-3 font-semibold">En país destino</th></tr></thead>
            <tbody>
              {categoryDashboardRows.blockRows.map((block) => {
                const open = expandedPanelBlocks[block.id] ?? false;
                return (
                  <Fragment key={`block-row-${block.id}`}>
                    <tr className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="px-5 py-3 text-slate-700 font-semibold">
                        <button type="button" onClick={() => setExpandedPanelBlocks((prev) => ({ ...prev, [block.id]: !open }))} className="inline-flex items-center gap-2">
                          <span className="text-[#00A9C6]">{open ? "?" : "?"}</span>
                          <span>{block.name}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-center text-slate-700">{block.total}</td>
                      <td className="px-3 py-3 text-center"><span className="rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-700">{block.paid}</span></td>
                      <td className="px-3 py-3 text-center"><span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700">{block.free}</span></td>
                      <td className="px-3 py-3 text-center text-slate-500">{block.destination}</td>
                    </tr>
                    {open
                      ? block.roots.map((root) => (
                          <Fragment key={`root-${root.id}`}>
                            <tr className="border-t border-slate-50 bg-slate-50/60">
                              <td className="px-5 py-2 pl-10 text-slate-700">{root.name}</td>
                              <td className="px-3 py-2 text-center text-slate-600">{root.total}</td>
                              <td className="px-3 py-2 text-center text-violet-700">{root.paid}</td>
                              <td className="px-3 py-2 text-center text-emerald-700">{root.free}</td>
                              <td className="px-3 py-2 text-center text-slate-500">{root.destination}</td>
                            </tr>
                            {root.children.map((child) => (
                              <tr key={`child-${child.id}`} className="border-t border-slate-50 bg-white">
                                <td className="px-5 py-2 pl-16 text-slate-500"><span className="mr-1 text-slate-300">-</span>{child.name}</td>
                                <td className="px-3 py-2 text-center text-slate-500">{child.total}</td>
                                <td className="px-3 py-2 text-center text-violet-600">{child.paid}</td>
                                <td className="px-3 py-2 text-center text-emerald-600">{child.free}</td>
                                <td className="px-3 py-2 text-center text-slate-400">{child.destination}</td>
                              </tr>
                            ))}
                          </Fragment>
                        ))
                      : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-700">Países destino (demandantes)</h3>
            <input value={destinationCountrySearch} onChange={(event) => setDestinationCountrySearch(event.target.value)} placeholder="Buscar país..." className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-200" />
            <p className="mt-1 text-[11px] text-slate-400">Sin búsqueda: top 10 países con más demandantes.</p>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="bg-slate-50 text-slate-400 uppercase tracking-wider"><th className="text-left px-4 py-3 font-semibold">País</th><th className="text-center px-3 py-3 font-semibold">Total</th><th className="text-center px-3 py-3 font-semibold">Pagas</th><th className="text-center px-3 py-3 font-semibold">Gratis</th><th className="text-center px-3 py-3 font-semibold">Visitas</th></tr></thead><tbody>{visibleDestinationRows.map((row) => (<tr key={row.country} className="border-t border-slate-50 hover:bg-slate-50"><td className="px-4 py-3 font-medium text-slate-700">{row.country}</td><td className="px-3 py-3 text-center text-slate-600">{row.total}</td><td className="px-3 py-3 text-center font-semibold text-violet-600">{row.paid}</td><td className="px-3 py-3 text-center font-semibold text-emerald-600">{row.free}</td><td className="px-3 py-3 text-center font-semibold text-blue-600">{row.visits}</td></tr>))}</tbody></table></div>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-700">Países origen (oferentes)</h3>
            <input value={originCountrySearch} onChange={(event) => setOriginCountrySearch(event.target.value)} placeholder="Buscar país..." className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-200" />
            <p className="mt-1 text-[11px] text-slate-400">Sin búsqueda: top 10 países con más oferentes.</p>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="bg-slate-50 text-slate-400 uppercase tracking-wider"><th className="text-left px-4 py-3 font-semibold">País</th><th className="text-center px-3 py-3 font-semibold">Pubs.</th><th className="text-center px-3 py-3 font-semibold">Pagas</th><th className="text-center px-3 py-3 font-semibold">Gratis</th><th className="text-center px-3 py-3 font-semibold">Cats.</th><th className="text-center px-3 py-3 font-semibold">Destinos</th></tr></thead><tbody>{visibleOriginRows.map((row) => (<tr key={row.country} className="border-t border-slate-50 hover:bg-slate-50"><td className="px-4 py-3 font-medium text-slate-700">{row.country}</td><td className="px-3 py-3 text-center text-slate-600">{row.publications}</td><td className="px-3 py-3 text-center font-semibold text-violet-600">{row.paid}</td><td className="px-3 py-3 text-center font-semibold text-emerald-600">{row.free}</td><td className="px-3 py-3 text-center text-slate-600">{row.categories}</td><td className="px-3 py-3 text-center font-semibold text-blue-600">{row.destinations}</td></tr>))}</tbody></table></div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-700">Visitas por pasaporte / país de origen</h3>
          <input value={passportCountrySearch} onChange={(event) => setPassportCountrySearch(event.target.value)} placeholder="Buscar país..." className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-200" />
          <p className="mt-1 text-[11px] text-slate-400">Sin búsqueda: top 10 países con más pasaportes seleccionados.</p>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="bg-slate-50 text-slate-400 uppercase tracking-wider"><th className="text-left px-5 py-3 font-semibold">País</th><th className="text-center px-3 py-3 font-semibold">Total</th><th className="text-center px-3 py-3 font-semibold">Prom. por día</th><th className="text-center px-3 py-3 font-semibold">Prom. por mes</th><th className="text-center px-3 py-3 font-semibold">Destinos prom.</th></tr></thead><tbody>{visiblePassportRows.map((row) => (<tr key={row.country} className="border-t border-slate-50 hover:bg-slate-50"><td className="px-5 py-3 font-medium text-slate-700">{row.country}</td><td className="px-3 py-3 text-center font-bold text-blue-600">{row.total.toLocaleString()}</td><td className="px-3 py-3 text-center text-slate-600">{row.perDay}</td><td className="px-3 py-3 text-center text-slate-600">{row.perMonth.toLocaleString()}</td><td className="px-3 py-3 text-center text-slate-500">{row.avgDestinations}</td></tr>))}</tbody></table></div>
      </div>
      </>
      ) : null}

      {isUsersSection ? usersSectionCard : null}

      {isFeedbackSection ? (
        <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
                <MessageSquareMore className="h-6 w-6 text-indigo-600" />
                Feedback
              </h2>
              <p className="mt-2 text-sm text-slate-600">Mensajes enviados desde el boton de feedback del sitio.</p>
            </div>
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-right">
              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500">Total</p>
              <p className="text-2xl font-bold text-indigo-700">{feedbackReports.length.toLocaleString()}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(260px,360px)_1fr]">
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
              <input
                value={feedbackSearch}
                onChange={(event) => setFeedbackSearch(event.target.value)}
                placeholder="Buscar por usuario, email o mensaje..."
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <div className="mt-3 max-h-[560px] space-y-2 overflow-y-auto pr-1">
                {filteredFeedbackReports.map((item) => {
                  const active = selectedFeedback?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedFeedbackId(item.id)}
                      className={`w-full rounded-2xl border p-3 text-left transition ${
                        active
                          ? "border-indigo-200 bg-white shadow-sm"
                          : "border-transparent bg-white/70 hover:border-slate-200 hover:bg-white"
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">{normalizeVisibleText(item.fullName || "Usuario sin nombre")}</div>
                      <div className="mt-1 break-all text-xs text-slate-500">{normalizeVisibleText(item.email || item.contact || "-")}</div>
                      <div className="mt-2 line-clamp-2 text-xs text-slate-500">{normalizeVisibleText(item.details || "Sin mensaje")}</div>
                      <div className="mt-2 text-[11px] font-medium text-indigo-500">
                        {item.createdAt ? new Date(item.createdAt).toLocaleString("es-AR") : ""}
                      </div>
                    </button>
                  );
                })}
                {!filteredFeedbackReports.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-4 text-sm text-slate-500">
                    No hay feedback para mostrar.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="min-h-[360px] rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
              {selectedFeedback ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Usuario</p>
                      <h3 className="mt-1 text-xl font-semibold text-slate-900">{normalizeVisibleText(selectedFeedback.fullName || "Usuario sin nombre")}</h3>
                      <p className="mt-1 break-all text-sm text-slate-500">{normalizeVisibleText(selectedFeedback.email || selectedFeedback.contact || "-")}</p>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-600">
                      {selectedFeedback.createdAt ? new Date(selectedFeedback.createdAt).toLocaleString("es-AR") : "Sin fecha"}
                    </span>
                  </div>

                  {selectedFeedback.publicationTitle && selectedFeedback.publicationTitle !== "Feedback general" && (
                    <div className="border-b border-slate-100 pb-4">
                      <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Pantalla de origen</p>
                      <p className="mt-1 break-all text-sm font-medium text-indigo-600">
                        <a href={selectedFeedback.publicationTitle} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {selectedFeedback.publicationTitle}
                        </a>
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Mensaje</p>
                    <div className="mt-2 whitespace-pre-wrap rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                      {normalizeVisibleText(selectedFeedback.details || "Sin mensaje")}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex h-full min-h-[300px] items-center justify-center rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
                  Selecciona un usuario para ver el mensaje.
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {isConfigSection ? (
        <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
          <h2 className="text-2xl font-semibold text-slate-900">Configuración</h2>
          <p className="mt-2 text-sm text-slate-600">Esta sección replica la navegación del panel de control. Aquí podés seguir centralizando ajustes del admin.</p>
        </section>
      ) : null}

      {isContactSection ? (
        <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
          <h2 className="text-2xl font-semibold text-slate-900">Contacto / Sugerencias</h2>
          <p className="mt-2 text-sm text-slate-600">Canal para sugerencias internas y contacto del equipo administrativo.</p>
        </section>
      ) : null}

      {isHowWorksSection ? (
        <section className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-2xl font-semibold text-slate-900">Cómo funciona</h2>
          <p className="mt-2 text-sm text-slate-600">Armá aquí los pasos que se publican en la Home.</p>
          <div className="mt-3">{renderLangTabs(pLang, setEditingLang)}</div>
          <div className="mt-4 space-y-3">
            <input value={getLangEditValue(homeHowTitleI18n, pLang, pLang === "es" ? homeHowTitle : "")} onChange={(e) => {
              const next = e.target.value;
              if (pLang === "es") setHomeHowTitle(next);
              setHomeHowTitleI18n((prev) => setLangText(homeHowTitle, prev, pLang, next));
            }} className="h-10 w-full rounded-xl border border-slate-200 px-3" placeholder={`Título de la sección (${pLang.toUpperCase()})`} />
            {homeHowSteps.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500">No hay pasos. Presioná <b>+ Agregar paso</b>.</div> : null}
            {homeHowSteps.map((step, idx) => (
              <div key={`home-step-${idx}`} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between"><div className="text-xs font-semibold text-slate-500">Paso {idx + 1}</div><button type="button" className="text-red-500 text-xs" onClick={() => removeHomeHowStep(idx)}>Quitar paso</button></div>
                <input value={getLangEditValue(step.titleI18n, pLang)} onChange={(e) => setHomeHowSteps((prev) => prev.map((it, i) => i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title ?? "", it.titleI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Título del paso" />
                <RichTextEditor value={getLangEditValue(step.subtitleI18n, pLang)} onChange={(next) => setHomeHowSteps((prev) => prev.map((it, i) => i === idx ? { ...it, subtitle: pLang === "es" ? next : it.subtitle, subtitleI18n: setLangText(it.subtitle ?? "", it.subtitleI18n, pLang, next) } : it))} placeholder="Descripción" minHeightClassName="min-h-[80px]" />
                <label className="text-xs font-medium text-slate-500">Subir imagen desde tu dispositivo</label>
                <input type="file" accept={IMAGE_FILE_ACCEPT} onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; void fileToUploadAsset(file).then((asset) => setHomeHowSteps((prev) => prev.map((it, i) => i === idx ? { ...it, image: pLang === "es" ? asset.url : it.image, imageI18n: setLangText(it.image ?? "", it.imageI18n, pLang, asset.url) } : it))).catch(() => null); e.currentTarget.value = ""; }} className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]" />
                {getLangEditValue(step.imageI18n, pLang) ? <div className="text-[11px] text-emerald-700">Imagen cargada</div> : <div className="text-[11px] text-slate-400">Aún sin imagen</div>}
                <button type="button" onClick={() => setHomeHowSteps((prev) => prev.map((it, i) => i === idx ? { ...it, image: "", imageI18n: setLangText("", it.imageI18n, pLang, "") } : it))} className="h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600">Quitar imagen</button>
              </div>
            ))}
            <button type="button" onClick={() => setHomeHowSteps((prev) => [...prev, { title: "", titleI18n: { es: "" }, subtitle: "", subtitleI18n: { es: "" }, image: "", imageI18n: { es: "" } }])} className="rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm">+ Agregar paso</button>
            <button type="button" onClick={saveHomeHowWorks} disabled={homeHowSaving} className="rounded-xl bg-[#00A9C6] px-4 py-2 text-sm font-semibold text-white">{homeHowSaving ? "Guardando..." : "Guardar y publicar"}</button>
            {homeHowSaveMessage ? <div className={`text-sm font-semibold ${homeHowSaveMessage.startsWith("No") ? "text-red-600" : "text-emerald-700"}`}>{homeHowSaveMessage}</div> : null}
          </div>
        </section>
      ) : null}

      {isCategoriesSection ? (
      <div className="grid gap-8">
      {/* Categorías */}
      <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {renderLangTabs(catLang, setCatLang)}
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={openCreateBlockModal}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                Nuevo bloque
              </button>
              <button
                type="button"
                onClick={() => openCreateCategoryModal()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                Nueva categoría
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-4 sm:px-5">
              <h3 className="text-sm font-semibold text-slate-700">Árbol de bloques y categorías</h3>
              <span className="text-xs text-slate-400">{categoryBlocks.length} bloques · {categories.length} categorías</span>
            </div>

            {!categoryBlocks.length ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">No hay bloques todavía.</div>
            ) : (
              <div className="space-y-4 px-2 py-3 sm:px-4 sm:py-4">
                {categoryBlocks.map((block, blockIndex) => {
                  const rootsInBlock = rootCategoriesByBlock.get(block.id) ?? [];
                  const optionRoots = (block.options ?? [])
                    .filter((option) => !option.parentId)
                    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
                  const optionChildrenByParent = new Map<string, FilterOption[]>();
                  (block.options ?? []).forEach((option) => {
                    if (!option.parentId) return;
                    optionChildrenByParent.set(option.parentId, [
                      ...(optionChildrenByParent.get(option.parentId) ?? []),
                      option,
                    ]);
                  });
                  optionChildrenByParent.forEach((arr, key) => {
                    optionChildrenByParent.set(
                      key,
                      [...arr].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                    );
                  });
                  const isBlockOpen = expandedBlocks[block.id] ?? false;
                  const hasBlockContent = rootsInBlock.length > 0 || optionRoots.length > 0;
                  const isBlockVisibleOnCard = block.visibleInCard === true;
                  return (
                    <div key={block.id} className="rounded-2xl border border-slate-100 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-3 py-3 sm:px-4">
                        <button
                          type="button"
                          onClick={() => hasBlockContent && setExpandedBlocks((prev) => ({ ...prev, [block.id]: !isBlockOpen }))}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="flex h-5 w-5 items-center justify-center text-slate-400">
                            {hasBlockContent ? (isBlockOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : <span className="h-4 w-4" />}
                          </span>
                          <span>
                            <p className="text-sm font-semibold text-slate-900">{formatAdminBlockLabel(pickI18nText(block.labelI18n ?? null, catLang, block.label), block.taxonomyType ?? "categoria")}</p>
                            <p className="text-xs text-slate-500">Tipo de filtro: {formatAdminTaxonomyTypeLabel(block.taxonomyType ?? "categoria")}</p>{block.isPublicVisible === false ? <p className="mt-1 text-xs font-medium text-amber-600">Este bloque es invisible</p> : null}
                            {isBlockVisibleOnCard ? <p className="mt-1 text-xs font-semibold text-indigo-600">Visible en tarjeta</p> : null}
                          </span>
                        </button>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button type="button" onClick={() => moveFilterGroup(block.id, -1)} disabled={blockIndex === 0} title="Subir bloque" aria-label="Subir bloque" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"><ArrowUp className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => moveFilterGroup(block.id, 1)} disabled={blockIndex === categoryBlocks.length - 1} title="Bajar bloque" aria-label="Bajar bloque" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"><ArrowDown className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => openEditBlockModal(block)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50">Editar</button>
                          <button type="button" onClick={() => deleteFilterGroup(block.id)} disabled={block.key === "price"} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40">Eliminar</button>
                          <button type="button" onClick={() => openCreateCategoryModal("", block.id)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50">+ Categoría</button>
                        </div>
                      </div>

                      {isBlockOpen ? (() => {
                        const normalizeTreeLabel = (value: string) => normalizeBlockKey(value || "").trim();
                        const rootNames = new Set(
                          rootsInBlock.map((root) => normalizeTreeLabel(pickI18nText(root.descriptionI18n ?? null, catLang, root.description)))
                        );
                        const fallbackOptionRoots = optionRoots.filter((option) => {
                          const optionName = normalizeTreeLabel(pickI18nText(option.labelI18n ?? null, catLang, option.label));
                          return !rootNames.has(optionName);
                        });

                        if (!rootsInBlock.length && !fallbackOptionRoots.length) {
                          return <div className="px-4 py-4 text-xs text-slate-500">Sin categorías en este bloque.</div>;
                        }

                        return (
                          <div className="divide-y divide-slate-50">
                            {rootsInBlock.map((root) => {
                              const children = childrenBy.get(root.id) ?? [];
                              const rootIndex = rootsInBlock.findIndex((category) => category.id === root.id);
                              const rootName = normalizeTreeLabel(pickI18nText(root.descriptionI18n ?? null, catLang, root.description));
                              const matchingOptionRoot = optionRoots.find(
                                (option) => normalizeTreeLabel(pickI18nText(option.labelI18n ?? null, catLang, option.label)) === rootName
                              );
                              const fallbackChildren = (matchingOptionRoot ? optionChildrenByParent.get(matchingOptionRoot.id) ?? [] : []).filter(
                                (optionChild) => {
                                  const optionChildName = normalizeTreeLabel(
                                    pickI18nText(optionChild.labelI18n ?? null, catLang, optionChild.label)
                                  );
                                  return !children.some(
                                    (categoryChild) =>
                                      normalizeTreeLabel(
                                        pickI18nText(categoryChild.descriptionI18n ?? null, catLang, categoryChild.description)
                                      ) === optionChildName
                                  );
                                }
                              );
                              const isOpen = expandedCategories[root.id] ?? false;
                              const hasChildren = children.length > 0 || fallbackChildren.length > 0;

                              return (
                                <div key={root.id}>
                                  <div className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                                    <button
                                      type="button"
                                      onClick={() => hasChildren && setExpandedCategories((prev) => ({ ...prev, [root.id]: !isOpen }))}
                                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                    >
                                      <span className="flex h-5 w-5 items-center justify-center text-slate-400 hover:text-slate-600">
                                        {hasChildren ? (isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : <span className="h-4 w-4" />}
                                      </span>
                                      <span className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-slate-900">
                                          {pickI18nText(root.descriptionI18n ?? null, catLang, root.description)}
                                          {root.isPrimaryCategory ? <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">Principal</span> : null}
                                        </p>{root.isPublicVisible === false ? <p className="mt-1 text-xs font-medium text-amber-600">Esta categoría es invisible</p> : null}
                                        {getCategoryCustomTaxonomyNotice(root) ? <p className="mt-1 text-xs font-medium text-indigo-600">{getCategoryCustomTaxonomyNotice(root)}</p> : null}
                                      </span>
                                    </button>
                                    <div className="flex flex-wrap items-center justify-end gap-2">
                                      <button type="button" onClick={() => moveCategory(root.id, -1)} disabled={rootIndex === 0} title="Subir categoría" aria-label="Subir categoría" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"><ArrowUp className="h-3.5 w-3.5" /></button>
                                      <button type="button" onClick={() => moveCategory(root.id, 1)} disabled={rootIndex === rootsInBlock.length - 1} title="Bajar categoría" aria-label="Bajar categoría" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"><ArrowDown className="h-3.5 w-3.5" /></button>
                                      <button type="button" onClick={() => openCreateCategoryModal(root.id, block.id)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50">+ Sub</button>
                                      <button type="button" onClick={() => openEditCategoryModal(root)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50">Editar</button>
                                      <button type="button" onClick={() => deleteCategory(root.id)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50">Eliminar</button>
                                    </div>
                                  </div>

                                  {isOpen
                                    ? (
                                        <>
                                          {children.map((child, childIndex) => (
                                            <div key={child.id} className="group flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-14 hover:bg-slate-50">
                                              <div className="h-px w-4 bg-slate-200" />
                                              <div className="flex-1 min-w-0">
                                                <div className="text-sm font-medium text-slate-800">
                                                  {pickI18nText(child.descriptionI18n ?? null, catLang, child.description)}
                                                  {child.isPrimaryCategory ? <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">Principal</span> : null}
                                                </div>{child.isPublicVisible === false ? <div className="mt-1 text-xs font-medium text-amber-600">Esta categoría es invisible</div> : null}
                                                {getCategoryCustomTaxonomyNotice(child) ? <div className="mt-1 text-xs font-medium text-indigo-600">{getCategoryCustomTaxonomyNotice(child)}</div> : null}
                                              </div>
                                              <div className="flex flex-wrap items-center justify-end gap-2">
                                                <button type="button" onClick={() => moveCategory(child.id, -1)} disabled={childIndex === 0} title="Subir subcategoría" aria-label="Subir subcategoría" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"><ArrowUp className="h-3.5 w-3.5" /></button>
                                                <button type="button" onClick={() => moveCategory(child.id, 1)} disabled={childIndex === children.length - 1} title="Bajar subcategoría" aria-label="Bajar subcategoría" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"><ArrowDown className="h-3.5 w-3.5" /></button>
                                                <button type="button" onClick={() => openEditCategoryModal(child)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-white">Editar</button>
                                                <button type="button" onClick={() => deleteCategory(child.id)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50">Eliminar</button>
                                              </div>
                                            </div>
                                          ))}

                                          {fallbackChildren.map((optionChild) => (
                                            <div
                                              key={optionChild.id}
                                              className="group flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-14 hover:bg-slate-50"
                                            >
                                              <div className="h-px w-4 bg-slate-200" />
                                              <div className="flex-1 min-w-0">
                                                <div className="text-sm font-medium text-slate-800">
                                                  {pickI18nText(optionChild.labelI18n ?? null, catLang, optionChild.label)}
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => deleteFilterOption(optionChild.id)}
                                                className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ))}
                                        </>
                                      )
                                    : null}
                                </div>
                              );
                            })}

                            {fallbackOptionRoots.map((rootOption) => {
                              const children = optionChildrenByParent.get(rootOption.id) ?? [];
                              const optionStateKey = `option-${rootOption.id}`;
                              const isOptionOpen = expandedCategories[optionStateKey] ?? false;
                              return (
                                <div key={rootOption.id}>
                                  <div className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                                    <button
                                      type="button"
                                      onClick={() => children.length && setExpandedCategories((prev) => ({ ...prev, [optionStateKey]: !isOptionOpen }))}
                                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                    >
                                      <span className="flex h-5 w-5 items-center justify-center text-slate-400">
                                        {children.length ? (isOptionOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : <span className="h-4 w-4" />}
                                      </span>
                                      <span className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-slate-900">
                                          {pickI18nText(rootOption.labelI18n ?? null, catLang, rootOption.label)}
                                        </p>
                                      </span>
                                    </button>
                                    <div className="flex flex-wrap items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => deleteFilterOption(rootOption.id)}
                                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  </div>
                                  {isOptionOpen ? children.map((child) => (
                                    <div
                                      key={child.id}
                                      className="group flex items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-14 hover:bg-slate-50"
                                    >
                                      <div className="h-px w-4 bg-slate-200" />
                                      <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-slate-800">
                                          {pickI18nText(child.labelI18n ?? null, catLang, child.label)}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => deleteFilterOption(child.id)}
                                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  )) : null}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })() : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {showCategoryModal ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-3 py-4 sm:px-4 sm:py-8">
            <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-3 shadow-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button type="button" onClick={() => setCategoryModalMode("category")} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${categoryModalMode === "category" ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}>Categoría</button>
                  <button type="button" onClick={() => setCategoryModalMode("block")} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${categoryModalMode === "block" ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}>Bloque</button>
                </div>
                <button type="button" onClick={() => setShowCategoryModal(false)} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {categoryModalMode === "category" ? (
                <div className="space-y-4">
                  <h3 className="text-2xl font-semibold text-slate-900">{editingCategoryId ? "Editar categoría" : catParentId ? "Nueva subcategoría" : "Nueva categoría"}</h3>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Nombre (multilenguaje)</label>
                    <div className="space-y-2">
                      {LANGS.map((lang) => (
                        <div key={lang} className="flex items-center gap-2">
                          <span className="w-6 text-xs font-bold uppercase text-slate-400">{lang}</span>
                          <input value={catI18n[lang] ?? ""} onChange={(e) => setCatI18n((prev) => ({ ...prev, [lang]: e.target.value }))} className="h-11 flex-1 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300" placeholder={`Nombre en ${lang.toUpperCase()}`} />
                        </div>
                      ))}
                    </div>
                    {catError ? <p className="mt-2 text-xs text-red-500">{catError}</p> : null}
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Bloque</label>
                    <select value={catBlockId} onChange={(e) => setCatBlockId(e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300" disabled={Boolean(catParentId)}>
                      <option value="">Seleccionar bloque</option>
                      {categoryBlocks.map((block) => (
                        <option key={block.id} value={block.id}>{formatAdminBlockLabel(pickI18nText(block.labelI18n ?? null, catLang, block.label), block.taxonomyType ?? "categoria")}</option>
                      ))}
                    </select>
                  </div>

                  {showCategoryParentSelector ? (
                    <div>
                      <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Categoría padre</label>
                      <select value={catParentId} onChange={(e) => setCatParentId(e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300">
                        <option value="">(Ninguna, categoría raíz)</option>
                        {roots
                          .filter((root) => {
                            if (!catBlockId) return true;
                            return root.blockId === catBlockId;
                          })
                          .map((root) => (
                          <option key={root.id} value={root.id}>{pickI18nText(root.descriptionI18n ?? null, catLang, root.description)}</option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Tipo de filtro</label>
                    <select value={catTaxonomyType} onChange={(e) => setCatTaxonomyType(e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300">
                      <option value="inherit">Predeterminado (hereda el tipo de filtro del padre)</option>
                      <option value="categoria">Categoría</option>
                      <option value="prestacion">Prestación</option>
                      <option value="idiomas">Idiomas</option>
                      <option value="modalidad">Modalidad</option>
                      <option value="actividad">Actividad</option>
                      <option value="tipos">Tipos</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input type="checkbox" checked={catIsPublicVisible} onChange={(e) => setCatIsPublicVisible(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-indigo-600" />
                    <span>Visible al público</span>
                  </label>
                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input type="checkbox" checked={catIsPrimaryCategory} onChange={(e) => setCatIsPrimaryCategory(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-indigo-600" />
                    <span>Esta categoría es principal (buscador de inicio)</span>
                  </label>
                  {catIsPrimaryCategory ? (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-xs font-semibold uppercase tracking-widest text-slate-500">Ícono de categoría principal (opcional)</label>
                      <input
                        value={catIconImageUrl.startsWith("data:image/") ? "" : catIconImageUrl}
                        onChange={(e) => {
                          setCatIconImageTouched(true);
                          setCatIconImageUrl(e.target.value);
                        }}
                        className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                        placeholder="URL de ícono (opcional)"
                      />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void fileToUploadAsset(file).then((asset) => {
                            setCatIconImageTouched(true);
                            setCatIconImageUrl(asset.url);
                          }).catch(() => null);
                          e.currentTarget.value = "";
                        }}
                        className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-600"
                      />
                      {catIconImageUrl ? (
                        <div className="flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={catIconImageUrl} alt="Preview ícono de categoría" className="h-16 w-16 rounded-lg border border-slate-200 object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setCatIconImageTouched(true);
                              setCatIconImageUrl("");
                            }}
                            className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Eliminar
                          </button>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-slate-500">
                        Este ícono se muestra junto al nombre en los buscadores de categorías principales.
                      </p>
                      <label className="mt-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Imagen de card principal (opcional)</label>
                      <input
                        value={catCardImageUrl.startsWith("data:image/") ? "" : catCardImageUrl}
                        onChange={(e) => {
                          setCatCardImageTouched(true);
                          setCatCardImageUrl(e.target.value);
                        }}
                        className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                        placeholder="URL de imagen para card (opcional)"
                      />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void fileToUploadAsset(file).then((asset) => {
                            setCatCardImageTouched(true);
                            setCatCardImageUrl(asset.url);
                          }).catch(() => null);
                          e.currentTarget.value = "";
                        }}
                        className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-600"
                      />
                      {catCardImageUrl ? (
                        <div className="space-y-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={catCardImageUrl} alt="Preview imagen de card principal" className="h-20 w-full rounded-lg border border-slate-200 object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setCatCardImageTouched(true);
                              setCatCardImageUrl("");
                            }}
                            className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Eliminar
                          </button>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-slate-500">
                        Esta imagen se usa como fondo en las cards del bloque &quot;Categorías con propósito&quot;.
                      </p>
                    </div>
                  ) : null}

                  {(() => {
                    const block = catBlockId ? filterGroupById.get(catBlockId) : null;
                    const isPriceBlock = block?.key === "price";
                    if (!isPriceBlock || editingCategoryId) return null;
                    return (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Rango de precio para filtros</label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            value={catPriceMin}
                            onChange={(e) => setCatPriceMin(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="Mínimo"
                            className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                          />
                          <input
                            value={catPriceMax}
                            onChange={(e) => setCatPriceMax(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="Máximo"
                            className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                          />
                        </div>
                        <div className="mt-2">
                          <select value={catPriceCurrency} onChange={(e) => setCatPriceCurrency(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm">
                            <option value="ARS">ARS</option>
                            <option value="USD">USD</option>
                            <option value="EUR">EUR</option>
                            <option value="BRL">BRL</option>
                            <option value="JPY">JPY</option>
                            <option value="GBP">GBP</option>
                          </select>
                        </div>
                        <p className="mt-2 text-xs text-slate-500">
                          Al crear la categoría, también se agregará una opción de rango de precio y la moneda al bloque &quot;price&quot;.
                        </p>
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setShowCategoryModal(false)} className="h-10 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button>
                    <button type="button" onClick={addCategory} disabled={savingCategory} className="h-10 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60">{savingCategory ? "Guardando..." : editingCategoryId ? "Actualizar categoría" : "Crear categoría"}</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className="text-2xl font-semibold text-slate-900">{editingBlockId ? "Editar título" : "Nuevo título"}</h3>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Título del bloque (multilenguaje)</label>
                    {renderLangTabs(blockLang, setBlockLang)}
                    <input value={blockLabelI18n[blockLang] ?? ""} onChange={(e) => setBlockLabelI18n((prev) => ({ ...prev, [blockLang]: e.target.value }))} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300" placeholder="Título del bloque" />
                    {blockError ? <p className="mt-2 text-xs text-red-500">{blockError}</p> : null}
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-500">Tipo de filtro</label>
                    <select value={blockTaxonomyType} onChange={(e) => setBlockTaxonomyType(e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-300">
                      <option value="categoria">Categoría</option>
                      <option value="prestacion">Prestación</option>
                      <option value="idiomas">Idiomas</option>
                      <option value="modalidad">Modalidad</option>
                      <option value="actividad">Actividad</option>
                      <option value="tipos">Tipos</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input type="checkbox" checked={blockIsPublicVisible} onChange={(e) => setBlockIsPublicVisible(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-indigo-600" />
                    <span>Visible al público</span>
                  </label>
                  <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={blockVisibleInCard}
                      onChange={(e) => setBlockVisibleInCard(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>Visible en la tarjeta (aplica al bloque completo)</span>
                  </label>
                  {!editingBlockId ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">Categorías iniciales del título</div>
                          <div className="text-xs text-slate-500">Opcional: creá categorías y subcategorías al mismo tiempo que el título.</div>
                        </div>
                        <button type="button" onClick={() => addBlockCategoryDraft("")} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">+ Nueva categoría</button>
                      </div>
                      <div className="space-y-3">
                        {blockRootDrafts.map((draft, draftIndex) => {
                          const subDrafts = blockDraftChildrenByParent.get(draft.id) ?? [];
                          return (
                            <div key={draft.id} className="rounded-xl border border-slate-200 bg-white p-3">
                              <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                                Categoría {draftIndex + 1}
                              </div>
                              <div className="mb-2">
                                {renderLangTabs(
                                  draft.lang,
                                  (lang) => updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, lang }))
                                )}
                              </div>
                              <div className="mb-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                                <input
                                  value={draft.nameI18n[draft.lang] ?? ""}
                                  onChange={(e) =>
                                    updateBlockCategoryDraft(draft.id, (prev) => ({
                                      ...prev,
                                      nameI18n: { ...prev.nameI18n, [prev.lang]: e.target.value },
                                    }))
                                  }
                                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                                  placeholder={`Nombre en ${draft.lang.toUpperCase()}`}
                                />
                                <button type="button" onClick={() => removeBlockCategoryDraft(draft.id)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50">Eliminar</button>
                              </div>
                              <div className={`grid gap-2 ${blockVisibleInCard ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}>
                                <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={draft.isPublicVisible}
                                    onChange={(e) =>
                                      updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, isPublicVisible: e.target.checked }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                  />
                                  Visible al público
                                </label>
                                {blockVisibleInCard ? (
                                  <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                    <input
                                      type="checkbox"
                                      checked={draft.visibleInCard}
                                      onChange={(e) =>
                                        updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, visibleInCard: e.target.checked }))
                                      }
                                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                    />
                                    Visible en la tarjeta
                                  </label>
                                ) : null}
                              </div>
                              <label className="mt-2 flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={draft.isPrimaryCategory}
                                  onChange={(e) =>
                                    updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, isPrimaryCategory: e.target.checked }))
                                  }
                                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                />
                                Categoría principal del bloque
                              </label>
                              {draft.visibleInCard ? (
                                <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                                  <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">Ícono de categoría principal (opcional)</label>
                                  <input
                                    value={draft.iconImageUrl}
                                    onChange={(e) =>
                                      updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, iconImageUrl: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                    placeholder="URL del ícono"
                                  />
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      void fileToUploadAsset(file).then((asset) =>
                                        updateBlockCategoryDraft(draft.id, (prev) => ({
                                          ...prev,
                                          iconImageUrl: asset.url,
                                        }))
                                      ).catch(() => null);
                                      e.currentTarget.value = "";
                                    }}
                                    className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                  />
                                  {draft.iconImageUrl ? (
                                    <div className="flex items-center gap-2">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={draft.iconImageUrl} alt="Preview ícono categoría principal" className="h-10 w-10 rounded border border-slate-200 object-cover" />
                                      <button
                                        type="button"
                                        onClick={() => updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, iconImageUrl: "" }))}
                                        className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  ) : null}
                                  <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">Imagen de card principal (opcional)</label>
                                  <input
                                    value={draft.cardImageUrl}
                                    onChange={(e) =>
                                      updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, cardImageUrl: e.target.value }))
                                    }
                                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                    placeholder="URL de imagen de card"
                                  />
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      void fileToUploadAsset(file).then((asset) =>
                                        updateBlockCategoryDraft(draft.id, (prev) => ({
                                          ...prev,
                                          cardImageUrl: asset.url,
                                        }))
                                      ).catch(() => null);
                                      e.currentTarget.value = "";
                                    }}
                                    className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                  />
                                  {draft.cardImageUrl ? (
                                    <div className="space-y-2">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={draft.cardImageUrl} alt="Preview imagen card principal" className="h-16 w-full rounded border border-slate-200 object-cover" />
                                      <button
                                        type="button"
                                        onClick={() => updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, cardImageUrl: "" }))}
                                        className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                      >
                                        Eliminar
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={() => addBlockCategoryDraft(draft.id)}
                                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                          + Subcategoría
                                </button>
                              </div>
                              <div className="mt-2">
                                <select
                                  value={draft.taxonomyType}
                                  onChange={(e) =>
                                    updateBlockCategoryDraft(draft.id, (prev) => ({ ...prev, taxonomyType: e.target.value }))
                                  }
                                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                >
                                  <option value="inherit">Predeterminado (hereda tipo de filtro del padre o del bloque)</option>
                                  <option value="categoria">categoria</option>
                                  <option value="prestacion">prestacion</option>
                                  <option value="idiomas">idiomas</option>
                                  <option value="modalidad">modalidad</option>
                                  <option value="actividad">actividad</option>
                                  <option value="tipos">tipos</option>
                                </select>
                              </div>

                              {subDrafts.length ? (
                                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                                  {subDrafts.map((subDraft, subIndex) => (
                                    <div key={subDraft.id} className="rounded-lg border border-slate-200 bg-white p-2">
                                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                                    Subcategoría {draftIndex + 1}.{subIndex + 1}
                                      </div>
                                      <div className="mb-2">
                                        {renderLangTabs(
                                          subDraft.lang,
                                          (lang) => updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, lang }))
                                        )}
                                      </div>
                                      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                                        <input
                                          value={subDraft.nameI18n[subDraft.lang] ?? ""}
                                          onChange={(e) =>
                                            updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                              ...prev,
                                              nameI18n: { ...prev.nameI18n, [prev.lang]: e.target.value },
                                            }))
                                          }
                                          className="h-9 rounded-lg border border-slate-200 px-3 text-sm"
                                          placeholder={`Nombre en ${subDraft.lang.toUpperCase()}`}
                                        />
                                        <button type="button" onClick={() => removeBlockCategoryDraft(subDraft.id)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50">Eliminar</button>
                                      </div>
                                      <div className={`mt-2 grid gap-2 ${blockVisibleInCard ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}>
                                        <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                          <input
                                            type="checkbox"
                                            checked={subDraft.isPublicVisible}
                                            onChange={(e) =>
                                              updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, isPublicVisible: e.target.checked }))
                                            }
                                            className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                          />
                                  Visible al público
                                        </label>
                                        {blockVisibleInCard ? (
                                          <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                            <input
                                              type="checkbox"
                                              checked={subDraft.visibleInCard}
                                              onChange={(e) =>
                                                updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, visibleInCard: e.target.checked }))
                                              }
                                              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                            />
                                            Visible en la tarjeta
                                          </label>
                                        ) : null}
                                      </div>
                                      <label className="mt-2 flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
                                        <input
                                          type="checkbox"
                                          checked={subDraft.isPrimaryCategory}
                                          onChange={(e) =>
                                            updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, isPrimaryCategory: e.target.checked }))
                                          }
                                          className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                                        />
                                        Categoría principal del bloque
                                      </label>
                                      {subDraft.visibleInCard ? (
                                        <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                                  <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">Ícono de categoría principal (opcional)</label>
                                          <input
                                            value={subDraft.iconImageUrl}
                                            onChange={(e) =>
                                              updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, iconImageUrl: e.target.value }))
                                            }
                                            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                    placeholder="URL del ícono"
                                          />
                                          <input
                                            type="file"
                                            accept={IMAGE_FILE_ACCEPT}
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              if (!file) return;
                                              void fileToUploadAsset(file).then((asset) =>
                                                updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                  ...prev,
                                                  iconImageUrl: asset.url,
                                                }))
                                              ).catch(() => null);
                                              e.currentTarget.value = "";
                                            }}
                                            className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                          />
                                          {subDraft.iconImageUrl ? (
                                            <div className="flex items-center gap-2">
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={subDraft.iconImageUrl} alt="Preview ícono subcategoría principal" className="h-10 w-10 rounded border border-slate-200 object-cover" />
                                              <button
                                                type="button"
                                                onClick={() => updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, iconImageUrl: "" }))}
                                                className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ) : null}
                                          <label className="block text-[11px] font-semibold uppercase tracking-widest text-slate-500">Imagen de card principal (opcional)</label>
                                          <input
                                            value={subDraft.cardImageUrl}
                                            onChange={(e) =>
                                              updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, cardImageUrl: e.target.value }))
                                            }
                                            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                            placeholder="URL de imagen de card"
                                          />
                                          <input
                                            type="file"
                                            accept={IMAGE_FILE_ACCEPT}
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              if (!file) return;
                                              void fileToUploadAsset(file).then((asset) =>
                                                updateBlockCategoryDraft(subDraft.id, (prev) => ({
                                                  ...prev,
                                                  cardImageUrl: asset.url,
                                                }))
                                              ).catch(() => null);
                                              e.currentTarget.value = "";
                                            }}
                                            className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-600"
                                          />
                                          {subDraft.cardImageUrl ? (
                                            <div className="space-y-2">
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={subDraft.cardImageUrl} alt="Preview imagen card subcategoría principal" className="h-16 w-full rounded border border-slate-200 object-cover" />
                                              <button
                                                type="button"
                                                onClick={() => updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, cardImageUrl: "" }))}
                                                className="rounded-lg border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                                              >
                                                Eliminar
                                              </button>
                                            </div>
                                          ) : null}
                                        </div>
                                      ) : null}
                                      <div className="mt-2">
                                        <select
                                          value={subDraft.taxonomyType}
                                          onChange={(e) =>
                                            updateBlockCategoryDraft(subDraft.id, (prev) => ({ ...prev, taxonomyType: e.target.value }))
                                          }
                                          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
                                        >
                                          <option value="inherit">Predeterminado</option>
                                          <option value="categoria">categoria</option>
                                          <option value="prestacion">prestacion</option>
                                          <option value="idiomas">idiomas</option>
                                          <option value="modalidad">modalidad</option>
                                          <option value="actividad">actividad</option>
                                          <option value="tipos">tipos</option>
                                        </select>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                        {!blockCategoryDrafts.length ? (
                          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-xs text-slate-500">
                          Sin categorías iniciales. Podés crearlas luego con <b>+ Nueva categoría</b>.
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setShowCategoryModal(false)} className="h-10 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button>
                    <button type="button" onClick={saveBlockFromModal} disabled={savingFilterGroup} className="h-10 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-60">{savingFilterGroup ? "Guardando..." : editingBlockId ? "Actualizar bloque" : "Crear bloque"}</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>
      </div>
      ) : null}

      {/* Publicaciones */}
      {isPublicationsSection ? (
      <section ref={publicationsTopRef} className="overflow-x-hidden rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
        <details open className="group">
          <summary className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-transparent px-1 py-1 transition hover:border-slate-100 hover:bg-slate-50">
            <div>
              <h2 className="text-2xl font-semibold text-slate-900">Publicaciones</h2>
              <p className="mt-2 text-sm text-slate-600">
                Las publicaciones aparecen en <b>/buscar</b> y se filtran con múltiples selecciones por bloque.
              </p>
            </div>
            <ChevronDown className="mt-2 h-4 w-4 text-[#00A9C6] transition group-open:rotate-180" />
          </summary>

          {(showPublicationEditor || isNewPublicationPage) ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-xl font-semibold text-slate-900">{editingId ? "Editar publicación" : "Nueva publicación"}</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAiModalOpen(true)} className="rounded-lg border border-[#00A9C6] bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#007D92] hover:bg-cyan-100">Generar con IA</button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPublicationEditor(false);
                    setActiveDraftQueueIndex(null);
                    setEditingId(null);
                    if (isNewPublicationPage) {
                      router.push(`${basePath}?section=publicaciones`);
                    }
                    window.setTimeout(() => publicationsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          <div className="grid gap-5 rounded-[28px] bg-gradient-to-b from-slate-50 to-[#F8FBFD] p-3 sm:p-5">
            {activeDraftQueueIndex !== null ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-xs font-bold text-white shadow-xs">
                    #{activeDraftQueueIndex + 1}
                  </span>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-900">Borrador #{activeDraftQueueIndex + 1} de la lista web escrapeada</span>
                    <p className="text-xs text-amber-800/80">Podés editar cualquier texto o campo y guardar los cambios directamente en la lista.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPublicationEditor(false);
                      setActiveDraftQueueIndex(null);
                      setEditingId(null);
                      setAiModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition cursor-pointer"
                  >
                    <span>← Volver a la lista</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCurrentDraftBackToQueue}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 transition cursor-pointer"
                  >
                    <span>💾 Guardar en borrador y volver a la lista</span>
                  </button>
                </div>
              </div>
            ) : null}
            <div className="grid gap-2 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm shadow-indigo-100/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-sm font-semibold text-slate-900">Idioma de edición de la publicación</label>
                  <p className="text-xs text-slate-500">
                    Seleccioná la pestaña para ver y editar los textos en cada idioma (título, descripción, descripciones opcionales e información del oferente).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={translatingAll || translatingField === "all"}
                  onClick={handleTranslateAllFields}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-gradient-to-r from-cyan-600 to-[#007D92] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {translatingAll || translatingField === "all" ? (
                    <RotateCw className="h-3.5 w-3.5 text-white animate-spin" />
                  ) : (
                    <Languages className="h-3.5 w-3.5 text-white" />
                  )}
                  {translatingAll || translatingField === "all" ? "Traduciendo todo..." : "🌐 Traducir publicación completa a EN, PT, IT"}
                </button>
              </div>
              <div className="mt-2">
                {renderLangTabs(pLang, (l) => {
                  setPLang(l);
                  setEditingLang(l);
                }, (lang) => {
                  if (lang === "es") return "🇪🇸 Español (ES)";
                  if (lang === "en") return "🇬🇧 English (EN)";
                  if (lang === "pt") return "🇧🇷 Português (PT)";
                  if (lang === "it") return "🇮🇹 Italiano (IT)";
                  return String(lang || "").toUpperCase();
                })}
              </div>
            </div>
          <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm shadow-slate-200/60">
            <button type="button" onClick={() => setPEditorMode("publicacion")} className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition sm:flex-none ${pEditorMode === "publicacion" ? "bg-[#273166] text-white shadow-[0_12px_30px_rgba(39,49,102,0.22)]" : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}>Publicación</button>
            <button type="button" onClick={() => { setPEditorMode("prestacion"); if (!pPrestacionResources.length) setPPrestacionResources([createEmptyPrestacionResource()]); if (!pPrestacionSteps.length) setPPrestacionSteps([createEmptyPrestacionStep()]); if (!pPrestacionFaqs.length) setPPrestacionFaqs([createEmptyPrestacionFaq()]); if (!pPrestacionColorBlocks.length) setPPrestacionColorBlocks([createEmptyPrestacionColorBlock()]); }} className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition sm:flex-none ${pEditorMode === "prestacion" ? "bg-[#273166] text-white shadow-[0_12px_30px_rgba(39,49,102,0.22)]" : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}>Prestaciones</button>
          </div>
<div className="contents min-w-0">
          {pEditorMode !== "prestacion" ? (
          <>
          <AdminEditorSection
            id="admin-publicacion-oferente"
            tone="slate"
            icon={<UserRound className="h-5 w-5" />}
            title="Información del oferente"
            description="Completá primero los datos base del perfil que se mostrará junto a la publicación."
          >
            <div className="grid gap-2">
              <label className="text-sm font-medium text-slate-700">Nombre del oferente (aprobado)</label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setApprovedProviderPickerOpen((prev) => !prev)}
                  className="flex h-auto min-h-10 w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none transition hover:bg-slate-50 focus:ring-2 focus:ring-[#00A9C6]/30"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">
                      {pProviderEmail ? `${pPublisherName || "Sin nombre"} (${pProviderEmail})` : "Seleccionar oferente aprobado"}
                    </div>
                    {pProviderEmail ? (
                      <div className="truncate text-xs text-slate-500">Elegí una solicitud aprobada para autocompletar la publicación.</div>
                    ) : null}
                  </div>
                  <ChevronDown className={`h-4 w-4 text-slate-400 transition ${approvedProviderPickerOpen ? "rotate-180" : ""}`} />
                </button>
                {approvedProviderPickerOpen ? (
                  <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                    <input
                      value={pApprovedProviderSearch}
                      onChange={(e) => setPApprovedProviderSearch(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                      placeholder="Buscar oferente por nombre o email..."
                    />
                    <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                      {approvedOferentesGrouped.length ? approvedOferentesGrouped.map((group) => (
                        <div key={`provider-group-${group.email}`} className="rounded-xl border border-slate-200 bg-slate-50">
                          <button
                            type="button"
                            onClick={() => setApprovedProviderExpandedEmail((prev) => prev === group.email ? null : group.email)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900">{group.label}</div>
                              <div className="truncate text-xs text-slate-500">{group.email}</div>
                            </div>
                            <span className="rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-slate-700">
                              {group.services.length} solicitud(es)
                            </span>
                          </button>
                          {approvedProviderExpandedEmail === group.email ? (
                            <div className="space-y-2 border-t border-slate-200 bg-white p-3">
                              {group.services.map((service) => {
                                const extra = parseTravelServiceExtra(service);
                                const identifier = service.name && service.name !== group.label ? service.name : `Solicitud ${service.id.slice(0, 8)}`;
                                return (
                                  <button
                                    key={service.id}
                                    type="button"
                                    onClick={() => applyOferenteToPublication(service.id)}
                                    className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-left hover:bg-slate-100"
                                  >
                                    <div className="font-medium text-slate-900">{identifier}</div>
                                    <div className="mt-1 text-xs text-slate-600">
                                      {[
                                        providerRequestKindDisplayLabel(extra.requestKind),
                                        normalizeProviderPlanLabel(extra.requestedPlan ?? extra.publicationPlan),
                                        service.createdAt ? new Date(service.createdAt).toLocaleDateString("es-AR") : "",
                                      ].filter(Boolean).join(" | ")}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      )) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">
                          No hay oferentes aprobados para mostrar.
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Nombre del oferente</label>
                <input
                  value={pPublisherName}
                  onChange={(e) => setPPublisherName(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="Ej: Ana Pérez"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium text-slate-700">Descripción del oferente</label>
                <div className="flex items-center gap-2">
                  {!isManualForm ? (
                    <button
                      type="button"
                      disabled={directRefiningField === "provider_info"}
                      onClick={() => handleDirectReformulateField("provider_info")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 transition hover:bg-purple-100 hover:border-purple-300 cursor-pointer shadow-xs disabled:opacity-60"
                      title="Reformular información del oferente con IA"
                    >
                      {directRefiningField === "provider_info" ? (
                        <RotateCw className="h-3.5 w-3.5 text-purple-600 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                      )}
                      <span>{directRefiningField === "provider_info" ? "Reformulando..." : "Reformular con IA"}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={translatingField === "providerInfo"}
                    onClick={async () => {
                      const currentEs = pProviderInfoI18n.es;
                      if (!currentEs) return;
                      setTranslatingField("providerInfo");
                      try {
                        const res = await fetch("/api/admin/translate-i18n", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ text: currentEs, targetLangs: ["en", "pt", "it"], sourceLang: "es", isHtml: true }),
                        });
                        const data = await res.json();
                        if (data.translations) {
                          setPProviderInfoI18n((prev) => ({
                            ...prev,
                            es: currentEs,
                            en: data.translations.en || prev.en || currentEs,
                            pt: data.translations.pt || prev.pt || currentEs,
                            it: data.translations.it || prev.it || currentEs,
                          }));
                        }
                      } catch (err) {
                        console.error("Translation error:", err);
                      } finally {
                        setTranslatingField(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                  >
                    <Languages className="h-3.5 w-3.5 text-cyan-600" />
                    {translatingField === "providerInfo" ? "Traduciendo..." : "🌐 Traducir a EN, PT, IT"}
                  </button>
                </div>
              </div>
              <RichTextEditor
                value={pProviderInfoI18n[pLang] ?? ""}
                onChange={(next) => setPProviderInfoI18n((prev) => ({ ...prev, [pLang]: next }))}
                placeholder="Texto visible en el detalle de la publicación..."
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Logo del oferente (URL o archivo)</label>
                <input
                  value={pProviderLogo}
                  onChange={(e) => setPProviderLogo(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="https://..."
                />
                <input
                  type="file"
                  accept={IMAGE_FILE_ACCEPT}
                  onChange={(e) => handleProviderLogoUpload(e.target.files?.[0] ?? null).catch(() => {})}
                  className="w-full min-w-0 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#007D92] hover:file:bg-[#00A9C6]/20"
                />
                {pProviderLogo ? (
                  <div
                    className="relative h-14 w-14 overflow-hidden rounded-full border border-slate-300 bg-slate-100 shadow-sm flex items-center justify-center"
                    style={{
                      backgroundImage:
                        "linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)",
                      backgroundSize: "8px 8px",
                      backgroundPosition: "0 0, 0 4px, 4px -4px, -4px 0px",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pProviderLogo}
                      alt="Logo del oferente"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-1.5 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.7)]"
                      onError={(e) => {
                        try {
                          const host = new URL(pWebsite || pProviderLogo).hostname;
                          if (host && !e.currentTarget.src.includes("google.com/s2/favicons")) {
                            e.currentTarget.src = `https://www.google.com/s2/favicons?domain=${host}&sz=128`;
                          }
                        } catch {}
                      }}
                    />
                  </div>
                ) : null}
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Inicio de actividad (año)</label>
                <input
                  value={pProviderStartYear}
                  onChange={(e) => setPProviderStartYear(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="Año de fundación real"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Valoración (0 a 5)</label>
                <input
                  value={pProviderRating}
                  onChange={(e) => setPProviderRating(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="4.5"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Cantidad de comentarios</label>
                <input
                  value={pProviderReviewCount}
                  onChange={(e) => setPProviderReviewCount(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="200"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Link a comentarios</label>
                <input
                  value={pProviderCommentsUrl}
                  onChange={(e) => setPProviderCommentsUrl(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="https://..."
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Actividad</label>
                {renderTaxonomyTypeDropdown(
                  "actividad",
                  actividadRoots,
                  pProviderActivities,
                  (value, checked) =>
                    setPProviderActivities((prev) =>
                      checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value)
                    ),
                  "No hay categorías con tipo de filtro actividad.",
                  "Seleccionar actividades"
                )}
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Tipo</label>
                {renderTaxonomyTypeDropdown(
                  "tipo",
                  tipoRoots,
                  pProviderTypes,
                  (value, checked) =>
                    setPProviderTypes((prev) =>
                      checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value)
                    ),
                  "No hay categorías con tipo de filtro tipo.",
                  "Seleccionar tipos"
                )}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-4">
              <div className="text-sm font-semibold text-slate-900">Modalidad en que ofrece sus servicios</div>
              <div className="mt-1 text-xs text-slate-500">Marcá una o más modalidades (categorías con tipo de filtro modalidad).</div>
              {renderTaxonomyTypeDropdown(
                "modalidad",
                modalidadRoots,
                pProviderModalities,
                (value, checked) =>
                  setPProviderModalities((prev) =>
                    checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value)
                  ),
                "No hay categorías con tipo de filtro modalidad."
              )}
            </div>

          </AdminEditorSection>

          <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-sm shadow-slate-200/60">
            <a href="#admin-publicacion-propuesta" className="rounded-full bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100">Propuesta o publicación</a>
            <a href="#admin-publicacion-ubicacion-precio" className="rounded-full bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100">Ubicación y precio</a>
            <a href="#admin-publicacion-sedes" className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100">Sedes y filtro por pasaporte</a>
            <a href="#admin-publicacion-idiomas-contacto" className="rounded-full bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100">Idiomas, expiración y contacto</a>
            <a href="#admin-publicacion-imagenes" className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200">Imágenes</a>
          </div>

          <AdminEditorSection
            id="admin-publicacion-propuesta"
            tone="indigo"
            icon={<FileText className="h-5 w-5" />}
            title="Propuesta o publicación"
            description="Definí el contenido principal, cómo se clasifica y qué información verá primero la persona usuaria."
          >
          <div className="grid gap-4">
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/45 p-4">
              <div className="text-sm font-semibold text-slate-900">Categorías y subcategorías</div>
              <div className="mt-1 text-xs text-slate-500">Seleccioná categoría y subcategoría desde un único selector integrado.</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOpenPublicationPanel((prev) => (prev === "category" ? null : "category"))}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Categoría + subcategoría
                  {openPublicationPanel === "category" ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
              </div>
              {openPublicationPanel ? <div className="mt-3">{renderCategorySelection(openPublicationPanel)}</div> : null}
              {(pCategorySelections.length || pSubcategorySelections.length) ? (
                <div className="mt-4 rounded-xl border border-indigo-100 bg-white/90 p-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Seleccionado</div>
                  <div className="mt-2 space-y-1 text-sm text-slate-700">
                    {pCategorySelections.length ? (
                      <div>
                        <span className="font-semibold">Categorías:</span> {pCategorySelections.join(", ")}
                      </div>
                    ) : null}
                    {pSubcategorySelections.length ? (
                      <div>
                        <span className="font-semibold">Subcategorías:</span> {pSubcategorySelections.join(", ")}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/45 p-4">
              <div className="text-sm font-semibold text-slate-900">Añadir prestaciones</div>
              <div className="mt-1 text-xs text-slate-500">Seleccioná prestaciones (categorías con tipo de filtro prestación).</div>
              {renderTaxonomyTypeDropdown(
                "prestacion",
                prestacionRoots,
                pPrestaciones,
                (value, checked) =>
                  setPPrestaciones((prev) =>
                    checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value)
                  ),
                "No hay categorías con tipo de filtro prestación."
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-100 bg-white/90 p-3">
              <label htmlFor="featured" className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  id="featured"
                  type="checkbox"
                  checked={pFeatured}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setPFeatured(val);
                    if (val && !pIsPaid) {
                      setPIsPaid(true);
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                />
                ⭐ Destacado
              </label>
              <label htmlFor="partner" className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  id="partner"
                  type="checkbox"
                  checked={pPartner}
                  onChange={(e) => setPPartner(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                />
                🤝 Partner
              </label>
              <label htmlFor="isPaid" className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-2 text-sm font-medium text-violet-700 cursor-pointer" title="Marcar si esta publicación fue pagada por el oferente/partner">
                <input
                  id="isPaid"
                  type="checkbox"
                  checked={pIsPaid}
                  onChange={(e) => setPIsPaid(e.target.checked)}
                  className="h-4 w-4 rounded border-violet-300 text-violet-600 focus:ring-violet-500"
                />
                💳 Publicación Paga
              </label>
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Estado</label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                >
                  <option value="active">Activo</option>
                  <option value="draft">Borrador</option>
                  <option value="paused">Pausado</option>
                  <option value="hidden">Oculto</option>
                </select>
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium text-slate-700">
                    Título de la publicación <span className="font-bold text-[#007D92]">({pLang.toUpperCase()})</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {!isManualForm ? (
                      <button
                        type="button"
                        disabled={directRefiningField === "title"}
                        onClick={() => handleDirectReformulateField("title")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 transition hover:bg-purple-100 hover:border-purple-300 cursor-pointer shadow-xs disabled:opacity-60"
                        title="Reformular título con IA"
                      >
                        {directRefiningField === "title" ? (
                          <RotateCw className="h-3.5 w-3.5 text-purple-600 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                        )}
                        <span>{directRefiningField === "title" ? "Reformulando..." : "Reformular con IA"}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={translatingField === "title"}
                      onClick={async () => {
                        const currentEs = pTitleI18n.es || pTitle;
                        if (!currentEs) return;
                        setTranslatingField("title");
                        try {
                          const res = await fetch("/api/admin/translate-i18n", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ text: currentEs, targetLangs: ["en", "pt", "it"], sourceLang: "es", isHtml: false }),
                          });
                          const data = await res.json();
                          if (data?.translations) {
                            setPTitleI18n((prev) => ({
                              ...prev,
                              es: currentEs,
                              en: data.translations.en || prev.en || currentEs,
                              pt: data.translations.pt || prev.pt || currentEs,
                              it: data.translations.it || prev.it || currentEs,
                            }));
                          }
                        } catch (err) {
                          console.error("Translation error:", err);
                        } finally {
                          setTranslatingField(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                    >
                      <Languages className="h-3.5 w-3.5 text-cyan-600" />
                      {translatingField === "title" ? "Traduciendo..." : "🌐 Traducir a EN, PT, IT"}
                    </button>
                  </div>
                </div>
                <input
                  value={pTitleI18n[pLang] ?? ""}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPTitleI18n((prev) => ({ ...prev, [pLang]: next }));
                    if (pLang === "es") setPTitle(next);
                  }}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder={`Ej: Acompañamos tu registro (${pLang.toUpperCase()})...`}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-slate-700">
                    Descripción <span className="font-bold text-[#007D92]">({pLang.toUpperCase()})</span>
                  </label>
                  {pDescriptionI18n[pLang] ? (
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      ✓ Idioma {pLang.toUpperCase()} activo
                    </span>
                  ) : (
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                      ⚠️ Vacío en {pLang.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {renderLangTabs(pLang, (l) => {
                    setPLang(l);
                    setEditingLang(l);
                  })}
                  {!isManualForm ? (
                    <button
                      type="button"
                      disabled={directRefiningField === "description"}
                      onClick={() => handleDirectReformulateField("description")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 transition hover:bg-purple-100 hover:border-purple-300 cursor-pointer shadow-xs disabled:opacity-60"
                      title="Reformular descripción con IA"
                    >
                      {directRefiningField === "description" ? (
                        <RotateCw className="h-3.5 w-3.5 text-purple-600 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                      )}
                      <span>{directRefiningField === "description" ? "Reformulando..." : "Reformular con IA"}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={translatingField === "description"}
                    onClick={async () => {
                      const currentEs = pDescriptionI18n.es || pDescription;
                      if (!currentEs) return;
                      setTranslatingField("description");
                      try {
                        const res = await fetch("/api/admin/translate-i18n", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ text: currentEs, targetLangs: ["en", "pt", "it"], sourceLang: "es", isHtml: true }),
                        });
                        const data = await res.json();
                        if (data?.translations) {
                          setPDescriptionI18n((prev) => ({
                            ...prev,
                            es: currentEs,
                            en: data.translations.en || prev.en || currentEs,
                            pt: data.translations.pt || prev.pt || currentEs,
                            it: data.translations.it || prev.it || currentEs,
                          }));
                        }
                      } catch (err) {
                        console.error("Translation error:", err);
                      } finally {
                        setTranslatingField(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                  >
                    <Languages className="h-3.5 w-3.5 text-cyan-600" />
                    {translatingField === "description" ? "Traduciendo..." : "🌐 Traducir a EN, PT, IT"}
                  </button>
                </div>
              </div>
              <RichTextEditor
                value={pDescriptionI18n[pLang] ?? ""}
                onChange={(next) => {
                  setPDescriptionI18n((prev) => ({ ...prev, [pLang]: next }));
                  if (pLang === "es") setPDescription(next);
                }}
                placeholder={`Texto de la publicación (${pLang.toUpperCase()})...`}
              />
            </div>

            <div className="grid gap-3 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm shadow-indigo-100/60">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-slate-900">Descripción opcional</div>
                <div className="flex items-center gap-2">
                  {!isManualForm ? (
                    <button
                      type="button"
                      onClick={() => handleOpenAiRefineModal("new_extra_block")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 transition hover:bg-purple-100 hover:border-purple-300 cursor-pointer shadow-xs"
                      title="Crear un bloque adicional con IA"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                      <span>+ Crear bloque con IA</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleAddCustomSavedBlocks}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 cursor-pointer shadow-xs"
                    title="Cargar bloques personalizados guardados"
                  >
                    + Cargar bloques guardados
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPExtraDescriptions((prev) => [
                        ...prev,
                        { title: "", body: "", titleI18n: { es: "" }, bodyI18n: { es: "" }, lang: "es", visibleInCard: false },
                      ])
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    + Agregar bloque
                  </button>
                </div>
              </div>

              {pExtraDescriptions.length ? (
                <div className="grid gap-3">
                  {pExtraDescriptions.map((desc, idx) => (
                    <div key={`extra-${idx}`} className="grid gap-2 rounded-xl border border-slate-100 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold uppercase text-slate-500">Bloque {idx + 1}</div>
                        <div className="flex items-center gap-2">
                          {!isManualForm ? (
                            <button
                              type="button"
                              disabled={directRefiningField === `extra-${idx}`}
                              onClick={() => handleDirectReformulateField({ type: "extra_block", index: idx })}
                              className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800 transition hover:bg-purple-100 hover:border-purple-300 cursor-pointer shadow-xs disabled:opacity-60"
                              title="Reformular este bloque con IA"
                            >
                              {directRefiningField === `extra-${idx}` ? (
                                <RotateCw className="h-3 w-3 text-purple-600 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3 text-purple-600" />
                              )}
                              <span>{directRefiningField === `extra-${idx}` ? "Reformulando..." : "Reformular con IA"}</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={translatingField === `extra-${idx}`}
                            onClick={async () => {
                              const titleEs = desc.titleI18n?.es || desc.title;
                              const bodyEs = desc.bodyI18n?.es || desc.body;
                              if (!titleEs && !bodyEs) return;
                              setTranslatingField(`extra-${idx}`);
                              try {
                                const promises = [];
                                if (titleEs) {
                                  promises.push(
                                    fetch("/api/admin/translate-i18n", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ text: titleEs, targetLangs: ["en", "pt", "it"], sourceLang: "es" }),
                                    }).then((res) => res.json())
                                  );
                                } else { promises.push(Promise.resolve(null)); }
                                if (bodyEs) {
                                  promises.push(
                                    fetch("/api/admin/translate-i18n", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ text: bodyEs, targetLangs: ["en", "pt", "it"], sourceLang: "es", isHtml: true }),
                                    }).then((res) => res.json())
                                  );
                                } else { promises.push(Promise.resolve(null)); }
                                const [tRes, bRes] = await Promise.all(promises);
                                setPExtraDescriptions((prev) =>
                                  prev.map((d, i) => {
                                    if (i !== idx) return d;
                                    const nextTitleI18n = { ...d.titleI18n, es: titleEs };
                                    if (tRes?.translations) {
                                      ["en", "pt", "it"].forEach((l) => { if (tRes.translations[l]) (nextTitleI18n as any)[l] = tRes.translations[l]; });
                                    }
                                    const nextBodyI18n = { ...d.bodyI18n, es: bodyEs };
                                    if (bRes?.translations) {
                                      ["en", "pt", "it"].forEach((l) => { if (bRes.translations[l]) (nextBodyI18n as any)[l] = bRes.translations[l]; });
                                    }
                                    return { ...d, titleI18n: nextTitleI18n, bodyI18n: nextBodyI18n };
                                  })
                                );
                              } catch (err) {
                                console.error("Extra block translate error:", err);
                              } finally {
                                setTranslatingField(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                          >
                            <Languages className="h-3 w-3 text-cyan-600" />
                            {translatingField === `extra-${idx}` ? "Traduciendo..." : "Traducir bloque (EN, PT, IT)"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPExtraDescriptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                      <input
                        value={desc.titleI18n[pLang] ?? ""}
                        onChange={(e) =>
                          setPExtraDescriptions((prev) =>
                            prev.map((d, i) =>
                              i === idx
                                ? {
                                    ...d,
                                    titleI18n: { ...d.titleI18n, [pLang]: e.target.value },
                                    title: pLang === "es" ? e.target.value : d.title,
                                  }
                                : d
                            )
                          )
                        }
                        className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                        placeholder="Título del bloque"
                      />
                      <input
                        value={desc.prompt ?? ""}
                        onChange={(e) =>
                          setPExtraDescriptions((prev) =>
                            prev.map((d, i) =>
                              i === idx ? { ...d, prompt: e.target.value } : d
                            )
                          )
                        }
                        className="h-8 rounded-lg border border-purple-200 bg-purple-50/40 px-3 text-xs text-purple-900 placeholder:text-purple-400 outline-none focus:ring-1 focus:ring-purple-400"
                        placeholder="💡 Instrucción / Prompt de IA para este bloque (ej: 4 preguntas frecuentes con respuesta, requisitos clave...)"
                      />
                      <RichTextEditor
                        value={desc.bodyI18n[pLang] ?? ""}
                        onChange={(next) =>
                          setPExtraDescriptions((prev) =>
                            prev.map((d, i) =>
                              i === idx
                                ? {
                                    ...d,
                                    bodyI18n: { ...d.bodyI18n, [pLang]: next },
                                    body: pLang === "es" ? next : d.body,
                                  }
                                : d
                            )
                          )
                        }
                        placeholder="Descripción adicional..."
                        minHeightClassName="min-h-[80px]"
                      />
                      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={booleanLike(desc.visibleInCard)}
                          onChange={(e) =>
                            setPExtraDescriptions((prev) =>
                              prev.map((d, i) =>
                                i === idx
                                  ? {
                                      ...d,
                                      visibleInCard: e.target.checked,
                                    }
                                  : d
                              )
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-[#00A9C6] focus:ring-[#00A9C6]"
                        />
                        Visible en la tarjeta
                      </label>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Podés agregar más bloques de descripción con un título propio.
                </p>
              )}
            </div>
          </div>
          </AdminEditorSection>

          <AdminEditorSection
            id="admin-publicacion-ubicacion-precio"
            tone="sky"
            icon={<MapPinned className="h-5 w-5" />}
            title="Ubicación y precio"
            description="Agrupá destino, ciudad, mapa y la configuración comercial en un mismo bloque más fácil de completar."
          >
          <div className="grid gap-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">País (destino del viaje)</label>
                <CountryMultiSelect
                  label="Seleccionar país destino"
                  showLabel={false}
                  selectionMode="single"
                  compact
                  selectedSingle={pCountry}
                  onSingleChange={setPCountry}
                  placeholder="Seleccioná un país destino."
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Ciudad (destino del viaje)</label>
                <input
                  value={pCity}
                  onChange={(e) => setPCity(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="Ciudad de Mendoza"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Ubicación de Google Maps (URL)</label>
                <input
                  value={pLocationAddress}
                  onChange={(e) => setPLocationAddress(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="https://maps.google.com/..."
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Moneda principal</label>
                <select
                  value={pCurrency}
                  onChange={(e) => setPCurrency(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                >
                  <option value="ARS">ARS</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="BRL">BRL</option>
                  <option value="CLP">CLP</option>
                  <option value="COP">COP</option>
                  <option value="MXN">MXN</option>
                  <option value="PEN">PEN</option>
                  <option value="UYU">UYU</option>
                  <option value="JPY">JPY</option>
                </select>
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Precio</label>
                <input
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="150000"
                  disabled={/^precio a convenir$/i.test(String(pPrice).trim())}
                />
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={/^precio a convenir$/i.test(String(pPrice).trim())}
                    onChange={(e) => setPPrice(e.target.checked ? "Precio a convenir" : "")}
                    className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                  />
                  Precio a convenir
                </label>
                {/^precio a convenir$/i.test(String(pPrice).trim()) ? (
                  <input
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                    placeholder="Texto para mostrar cuando no hay precio"
                  />
                ) : null}
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium text-slate-700">Periodo de precio</label>
                <select
                  value={pPricePeriod}
                  onChange={(e) => setPPricePeriod(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                >
                  <option value="">Sin período</option>
                  <option value="month">por mes</option>
                  <option value="week">por semana</option>
                  <option value="day">por día</option>
                  <option value="year">por año</option>
                  <option value="once">único</option>
                </select>
              </div>
            </div>

            <div className="grid gap-2 rounded-2xl border border-sky-100 bg-sky-50/45 p-4">
              <label className="text-sm font-medium text-slate-700">Precios por moneda</label>
              <div className="space-y-2">
                {pExtraPrices.length ? (
                  pExtraPrices.map((entry, idx) => (
                    <div key={`price-${idx}`} className="flex flex-wrap items-center gap-2">
                      <select
                        value={entry.currency}
                        onChange={(e) =>
                          setPExtraPrices((prev) =>
                            prev.map((item, index) =>
                              index === idx ? { ...item, currency: e.target.value } : item
                            )
                          )
                        }
                        className="h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                      >
                        <option value="">Moneda</option>
                        <option value="ARS">ARS</option>
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                        <option value="BRL">BRL</option>
                        <option value="CLP">CLP</option>
                        <option value="COP">COP</option>
                        <option value="MXN">MXN</option>
                        <option value="PEN">PEN</option>
                        <option value="UYU">UYU</option>
                        <option value="JPY">JPY</option>
                      </select>
                      <input
                        value={entry.amount}
                        onChange={(e) =>
                          setPExtraPrices((prev) =>
                            prev.map((item, index) =>
                              index === idx ? { ...item, amount: e.target.value } : item
                            )
                          )
                        }
                        className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                        placeholder="Monto"
                      />
                      <button
                        type="button"
                        onClick={() => setPExtraPrices((prev) => prev.filter((_, index) => index !== idx))}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        Quitar
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-slate-500">Sumá precios adicionales por moneda.</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPExtraPrices((prev) => [...prev, { currency: "", amount: "" }])}
                className="mt-2 w-fit rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                + Agregar precio
              </button>
            </div>
          </div>
          </AdminEditorSection>

          <AdminEditorSection
            id="admin-publicacion-sedes"
            tone="emerald"
            icon={<Building2 className="h-5 w-5" />}
            title="Sedes y filtro por pasaporte"
            description="Separá claramente dónde opera el oferente y desde qué países puede recibir viajeros."
          >
            <div className="grid gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/45 p-4">
              <div className="text-xs font-semibold uppercase text-slate-500">Sede principal del oferente</div>
              <div className="grid gap-2 md:grid-cols-3">
                <CountryMultiSelect
                  label="País de la sede"
                  showLabel={false}
                  selectionMode="single"
                  compact
                  selectedSingle={pHeadquarterCountry}
                  onSingleChange={setPHeadquarterCountry}
                  placeholder="País de la sede"
                />
                <input
                  value={pHeadquarterCity}
                  onChange={(e) => setPHeadquarterCity(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="Ciudad de la sede"
                />
                <input
                  value={pHeadquarterMapUrl}
                  onChange={(e) => setPHeadquarterMapUrl(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  placeholder="Link de Google Maps (opcional)"
                />
              </div>
            </div>
            <div className="grid gap-2 rounded-2xl border border-emerald-100 bg-white/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase text-slate-500">Sedes adicionales</div>
                <button
                  type="button"
                  onClick={() => setPHeadquarterExtras((prev) => [...prev, { country: "", city: "", mapUrl: "" }])}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  + Agregar sede
                </button>
              </div>
              {pHeadquarterExtras.length ? (
                <div className="space-y-2">
                  {pHeadquarterExtras.map((loc, idx) => (
                    <div key={`hq-${idx}`} className="grid gap-2 md:grid-cols-3">
                      <CountryMultiSelect
                        label={`País sede adicional ${idx + 1}`}
                        showLabel={false}
                        selectionMode="single"
                        compact
                        selectedSingle={loc.country}
                        onSingleChange={(nextCountry) =>
                          setPHeadquarterExtras((prev) =>
                            prev.map((item, index) =>
                              index === idx ? { ...item, country: nextCountry } : item
                            )
                          )
                        }
                        placeholder="País de la sede"
                      />
                      <input
                        value={loc.city}
                        onChange={(e) =>
                          setPHeadquarterExtras((prev) =>
                            prev.map((item, index) =>
                              index === idx ? { ...item, city: e.target.value } : item
                            )
                          )
                        }
                        className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                        placeholder="Ciudad de la sede"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <input
                          value={loc.mapUrl}
                          onChange={(e) =>
                            setPHeadquarterExtras((prev) =>
                              prev.map((item, index) =>
                                index === idx ? { ...item, mapUrl: e.target.value } : item
                              )
                            )
                          }
                          className="h-10 flex-1 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                          placeholder="Link de Google Maps (opcional)"
                        />
                        <button
                          type="button"
                          onClick={() => setPHeadquarterExtras((prev) => prev.filter((_, index) => index !== idx))}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-500">Podés sumar más sedes si aplica.</div>
              )}
            </div>

            <div className="grid gap-2 rounded-2xl border border-emerald-100 bg-white/90 p-4">
              <label className="text-sm font-medium text-slate-700">Filtro por pasaporte</label>
              <select
                value={pReceivingCountriesMode}
                onChange={(e) => setPReceivingCountriesMode(e.target.value as "all" | "only" | "except")}
                className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
              >
                <option value="all">Recibe viajeros de todos los países</option>
                <option value="only">Recibe solo los países seleccionados</option>
                <option value="except">Recibe todos los países excepto los seleccionados</option>
              </select>
            </div>

            {pReceivingCountriesMode === "all" ? (
              <div className="text-xs text-slate-500">No se aplican restricciones por pasaporte.</div>
            ) : (
              <CountryMultiSelect
                label={
                  pReceivingCountriesMode === "except"
                    ? "Países que NO recibe"
                    : "Países que recibe"
                }
                selected={pReceivingCountries}
                onChange={setPReceivingCountries}
                placeholder="Seleccioná países para aplicar el filtro."
              />
            )}
          </AdminEditorSection>

          <AdminEditorSection
            id="admin-publicacion-idiomas-contacto"
            tone="amber"
            icon={<Languages className="h-5 w-5" />}
            title="Idiomas, expiración y contacto"
            description="Terminá la configuración pública y operativa de la publicación sin mezclarla con el material visual."
          >
          <div className="grid gap-3 rounded-2xl border border-amber-100 bg-amber-50/45 p-4">
            <label className="text-sm font-medium text-slate-700">Idiomas que se hablan</label>
            {renderTaxonomyTypeDropdown(
              "idiomas",
              idiomaRoots,
              pLanguages.split(",").map((v) => v.trim()).filter(Boolean),
              (value, checked) => {
                const current = pLanguages.split(",").map((v) => v.trim()).filter(Boolean);
                const next = checked
                  ? Array.from(new Set([...current, value]))
                  : current.filter((v) => v !== value);
                setPLanguages(next.join(", "));
              },
              "No hay categorías con tipo de filtro idiomas."
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="grid gap-2 rounded-2xl border border-amber-100 bg-white/90 p-4 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-medium text-slate-700">Fecha y hora de expiración</label>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-medium mr-1">Calcular:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 60);
                      setPExpirationDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
                      setPExpirationTime("23:59");
                    }}
                    className="rounded-lg bg-slate-100 hover:bg-[#00A9C6]/10 hover:text-[#00A9C6] px-2 py-1 font-medium text-slate-600 transition-colors"
                  >
                    +60d
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 120);
                      setPExpirationDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
                      setPExpirationTime("23:59");
                    }}
                    className="rounded-lg bg-slate-100 hover:bg-[#00A9C6]/10 hover:text-[#00A9C6] px-2 py-1 font-medium text-slate-600 transition-colors"
                  >
                    +120d
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 180);
                      setPExpirationDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
                      setPExpirationTime("23:59");
                    }}
                    className="rounded-lg bg-slate-100 hover:bg-[#00A9C6]/10 hover:text-[#00A9C6] px-2 py-1 font-medium text-slate-600 transition-colors"
                  >
                    +180d
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 365);
                      setPExpirationDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
                      setPExpirationTime("23:59");
                    }}
                    className="rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2 py-1 font-semibold transition-colors border border-emerald-200"
                  >
                    +365d (Partner)
                  </button>
                  {(pExpirationDate || pExpirationTime) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPExpirationDate("");
                        setPExpirationTime("");
                      }}
                      className="rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 px-2 py-1 font-medium transition-colors"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="date"
                  value={pExpirationDate}
                  onChange={(e) => setPExpirationDate(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                />
                <input
                  type="time"
                  value={pExpirationTime}
                  onChange={(e) => setPExpirationTime(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  step={60}
                />
              </div>
              <p className="text-xs text-slate-500">Selecciona la fecha en el calendario. La hora es opcional (por defecto 23:59).</p>
            </div>
            <div className="grid gap-2 rounded-2xl border border-amber-100 bg-white/90 p-4 md:col-span-2">
              <label className="text-sm font-medium text-slate-700">Página web</label>
              <input
                value={pWebsite}
                onChange={(e) => setPWebsite(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                placeholder="https://"
              />
            </div>
          </div>

          <div className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 shadow-sm shadow-amber-100/70">
            <div className="text-sm font-semibold text-slate-900">Redes sociales y contacto</div>
            <div className="space-y-3">
              {pSocialLinksDetailed.map((entry, idx) => (
                <div key={`link-${idx}`} className="grid gap-2 md:grid-cols-[minmax(120px,180px)_1fr_1fr_auto] items-center">
                  <select
                    value={entry.kind}
                    onChange={(e) =>
                      setPSocialLinksDetailed((prev) =>
                        prev.map((item, index) =>
                          index === idx ? { ...item, kind: e.target.value } : item
                        )
                      )
                    }
                    className="h-10 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  >
                    {linkKindOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={entry.labelI18n?.[pLang] ?? entry.label}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setPSocialLinksDetailed((prev) =>
                        prev.map((item, index) =>
                          index === idx
                            ? {
                                ...item,
                                label: pLang === "es" ? nextVal : item.label,
                                labelI18n: {
                                  ...(item.labelI18n || { es: item.label }),
                                  [pLang]: nextVal,
                                },
                              }
                            : item
                        )
                      );
                    }}
                    className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                    placeholder="Renombre del link (opcional)"
                  />
                  <input
                    value={entry.url}
                    onChange={(e) =>
                      setPSocialLinksDetailed((prev) =>
                        prev.map((item, index) =>
                          index === idx ? { ...item, url: e.target.value } : item
                        )
                      )
                    }
                    className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                    placeholder="Link o email"
                  />
                  <button
                    type="button"
                    onClick={() => setPSocialLinksDetailed((prev) => prev.filter((_, index) => index !== idx))}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setPSocialLinksDetailed((prev) => [
                    ...prev,
                    { kind: "web", label: "", url: "" },
                  ])
                }
                className="w-fit rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                + Agregar link
              </button>
            </div>
          </div>
          <div className="grid gap-2 rounded-2xl border border-amber-100 bg-white/90 p-4">
            <label className="text-sm font-medium text-slate-700">Idioma de edición</label>
            {renderLangTabs(pLang, setEditingLang)}
            <p className="text-xs text-slate-500">
              Cambia el idioma de todos los campos traducibles de esta publicación sin tocar URLs, nombres propios ni precios.
            </p>
          </div>
          </AdminEditorSection>

          <AdminEditorSection
            id="admin-publicacion-imagenes"
            tone="slate"
            icon={<ImageIcon className="h-5 w-5" />}
            title="Imágenes"
            description="Cargá o pegá URLs de las imágenes en un bloque aparte para que el flujo del formulario sea más limpio."
          >
          <div className="grid gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/65 p-4">
            <label className="text-sm font-medium text-slate-700">Imágenes (URLs o subida directa)</label>
            <textarea
              value={pImageUrls}
              onChange={(e) => setPImageUrls(e.target.value)}
              className="min-h-[90px] rounded-xl border border-slate-200 bg-white p-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
              placeholder="https://... \nhttps://..."
            />
            <input
              type="file"
              accept={IMAGE_FILE_ACCEPT}
              multiple
              onChange={(e) => handleImageUpload(e.target.files).catch(() => {})}
              className="w-full min-w-0 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#007D92] hover:file:bg-[#00A9C6]/20"
            />
            {imageList.length ? (
              <div className="grid gap-3 md:grid-cols-4">
                {imageList.map((img, idx) => {
                  const isCover = idx === 0;
                  return (
                    <div
                      key={`${img}-${idx}`}
                      draggable
                      onDragStart={() => setDraggedImageIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedImageIdx !== null && draggedImageIdx !== idx) {
                          reorderImages(draggedImageIdx, idx);
                          setDraggedImageIdx(null);
                        }
                      }}
                      onDragEnd={() => setDraggedImageIdx(null)}
                      className={`group relative rounded-xl border bg-white p-2 shadow-sm transition-all cursor-grab active:cursor-grabbing ${
                        isCover ? "border-[#00A9C6] ring-2 ring-[#00A9C6]/25 shadow-md" : "border-slate-200 shadow-slate-200/60 hover:border-slate-300"
                      }`}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
                        {isCover ? (
                          <span className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-md bg-[#00A9C6] px-2 py-0.5 text-[11px] font-semibold text-white shadow">
                            ⭐ Portada
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => makeCoverImage(img)}
                            className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow hover:bg-emerald-50 hover:text-emerald-700 opacity-90 group-hover:opacity-100 transition"
                            title="Mover a la primera posición como portada"
                          >
                            ⭐ Hacer portada
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeImage(img)}
                          className="absolute right-2 top-2 z-10 grid h-6 w-6 place-items-center rounded-full bg-white/90 text-xs font-semibold text-slate-600 shadow hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Quitar imagen"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img} alt={`preview-${idx}`} className="h-full w-full object-cover" />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-slate-400">
                        <span>{isCover ? "1ª imagen (Portada)" : `Posición #${idx + 1}`}</span>
                        <span className="text-[10px] text-slate-400">Arrastrar para mover</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
          </AdminEditorSection>

          </>
          ) : null}

          {pEditorMode === "prestacion" ? (
            <div className="grid gap-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <label className="text-sm font-semibold text-slate-900">Estado de la prestación</label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value)}
                  className="mt-3 h-10 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                >
                  <option value="active">Activo</option>
                  <option value="draft">Borrador</option>
                  <option value="paused">Pausado</option>
                  <option value="hidden">Oculto</option>
                </select>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-semibold text-slate-900">Prestación vinculada a la publicación</div>
                <p className="mt-1 text-xs text-slate-500">Elegí a qué categoría con tipo de filtro prestación pertenece esta publicación.</p>
                <div className="mt-3 grid gap-2">
                  <label className="text-xs font-medium text-slate-500">Seleccionar prestación</label>
                  <select
                    value={pPrestacionCategory}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPPrestacionCategory(next);
                      setPPrestaciones(next ? [next] : []);
                    }}
                    className="h-10 rounded-xl border border-slate-200 px-3"
                  >
                    <option value="">Seleccionar prestación</option>
                    {prestacionRoots.map((opt) => (
                      <option key={`prestation-category-${opt.id}`} value={opt.description}>{pickI18nText(opt.descriptionI18n ?? null, pLang, opt.description)}</option>
                    ))}
                  </select>
                  {!prestacionRoots.length ? <div className="text-xs text-slate-500">No hay categorías con tipo de filtro prestación.</div> : null}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-semibold text-slate-900">Elegir categorías o subcategorías vinculadas con la publicación</div>
                <p className="mt-1 text-xs text-slate-500">Seleccioná categorías y subcategorías relacionadas. Se muestran todas excepto las de tipo prestación.</p>
                <button
                  type="button"
                  onClick={() => setOpenPublicationPanel((prev) => (prev === "category" ? null : "category"))}
                  className="mt-3 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  <span>{pCategorySelections.length || pSubcategorySelections.length ? "Editar categorías vinculadas" : "Seleccionar categorías vinculadas"}</span>
                  {openPublicationPanel === "category" ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                {openPublicationPanel ? <div className="mt-3">{renderCategorySelection(openPublicationPanel)}</div> : null}
                {(pCategorySelections.length || pSubcategorySelections.length) ? (
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Vinculado</div>
                    <div className="mt-2 space-y-1 text-sm text-slate-700">
                      {pCategorySelections.length ? (
                        <div>
                          <span className="font-semibold">Categorías:</span> {pCategorySelections.join(", ")}
                        </div>
                      ) : null}
                      {pSubcategorySelections.length ? (
                        <div>
                          <span className="font-semibold">Subcategorías:</span> {pSubcategorySelections.join(", ")}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-semibold text-slate-900">Lugar de destino (visibilidad)</div>
                <p className="mt-1 text-xs text-slate-500">Seleccioná uno o más países en los que querés mostrar esta prestación en /buscar.</p>
                <div className="mt-3">
                  <CountryMultiSelect
                    label="Países donde se muestra"
                    selected={pPrestacionDestinationCountries}
                    onChange={setPPrestacionDestinationCountries}
                    placeholder="Seleccioná países destino"
                  />
                </div>
              </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-sm font-semibold text-slate-900">Hero de la prestación</div>
                  <p className="mt-1 text-xs text-slate-500">Podés usar una imagen personalizada para el hero del detalle, con título y subtítulo traducibles.</p>
                  <div className="mt-3 grid gap-2">
                  <input value={getLangEditValue(pPrestacionHeroTitleI18n, pLang)} onChange={(e) => {
                    const next = e.target.value;
                    setPPrestacionHeroTitleI18n((prev) => setLangText(prev.es ?? "", prev, pLang, next));
                    setPTitleI18n((prev) => setLangText(prev.es ?? "", prev, pLang, next));
                    if (pLang === "es") setPTitle(next);
                  }} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Título del hero" />
                  <RichTextEditor value={getLangEditValue(pPrestacionHeroSubtitleI18n, pLang)} onChange={(next) => setPPrestacionHeroSubtitleI18n((prev) => setLangText(prev.es ?? "", prev, pLang, next))} placeholder="Subtítulo del hero" minHeightClassName="min-h-[80px]" />
                  <input value={getLangMediaValue(pPrestacionHeroImageI18n, pLang, pPrestacionHeroImage)} onChange={(e) => setPPrestacionHeroImageI18n((prev) => setLangText(prev.es ?? "", prev, pLang, e.target.value))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="URL de imagen del hero (opcional)" />
                  <input type="file" accept={IMAGE_FILE_ACCEPT} onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void uploadPublicationImage(file).then((asset) => setPPrestacionHeroImageI18n((prev) => setLangText(prev.es ?? "", prev, pLang, asset.url))).catch(() => null);
                  }} className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]" />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-sm font-semibold text-slate-900">Bloques informativos bajo hero</div>
                <p className="mt-1 text-xs text-slate-500">Estos bloques se muestran justo debajo del hero en el detalle y son traducibles.</p>
                <div className="mt-3 space-y-3">
                  {pPrestacionHeroInfoBlocks.map((block, idx) => (
                    <div key={`hero-info-${idx}`} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500"><span>Bloque #{idx + 1}</span><button type="button" aria-label="Eliminar bloque" className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50" onClick={() => setPPrestacionHeroInfoBlocks((prev) => prev.length <= 1 ? [createEmptyPrestacionHeroInfoBlock()] : prev.filter((_, i) => i !== idx))}><X className="h-3.5 w-3.5" /></button></div>
                      <input value={getLangEditValue(block.titleI18n, pLang)} onChange={(e) => setPPrestacionHeroInfoBlocks((prev) => prev.map((it, i) => i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title, it.titleI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Título del bloque" />
                      <RichTextEditor value={getLangEditValue(block.textI18n, pLang)} onChange={(next) => setPPrestacionHeroInfoBlocks((prev) => prev.map((it, i) => i === idx ? { ...it, text: pLang === "es" ? next : it.text, textI18n: setLangText(it.text, it.textI18n, pLang, next) } : it))} placeholder="Texto del bloque" minHeightClassName="min-h-[70px]" />
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input type="color" value={block.bgColor} onChange={(e) => setPPrestacionHeroInfoBlocks((prev) => prev.map((it, i) => i === idx ? { ...it, bgColor: e.target.value } : it))} className="h-9 w-12 rounded border border-slate-200" />
                        <input type="color" value={block.textColor} onChange={(e) => setPPrestacionHeroInfoBlocks((prev) => prev.map((it, i) => i === idx ? { ...it, textColor: e.target.value } : it))} className="h-9 w-12 rounded border border-slate-200" />
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => setPPrestacionHeroInfoBlocks((prev) => [...prev, createEmptyPrestacionHeroInfoBlock()])} className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700">+ Agregar bloque informativo</button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-500 text-sm font-semibold text-white">1</span>
                    <div>
                      <div className="text-lg font-semibold text-slate-900">Tarjetas de recursos</div>
                      <p className="text-xs text-slate-500">Tarjetas flexibles con título, subtítulo, imagen, ítems con check y botones. Cada tarjeta puede tener además un bloque de texto con color.</p>
                      <p className="mt-1 text-[11px] text-slate-400">Estás editando contenidos en idioma: <span className="font-semibold uppercase">{pLang}</span>. En imágenes, podés cargar una por idioma; si no cargás una, se usa la de ES.</p>
                    </div>
                </div>
                <div className="mt-4 space-y-3">
                  {pPrestacionResources.map((card, idx) => (
                    <div key={`resource-${idx}`} className="rounded-xl border border-slate-200 p-3">
                      <div className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Tarjeta #{idx + 1}
                        <button type="button" aria-label="Eliminar tarjeta" onClick={() => setPPrestacionResources((prev) => prev.length <= 1 ? [createEmptyPrestacionResource()] : prev.filter((_, i) => i !== idx))} className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"><X className="h-3.5 w-3.5" /></button>
                      </div>
                      <div className="grid gap-2 md:grid-cols-2">
                        <div className="grid gap-1"><label className="text-xs font-medium text-slate-500">Título</label><input value={getLangEditValue(card.titleI18n, pLang)} onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title, it.titleI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Ej: Lima Immigration" /></div>
                        {card.title || card.subtitle || card.image || (card.checkItemsI18n ?? []).length || (card.buttons ?? []).length || card.colorNoteTitle || card.colorNoteText ? (
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            {card.image ? <img src={card.image} alt="preview" className="h-28 w-full rounded-lg object-cover" /> : null}
                            {getLangEditValue(card.titleI18n, pLang) ? <div className="mt-2 text-sm font-semibold text-slate-900">{getLangEditValue(card.titleI18n, pLang)}</div> : null}
                            {getLangEditValue(card.subtitleI18n, pLang) ? <div className="mt-1 text-xs text-slate-600">{getLangEditValue(card.subtitleI18n, pLang)}</div> : null}
                            {(card.checkItemsI18n ?? []).length ? (
                              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                                {(card.checkItemsI18n ?? []).map((itemI18n, i) => <li key={`prev-check-${idx}-${i}`} className="text-emerald-600">✓ {getLangEditValue(itemI18n, pLang)}</li>)}
                              </ul>
                            ) : null}
                            {(card.colorNoteTitle || card.colorNoteText) ? (
                              <div className="mt-2 rounded-lg p-2 text-xs" style={{ backgroundColor: card.colorNoteBgColor || "#EEF2FF", color: card.colorNoteTextColor || "#1E3A8A" }}>
                                {getLangEditValue(card.colorNoteTitleI18n, pLang) ? <div className="font-semibold">{getLangEditValue(card.colorNoteTitleI18n, pLang)}</div> : null}
                                {getLangEditValue(card.colorNoteTextI18n, pLang) ? <div>{getLangEditValue(card.colorNoteTextI18n, pLang)}</div> : null}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="rounded-xl border-2 border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-400">Completá los campos para ver la previa</div>
                        )}
                      </div>
                      <div className="mt-2 grid gap-2">
                        <label className="text-xs font-medium text-slate-500">Subtítulo</label><input value={getLangEditValue(card.subtitleI18n, pLang)} onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, subtitle: pLang === "es" ? e.target.value : it.subtitle, subtitleI18n: setLangText(it.subtitle, it.subtitleI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Ej: Tu guía de visa personalizada" />
                        <label className="text-xs font-medium text-slate-500">Imagen (URL)</label><input value={getLangMediaValue(card.imageI18n, pLang, card.image)} onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, image: pLang === "es" ? e.target.value : it.image, imageI18n: setLangText(it.image, it.imageI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="https://..." />
                        <input
                          type="file"
                          accept={IMAGE_FILE_ACCEPT}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            void uploadPublicationImage(file).then((asset) => {
                              setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, image: pLang === "es" ? asset.url : it.image, imageI18n: setLangText(it.image, it.imageI18n, pLang, asset.url) } : it));
                            }).catch(() => null);
                          }}
                          className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPPrestacionResources((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? { ...it, image: "", imageI18n: setLangText("", it.imageI18n, pLang, "") }
                                  : it
                              )
                            )
                          }
                          className="h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600"
                        >
                          Quitar imagen
                        </button>
                      </div>
                      <div className="mt-3">
                        <label className="text-xs font-medium text-slate-500">Ítems con check</label>
                        <div className="mt-1 flex gap-2">
                          <input onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.parentElement?.querySelector("button")?.click(); } }} value={resourceItemDrafts[idx] ?? ""} onChange={(e) => setResourceItemDrafts((prev) => ({ ...prev, [idx]: e.target.value }))} className="h-9 flex-1 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Agregar ítem..." />
                          <button type="button" onClick={() => {
                            const value = (resourceItemDrafts[idx] ?? "").trim();
                            if (!value) return;
                            setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, checkItems: [...(it.checkItems ?? []), pLang === "es" ? value : ""], checkItemsI18n: [...(it.checkItemsI18n ?? []), setLangText("", { es: "" }, pLang, value)] } : it));
                            setResourceItemDrafts((prev) => ({ ...prev, [idx]: "" }));
                          }} className="h-9 w-9 rounded-lg border border-slate-200">+</button>
                        </div>
                        <div className="mt-2 grid gap-2">
                          {(card.checkItemsI18n ?? []).map((itemI18n, itemIdx) => (
                            <div key={`item-${itemIdx}`} className="grid grid-cols-[1fr_auto] gap-2">
                              <input
                                value={getLangEditValue(itemI18n, pLang)}
                                onChange={(e) =>
                                  setPPrestacionResources((prev) =>
                                    prev.map((it, i) => {
                                      if (i !== idx) return it;
                                      const nextI18n = [...(it.checkItemsI18n ?? [])];
                                      const current = nextI18n[itemIdx] ?? { es: it.checkItems?.[itemIdx] ?? "" };
                                      nextI18n[itemIdx] = setLangText(it.checkItems?.[itemIdx] ?? "", current, pLang, e.target.value);
                                      const nextChecks = [...(it.checkItems ?? [])];
                                      if (pLang === "es") nextChecks[itemIdx] = e.target.value;
                                      return { ...it, checkItems: nextChecks, checkItemsI18n: nextI18n };
                                    })
                                  )
                                }
                                className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                                placeholder={`Ítem con check (${pLang.toUpperCase()})`}
                              />
                              <button type="button" aria-label="Eliminar ítem" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-500" onClick={() => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, checkItems: (it.checkItems ?? []).filter((_, j) => j !== itemIdx), checkItemsI18n: (it.checkItemsI18n ?? []).filter((_, j) => j !== itemIdx) } : it))}><X className="h-3.5 w-3.5" /></button>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="mt-3 text-xs font-medium text-slate-500">Botones ({(card.buttons ?? []).length}/2)</div><div className="mt-2 grid gap-2 md:grid-cols-[1fr_140px]">
                        <input value={getLangEditValue(resourceButtonDrafts[idx]?.labelI18n, pLang)} onChange={(e) => setResourceButtonDrafts((prev) => ({ ...prev, [idx]: { label: pLang === "es" ? e.target.value : prev[idx]?.label ?? "", labelI18n: setLangText(prev[idx]?.label ?? "", prev[idx]?.labelI18n, pLang, e.target.value), url: prev[idx]?.url ?? "", style: prev[idx]?.style ?? "primary", bgColor: prev[idx]?.bgColor ?? "#2563EB", textColor: prev[idx]?.textColor ?? "#FFFFFF" } }))} className="h-9 rounded-xl border border-slate-200 px-3 text-sm" placeholder={`Texto del botón (${pLang.toUpperCase()})`} />
                        <select value={(resourceButtonDrafts[idx]?.style ?? "primary")} onChange={(e) => setResourceButtonDrafts((prev) => ({ ...prev, [idx]: { label: prev[idx]?.label ?? "", labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" }, url: prev[idx]?.url ?? "", style: e.target.value === "secondary" ? "secondary" : "primary", bgColor: prev[idx]?.bgColor ?? "#2563EB", textColor: prev[idx]?.textColor ?? "#FFFFFF" } }))} className="h-9 rounded-xl border border-slate-200 px-3 text-sm">
                          <option value="primary">Primario</option>
                          <option value="secondary">Secundario</option>
                        </select>
                        <input value={(resourceButtonDrafts[idx]?.url ?? "")} onChange={(e) => setResourceButtonDrafts((prev) => ({ ...prev, [idx]: { label: prev[idx]?.label ?? "", labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" }, url: e.target.value, style: prev[idx]?.style ?? "primary", bgColor: prev[idx]?.bgColor ?? "#2563EB", textColor: prev[idx]?.textColor ?? "#FFFFFF" } }))} className="h-9 rounded-xl border border-slate-200 px-3 text-sm md:col-span-1" placeholder="URL destino (afiliado u otro)" />
                        <button type="button" onClick={() => {
                          const draft = resourceButtonDrafts[idx] ?? { label: "", labelI18n: { es: "" }, url: "", style: "primary" as const, bgColor: "#2563EB", textColor: "#FFFFFF" };
                          const translatedLabel = firstNonEmptyI18n(draft.labelI18n, draft.label);
                          if (!translatedLabel.trim() || !draft.url.trim()) return;
                          if ((card.buttons ?? []).length >= 2) return;
                          setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, buttons: [...(it.buttons ?? []), { label: translatedLabel.trim(), labelI18n: setLangText(draft.label, draft.labelI18n, pLang, translatedLabel.trim()), url: draft.url.trim(), style: draft.style, bgColor: draft.bgColor, textColor: draft.textColor }] } : it));
                          setResourceButtonDrafts((prev) => ({ ...prev, [idx]: { label: "", labelI18n: { es: "" }, url: "", style: "primary", bgColor: "#2563EB", textColor: "#FFFFFF" } }));
                        }} className="h-9 rounded-lg border border-slate-200 text-sm">+</button>
                      </div>
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <div className="grid gap-1"><label className="text-[11px] text-slate-500">Color botón</label><input type="color" value={(resourceButtonDrafts[idx]?.bgColor ?? "#2563EB")} onChange={(e) => setResourceButtonDrafts((prev) => ({ ...prev, [idx]: { label: prev[idx]?.label ?? "", labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" }, url: prev[idx]?.url ?? "", style: prev[idx]?.style ?? "primary", bgColor: e.target.value, textColor: prev[idx]?.textColor ?? "#FFFFFF" } }))} className="h-9 w-12 rounded border border-slate-200" /></div>
                        <div className="grid gap-1"><label className="text-[11px] text-slate-500">Color texto</label><input type="color" value={(resourceButtonDrafts[idx]?.textColor ?? "#FFFFFF")} onChange={(e) => setResourceButtonDrafts((prev) => ({ ...prev, [idx]: { label: prev[idx]?.label ?? "", labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" }, url: prev[idx]?.url ?? "", style: prev[idx]?.style ?? "primary", bgColor: prev[idx]?.bgColor ?? "#2563EB", textColor: e.target.value } }))} className="h-9 w-12 rounded border border-slate-200" /></div>
                      </div>
                      {(card.buttons ?? []).length ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {card.buttons.map((btn, btnIdx) => (
                            <span key={`${getLangEditValue(btn.labelI18n, pLang)}-${btnIdx}`} className="rounded-lg px-2 py-1 text-xs shadow-sm" style={{ backgroundColor: btn.bgColor || (btn.style === "secondary" ? "#FFFFFF" : "#2563EB"), color: btn.textColor || (btn.style === "secondary" ? "#1D4ED8" : "#FFFFFF"), border: btn.style === "secondary" ? "1px solid #C7D2FE" : "1px solid transparent" }}>{getLangEditValue(btn.labelI18n, pLang)}<button type="button" aria-label="Quitar botón" className="ml-2 inline-flex align-middle" onClick={() => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, buttons: (it.buttons ?? []).filter((_, j) => j !== btnIdx) } : it))}><X className="h-3 w-3" /></button></span>
                          ))}
                        </div>
                      ) : null}
                      {(card.buttons ?? []).length ? (
                        <div className="mt-2 grid gap-2">
                          {card.buttons.map((btn, btnIdx) => (
                            <input
                              key={`btn-label-${idx}-${btnIdx}`}
                              value={getLangEditValue(btn.labelI18n, pLang)}
                              onChange={(e) =>
                                setPPrestacionResources((prev) =>
                                  prev.map((it, i) => {
                                    if (i !== idx) return it;
                                    return {
                                      ...it,
                                      buttons: (it.buttons ?? []).map((b, j) =>
                                        j === btnIdx
                                          ? {
                                              ...b,
                                              label: pLang === "es" ? e.target.value : b.label,
                                              labelI18n: setLangText(b.label, b.labelI18n, pLang, e.target.value),
                                            }
                                          : b
                                      ),
                                    };
                                  })
                                )
                              }
                              className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                              placeholder={`Texto del botón #${btnIdx + 1} (${pLang.toUpperCase()})`}
                            />
                          ))}
                        </div>
                      ) : null}
                      {(card.colorNoteTitle || card.colorNoteText) ? (
                        <div className="mt-3 grid gap-2">
                          <input value={getLangEditValue(card.colorNoteTitleI18n, pLang)} onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, colorNoteTitle: pLang === "es" ? e.target.value : it.colorNoteTitle, colorNoteTitleI18n: setLangText(it.colorNoteTitle ?? "", it.colorNoteTitleI18n, pLang, e.target.value) } : it))} className="h-9 rounded-xl border border-slate-200 px-3 text-sm" placeholder="Título del bloque de color" />
                          <RichTextEditor value={getLangEditValue(card.colorNoteTextI18n, pLang)} onChange={(next) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, colorNoteText: pLang === "es" ? next : it.colorNoteText, colorNoteTextI18n: setLangText(it.colorNoteText ?? "", it.colorNoteTextI18n, pLang, next) } : it))} placeholder="Texto del bloque de color" minHeightClassName="min-h-[70px]" />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input type="color" value={card.colorNoteBgColor ?? "#EEF2FF"} onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, colorNoteBgColor: e.target.value } : it))} className="h-9 w-12 rounded border border-slate-200" />
                            <input type="color" value={card.colorNoteTextColor ?? "#1E3A8A"} onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, colorNoteTextColor: e.target.value } : it))} className="h-9 w-12 rounded border border-slate-200" />
                          </div>
                        </div>
                      ) : null}
                      <button type="button" onClick={() => setPPrestacionResources((prev) => prev.map((it, i) => i === idx ? { ...it, colorNoteTitle: it.colorNoteTitle || "Título", colorNoteText: it.colorNoteText || "Texto destacado", colorNoteBgColor: it.colorNoteBgColor || "#EEF2FF", colorNoteTextColor: it.colorNoteTextColor || "#1E3A8A" } : it))} className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">Agregar bloque de texto con color a esta tarjeta</button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => setPPrestacionResources((prev) => [...prev, createEmptyPrestacionResource()])} className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700">+ Agregar tarjeta de recurso</button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-500 text-sm font-semibold text-white">2</span>
                  <div>
                    <div className="text-lg font-semibold text-slate-900">Pasos de uso / Cómo funciona</div>
                    <p className="text-xs text-slate-500">Guía paso a paso para mostrar en la pantalla de detalle.</p>
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vista previa de pasos</div>
                  <div className="mt-3 space-y-3">
                    {pPrestacionSteps.map((step, idx) => (
                      <div key={`step-preview-${idx}`} className="flex gap-3">
                        <div className="grid h-7 w-7 place-items-center rounded-full bg-indigo-600 text-xs font-semibold text-white">{idx + 1}</div>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{getLangEditValue(step.titleI18n, pLang) || `Paso ${idx + 1}`}</div>
                          <div className="text-xs text-slate-600">{getLangEditValue(step.subtitleI18n, pLang) || "Descripción del paso..."}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-3 space-y-3">
                  {pPrestacionSteps.map((step, idx) => (
                    <div key={`step-${idx}`} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500"><span>Paso {idx + 1}</span><button type="button" aria-label="Eliminar paso" className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50" onClick={() => setPPrestacionSteps((prev) => prev.length <= 1 ? [createEmptyPrestacionStep()] : prev.filter((_, i) => i !== idx))}><X className="h-3.5 w-3.5" /></button></div>
                      <input value={getLangEditValue(step.titleI18n, pLang)} onChange={(e) => setPPrestacionSteps((prev) => prev.map((it, i) => i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title, it.titleI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Título del paso" />
                      <RichTextEditor value={getLangEditValue(step.subtitleI18n, pLang)} onChange={(next) => setPPrestacionSteps((prev) => prev.map((it, i) => i === idx ? { ...it, subtitle: pLang === "es" ? next : it.subtitle, subtitleI18n: setLangText(it.subtitle, it.subtitleI18n, pLang, next) } : it))} placeholder="Descripción del paso..." minHeightClassName="min-h-[70px]" />
                      <input value={getLangMediaValue(step.imageI18n, pLang, step.image ?? "")} onChange={(e) => setPPrestacionSteps((prev) => prev.map((it, i) => i === idx ? { ...it, image: pLang === "es" ? e.target.value : it.image, imageI18n: setLangText(it.image ?? "", it.imageI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Imagen URL (opcional)" />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void uploadPublicationImage(file).then((asset) => {
                            setPPrestacionSteps((prev) => prev.map((it, i) => i === idx ? { ...it, image: pLang === "es" ? asset.url : it.image, imageI18n: setLangText(it.image ?? "", it.imageI18n, pLang, asset.url) } : it));
                          }).catch(() => null);
                        }}
                        className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPPrestacionSteps((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, image: "", imageI18n: setLangText("", it.imageI18n, pLang, "") }
                                : it
                            )
                          )
                        }
                        className="h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600"
                      >
                        Quitar imagen
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => setPPrestacionSteps((prev) => [...prev, createEmptyPrestacionStep()])} className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700">+ Agregar paso</button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-500 text-sm font-semibold text-white">3</span>
                  <div>
                    <div className="text-lg font-semibold text-slate-900">Preguntas frecuentes (FAQs)</div>
                    <p className="text-xs text-slate-500">Se muestran como acordeón en la pantalla de detalle.</p>
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vista previa de FAQs</div>
                  <div className="mt-2 space-y-2">
                    {pPrestacionFaqs.map((faq, idx) => (
                      <details key={`faq-preview-${idx}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                        <summary className="cursor-pointer font-semibold text-slate-900">{getLangEditValue(faq.questionI18n, pLang) || `Q${idx + 1}`}</summary>
                        {getLangEditValue(faq.answerI18n, pLang) ? <div className="mt-2 text-slate-600">{getLangEditValue(faq.answerI18n, pLang)}</div> : null}
                      </details>
                    ))}
                  </div>
                </div>
                <div className="mt-3 space-y-3">
                  {pPrestacionFaqs.map((faq, idx) => (
                    <div key={`faq-${idx}`} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500"><span>Q{idx + 1}</span><button type="button" aria-label="Eliminar pregunta" className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50" onClick={() => setPPrestacionFaqs((prev) => prev.length <= 1 ? [createEmptyPrestacionFaq()] : prev.filter((_, i) => i !== idx))}><X className="h-3.5 w-3.5" /></button></div>
                      <input value={getLangEditValue(faq.questionI18n, pLang)} onChange={(e) => setPPrestacionFaqs((prev) => prev.map((it, i) => i === idx ? { ...it, question: pLang === "es" ? e.target.value : it.question, questionI18n: setLangText(it.question, it.questionI18n, pLang, e.target.value) } : it))} className="h-10 rounded-xl border border-slate-200 px-3" placeholder="Pregunta frecuente..." />
                      <RichTextEditor value={getLangEditValue(faq.answerI18n, pLang)} onChange={(next) => setPPrestacionFaqs((prev) => prev.map((it, i) => i === idx ? { ...it, answer: pLang === "es" ? next : it.answer, answerI18n: setLangText(it.answer, it.answerI18n, pLang, next) } : it))} placeholder="Respuesta..." minHeightClassName="min-h-[80px]" />
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => setPPrestacionFaqs((prev) => [...prev, createEmptyPrestacionFaq()])} className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700">+ Agregar pregunta frecuente</button>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-lg font-semibold text-slate-900">También te puede interesar</div>
                <p className="mt-1 text-xs text-slate-500">Seleccioná publicaciones para mostrar en carrusel al final del detalle.</p>
                <div className="mt-3 grid gap-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      value={pPrestacionRelatedSearch}
                      onChange={(e) => setPPrestacionRelatedSearch(e.target.value)}
                      placeholder="Buscar publicación..."
                      className="h-10 rounded-xl border border-slate-200 px-3"
                    />
                    <select
                      value={pPrestacionRelatedCategory}
                      onChange={(e) => setPPrestacionRelatedCategory(e.target.value)}
                      className="h-10 rounded-xl border border-slate-200 px-3"
                    >
                      <option value="todas">Todas las categorías</option>
                      {Array.from(new Set(publications.map((pub) => String(pub.category ?? "").trim()).filter(Boolean))).map((category) => (
                        <option key={`related-cat-${category}`} value={category}>{category}</option>
                      ))}
                    </select>
                  </div>
                  <select
                    value=""
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!id) return;
                      setPPrestacionRelatedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
                    }}
                    className="h-10 rounded-xl border border-slate-200 px-3"
                  >
                    <option value="">Agregar publicación relacionada</option>
                    {publications
                      .filter((pub) => pub.id !== editingId)
                      .filter((pub) => pPrestacionRelatedCategory === "todas" || String(pub.category ?? "").trim() === pPrestacionRelatedCategory)
                      .filter((pub) =>
                        String(pub.title ?? "")
                          .toLowerCase()
                          .includes(pPrestacionRelatedSearch.toLowerCase().trim())
                      )
                      .slice(0, 80)
                      .map((pub) => (
                      <option key={`related-${pub.id}`} value={pub.id}>{pub.title}</option>
                    ))}
                  </select>
                  <div className="flex flex-wrap gap-2">
                    {pPrestacionRelatedIds.map((id) => {
                      const pub = publications.find((item) => item.id === id);
                      return (
                        <span key={id} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700">
                          {pub?.title || id}
                          <button type="button" aria-label="Quitar publicación relacionada" className="ml-2 inline-flex align-middle text-red-500" onClick={() => setPPrestacionRelatedIds((prev) => prev.filter((entry) => entry !== id))}><X className="h-3 w-3" /></button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            {activeDraftQueueIndex !== null ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveCurrentDraftBackToQueue}
                  className="h-11 inline-flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-600 px-5 text-sm font-bold text-white hover:bg-amber-700 transition cursor-pointer shadow-sm"
                  title="Guardar las ediciones en este borrador de la lista escrapeada"
                >
                  <span>💾 Guardar publicación en lista</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPublicationEditor(false);
                    setActiveDraftQueueIndex(null);
                    setEditingId(null);
                    setAiModalOpen(true);
                  }}
                  className="h-11 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-xs"
                >
                  <span>← Volver a la lista</span>
                </button>
              </>
            ) : null}
            <button
              onClick={createPublication}
              className="h-11 rounded-xl bg-[#00A9C6] px-6 text-sm font-semibold text-white hover:bg-[#0095AE] disabled:cursor-not-allowed disabled:opacity-70"
              disabled={savingPublication}
            >
              {savingPublication
                ? (translatingAll ? "Traduciendo y publicando..." : "Guardando...")
                : editingId
                  ? "Guardar cambios"
                  : activeDraftQueueIndex !== null
                    ? "Publicar directamente en la web"
                    : "Crear publicación"}
            </button>
            <button
              type="button"
              disabled={translatingAll || translatingField === "all"}
              onClick={handleTranslateAllFields}
              className="h-11 inline-flex items-center gap-2 rounded-xl border border-cyan-300 bg-cyan-50 px-5 text-sm font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50 cursor-pointer"
            >
              {translatingAll || translatingField === "all" ? (
                <RotateCw className="h-4 w-4 text-cyan-600 animate-spin" />
              ) : (
                <Languages className="h-4 w-4 text-cyan-600" />
              )}
              {translatingAll || translatingField === "all" ? "Traduciendo todo..." : "🌐 Traducir todo a multilenguaje (EN, PT, IT)"}
            </button>
            {editingId ? (
              <button
                onClick={cancelEdit}
                className="h-11 rounded-xl border border-slate-200 px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar edición
              </button>
            ) : null}
            {saveMessage ? (
              <span className="text-sm font-medium text-emerald-600">{saveMessage}</span>
            ) : null}
          </div>
        </div>
      </div>
    </div>

          ) : null}

          {!isNewPublicationPage ? (
          <>
          {!showPublicationEditor && saveMessage && <p role="status" className="mt-3 text-emerald-700">{saveMessage}</p>}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Total</p><p className="mt-2 text-3xl font-bold text-slate-800">{offerPublications.length}</p><p className="text-xs text-slate-500">{activePublications.length} activas · {Math.max(offerPublications.length - activePublications.length, 0)} no activas{prestacionPublications.length > 0 ? ` · +${prestacionPublications.length} prestaciones` : ""}</p></div>
            <div className="rounded-2xl border border-violet-100 bg-violet-50 p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-widest text-violet-500">Pagas</p><p className="mt-2 text-3xl font-bold text-violet-700">{paidPublications.length}</p></div>
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">Gratis</p><p className="mt-2 text-3xl font-bold text-emerald-700">{freePublications}</p></div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <StatsChartCard title="Publicaciones: pagas vs gratis" labelA="Pagas" labelB="Gratis" colorA="#10b981" colorB="#a7f3d0" getData={publicationsData} />
            <StatsChartCard title="Denuncias por período" labelA="Denuncias" colorA="#f43f5e" getData={reportsData} single />
          </div>

          <div ref={publicationsListContainerRef} className="mt-8 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            {/* Tabs superiores de Publicaciones / Denuncias y filtros de estado */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
                <button
                  type="button"
                  onClick={() => { setPublicationTab("publicaciones"); setPublicationCurrentPage(1); }}
                  className={`rounded-md px-3 py-1.5 font-medium transition cursor-pointer ${publicationTab === "publicaciones" ? "bg-white text-slate-800 shadow" : "text-slate-500 hover:text-slate-800"}`}
                >
                  Publicaciones
                </button>
                <button
                  type="button"
                  onClick={() => setPublicationTab("denuncias")}
                  className={`rounded-md px-3 py-1.5 font-medium transition cursor-pointer ${publicationTab === "denuncias" ? "bg-white text-slate-800 shadow" : "text-slate-500 hover:text-slate-800"}`}
                >
                  Denuncias
                </button>
              </div>

              {publicationTab === "publicaciones" && (
                <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPublicationFeatureFilter("todas");
                      setPublicationCurrentPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1.5 font-semibold transition cursor-pointer ${
                      publicationFeatureFilter === "todas"
                        ? "bg-white text-slate-800 shadow-xs"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    Todas ({baseFilteredByCountry.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPublicationFeatureFilter("partner");
                      setPublicationCurrentPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1.5 font-semibold transition inline-flex items-center gap-1 cursor-pointer ${
                      publicationFeatureFilter === "partner"
                        ? "bg-cyan-600 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    <span>Solo Partner ({baseFilteredByCountry.filter(isPartnerPublication).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPublicationFeatureFilter("destacadas");
                      setPublicationCurrentPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1.5 font-semibold transition inline-flex items-center gap-1 cursor-pointer ${
                      publicationFeatureFilter === "destacadas"
                        ? "bg-amber-500 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    <span>Solo Destacadas ({baseFilteredByCountry.filter(isFeaturedPublication).length})</span>
                  </button>
                </div>
              )}
            </div>

            {/* Grid de Filtros (Izquierda) y Botones de Acción (Derecha) perfectamente alineados por fila */}
            <div className="mb-6 grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-2.5 items-center">
              {/* FILA 1: Selector de Países <---> Botón + Nueva */}
              <div className="w-full relative z-30" ref={countryDropdownRef}>
                <button
                  type="button"
                  onClick={() => setCountryDropdownOpen((prev) => !prev)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 font-medium cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 truncate">
                    {publicationCountryFilter === "todos" ? (
                      <>
                        <span className="text-sm shrink-0">🌍</span>
                        <span className="truncate">Todos los países ({publications.filter((p) => isOfferPublication(p)).length})</span>
                      </>
                    ) : (
                      <>
                        <CountryFlagIcon country={publicationCountryFilter} />
                        <span className="truncate">
                          {publicationCountryFilter} ({availablePublicationCountries.find((c) => c.country.toLowerCase() === publicationCountryFilter.toLowerCase())?.count ?? 0})
                        </span>
                      </>
                    )}
                  </span>
                  <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${countryDropdownOpen ? "rotate-180" : ""}`} />
                </button>

                {countryDropdownOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-full bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 p-2.5 max-h-[380px] overflow-y-auto flex flex-col gap-1.5">
                    {/* Opción: Todos los países */}
                    <button
                      type="button"
                      onClick={() => {
                        setPublicationCountryFilter("todos");
                        setPublicationCurrentPage(1);
                        setCountryDropdownOpen(false);
                      }}
                      className={`w-full text-left rounded-xl border p-2.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                        publicationCountryFilter === "todos"
                          ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/50 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-sm shrink-0">🌍</span>
                        <span>Todos los países</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 font-bold">
                        {publications.filter((p) => isOfferPublication(p)).length}
                      </span>
                    </button>

                    {/* Lista de países con sus banderitas */}
                    {availablePublicationCountries.map(({ country, count }) => {
                      const isSelected = publicationCountryFilter.toLowerCase() === country.toLowerCase();
                      return (
                        <button
                          key={`country-opt-${country}`}
                          type="button"
                          onClick={() => {
                            setPublicationCountryFilter(country);
                            setPublicationCurrentPage(1);
                            setCountryDropdownOpen(false);
                          }}
                          className={`w-full text-left rounded-xl border p-2.5 text-xs font-medium transition flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92] font-semibold"
                              : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <CountryFlagIcon country={country} />
                            <span className="truncate">{country}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-bold">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={openNewPublicationEditor}
                className="h-10 w-full inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 shadow-xs transition cursor-pointer"
              >
                + Nueva
              </button>

              {/* FILA 2: Selector de Categorías con acordeón de Otras Categorías <---> Botón Generar con IA / Web Scraper */}
              <div className="w-full relative z-20" ref={categoryDropdownRef}>
                <button
                  type="button"
                  onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 font-medium cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {publicationCategoryFilter === "todas"
                      ? `Todas las categorías (${publications.filter((p) => isOfferPublication(p)).length})`
                      : `${publicationCategoryFilter} (${getCategoryPubCount(publicationCategoryFilter)})`}
                  </span>
                  <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${categoryDropdownOpen ? "rotate-180" : ""}`} />
                </button>

                {categoryDropdownOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-full bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 p-2.5 space-y-2 max-h-[380px] overflow-y-auto">
                    {/* Opción: Todas las categorías */}
                    <button
                      type="button"
                      onClick={() => {
                        setPublicationCategoryFilter("todas");
                        setPublicationCurrentPage(1);
                        setCategoryDropdownOpen(false);
                      }}
                      className={`w-full text-left rounded-xl border p-2.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                        publicationCategoryFilter === "todas"
                          ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/50 hover:bg-slate-50"
                      }`}
                    >
                      <span>Todas las categorías</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 font-bold">
                        {publications.filter((p) => isOfferPublication(p)).length}
                      </span>
                    </button>

                    {/* Categorías principales */}
                    {primaryCategories.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                          Categorías principales
                        </div>
                        <div className="flex flex-col gap-1.5">
                          {primaryCategories.map((c) => {
                            const count = getCategoryPubCount(c.description);
                            const isSelected = publicationCategoryFilter === c.description;
                            return (
                              <button
                                key={`prim-${c.id || c.description}`}
                                type="button"
                                onClick={() => {
                                  setPublicationCategoryFilter(c.description);
                                  setPublicationCurrentPage(1);
                                  setCategoryDropdownOpen(false);
                                }}
                                className={`w-full text-left rounded-xl border p-2.5 text-xs font-medium transition flex items-center justify-between gap-2 cursor-pointer ${
                                  isSelected
                                    ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92] font-semibold"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                                }`}
                              >
                                <span className="truncate">{c.description}</span>
                                <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-bold">
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Otras categorías (acordeón expandible) */}
                    {otherCategories.length > 0 && (
                      <div className="border-t border-slate-100 pt-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOtherCategoriesExpanded((prev) => !prev);
                          }}
                          className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                        >
                          <span>Otras categorías ({otherCategories.length})</span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                              otherCategoriesExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {otherCategoriesExpanded && (
                          <div className="flex flex-col gap-1.5 mt-2 animate-in fade-in duration-200">
                            {otherCategories.map((c) => {
                              const count = getCategoryPubCount(c.description);
                              const isSelected = publicationCategoryFilter === c.description;
                              return (
                                <button
                                  key={`oth-${c.id || c.description}`}
                                  type="button"
                                  onClick={() => {
                                    setPublicationCategoryFilter(c.description);
                                    setPublicationCurrentPage(1);
                                    setCategoryDropdownOpen(false);
                                  }}
                                  className={`w-full text-left rounded-xl border p-2.5 text-xs font-medium transition flex items-center justify-between gap-2 cursor-pointer ${
                                    isSelected
                                      ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92] font-semibold"
                                      : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                                  }`}
                                >
                                  <span className="truncate">{c.description}</span>
                                  <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-bold">
                                    {count}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAiModalOpen(true)}
                className="h-10 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00A9C6] px-4 text-sm font-semibold text-white hover:bg-[#0095AE] shadow-xs transition cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>Generar con IA / Web Scraper</span>
              </button>

              {/* FILA 3: Selector de Estado + Selector de Tipos + Buscar */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full relative z-10 lg:col-span-2">
                {/* Selector personalizado de Estado */}
                <div className="relative w-full sm:w-48 shrink-0" ref={statusDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setStatusDropdownOpen((prev) => !prev)}
                    className={`h-10 w-full rounded-xl border bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#00A9C6]/30 font-medium cursor-pointer flex items-center justify-between gap-2 ${
                      publicationStatusFilter !== "todos"
                        ? "border-[#00A9C6] text-[#007D92]"
                        : "border-slate-200 text-slate-700"
                    }`}
                  >
                    <span className="truncate">
                      {publicationStatusFilter === "todos"
                        ? `Estado: Todos (${statusFilterCounts.todos})`
                        : publicationStatusFilter === "active"
                          ? `Activo (${statusFilterCounts.active})`
                          : publicationStatusFilter === "draft"
                            ? `Borrador (${statusFilterCounts.draft})`
                            : publicationStatusFilter === "paused"
                              ? `Pausado (${statusFilterCounts.paused})`
                              : publicationStatusFilter === "hidden"
                                ? `Oculto (${statusFilterCounts.hidden})`
                                : `Vencidas (${statusFilterCounts.expired})`}
                    </span>
                    <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${statusDropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  {statusDropdownOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-full min-w-[210px] bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 p-2 space-y-1.5">
                      {(
                        [
                          { value: "todos", label: "Todos los estados", count: statusFilterCounts.todos, dot: "bg-slate-400" },
                          { value: "active", label: "Activo", count: statusFilterCounts.active, dot: "bg-emerald-500" },
                          { value: "draft", label: "Borrador", count: statusFilterCounts.draft, dot: "bg-amber-500" },
                          { value: "paused", label: "Pausado", count: statusFilterCounts.paused, dot: "bg-orange-500" },
                          { value: "hidden", label: "Oculto", count: statusFilterCounts.hidden, dot: "bg-slate-500" },
                          { value: "expired", label: "Vencidas", count: statusFilterCounts.expired, dot: "bg-rose-500" },
                        ] as const
                      ).map((opt) => {
                        const isSelected = publicationStatusFilter === opt.value;
                        return (
                          <button
                            key={`status-opt-${opt.value}`}
                            type="button"
                            onClick={() => {
                              setPublicationStatusFilter(opt.value);
                              setPublicationCurrentPage(1);
                              setStatusDropdownOpen(false);
                            }}
                            className={`w-full text-left rounded-xl border p-2.5 text-xs transition flex items-center justify-between gap-2 cursor-pointer ${
                              isSelected
                                ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92] font-semibold"
                                : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5 font-medium"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                              <span>{opt.label}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 font-bold">
                              {opt.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Selector personalizado de Tipos */}
                <div className="relative w-full sm:w-44 shrink-0" ref={typeDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setTypeDropdownOpen((prev) => !prev)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 font-medium cursor-pointer flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      {publicationTypeFilter === "todas"
                        ? `Todos los tipos (${typeFilterCounts.all})`
                        : publicationTypeFilter === "publicacion"
                        ? `Publicaciones (${typeFilterCounts.pub})`
                        : `Prestaciones (${typeFilterCounts.prest})`}
                    </span>
                    <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200 ${typeDropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  {typeDropdownOpen && (
                    <div className="absolute left-0 top-full mt-1.5 w-56 sm:w-64 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 p-2 flex flex-col gap-1.5 animate-in fade-in duration-150">
                      <button
                        type="button"
                        onClick={() => {
                          setPublicationTypeFilter("todas");
                          setPublicationCurrentPage(1);
                          setTypeDropdownOpen(false);
                        }}
                        className={`w-full text-left rounded-xl border p-2.5 text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                          publicationTypeFilter === "todas"
                            ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/50 hover:bg-slate-50"
                        }`}
                      >
                        <span>Todos los tipos</span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 font-bold">
                          {typeFilterCounts.all}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPublicationTypeFilter("publicacion");
                          setPublicationCurrentPage(1);
                          setTypeDropdownOpen(false);
                        }}
                        className={`w-full text-left rounded-xl border p-2.5 text-xs font-medium transition flex items-center justify-between cursor-pointer ${
                          publicationTypeFilter === "publicacion"
                            ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92] font-semibold"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                        }`}
                      >
                        <span>Publicaciones</span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-bold">
                          {typeFilterCounts.pub}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPublicationTypeFilter("prestacion");
                          setPublicationCurrentPage(1);
                          setTypeDropdownOpen(false);
                        }}
                        className={`w-full text-left rounded-xl border p-2.5 text-xs font-medium transition flex items-center justify-between cursor-pointer ${
                          publicationTypeFilter === "prestacion"
                            ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92] font-semibold"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                        }`}
                      >
                        <span>Prestaciones</span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 font-bold">
                          {typeFilterCounts.prest}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Input de Búsqueda */}
                <div className="relative flex-1 min-w-0">
                  <input
                    value={publicationSearch}
                    onChange={(event) => {
                      setPublicationSearch(event.target.value);
                      setPublicationCurrentPage(1);
                    }}
                    placeholder="Buscar por título, código (ej: PU-1-arg, PR-2-esp), país..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30 font-medium placeholder:text-slate-400"
                  />
                  {publicationSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setPublicationSearch("");
                        setPublicationCurrentPage(1);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-lg font-semibold text-slate-900">
                {publicationTab === "denuncias" ? "Denuncias recibidas" : "Últimas publicaciones"}
              </div>
              {publicationTab === "publicaciones" && filteredPublications.length > 0 && (
                <div className="text-xs text-slate-500 font-medium">
                  Mostrando {(safePublicationPage - 1) * PUBLICATIONS_PER_PAGE + 1} - {Math.min(safePublicationPage * PUBLICATIONS_PER_PAGE, filteredPublications.length)} de {filteredPublications.length} publicaciones
                </div>
              )}
            </div>
            <div className="mt-3 space-y-3">
            {publicationTab === "denuncias" ? filteredReports.map((report) => {
              const isOpen = Boolean(expandedReports[report.id]);
              const isFeedback = String(report.reason ?? "").toLowerCase() === "feedback" || String(report.publicationId ?? "") === "feedback-general";
              const reportedPublication = publicationsById.get(String(report.publicationId ?? ""));
              const reportedPath = reportedPublication?.primaryGroupKey === "prestacion"
                ? `/prestaciones/${encodeURIComponent(report.publicationId)}`
                : `/publicacion/${encodeURIComponent(report.publicationId)}`;
              return (
                <div key={report.id} className="rounded-2xl border border-rose-100 bg-white p-4">
                  <button
                    type="button"
                    onClick={() => setExpandedReports((prev) => ({ ...prev, [report.id]: !prev[report.id] }))}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {normalizeVisibleText(isFeedback ? "Feedback general" : (report.publicationTitle || "Publicación sin título"))}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          Publicación ID:{" "}
                          <strong className="font-mono font-bold text-slate-900">
                            {reportedPublication ? formatPublicationCode(reportedPublication) : normalizeVisibleText(report.publicationId || "-")}
                          </strong>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">Denunciante: {normalizeVisibleText(report.fullName || "-")} · {normalizeVisibleText(report.email || "-")} · {normalizeVisibleText(report.contact || "-")}</div>
                      </div>
                      <span className="text-xs font-semibold text-rose-600">{isOpen ? "Ocultar" : "Ver detalle"}</span>
                    </div>
                  </button>

                  {isOpen ? (
                    <>
                      <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{report.details || "-"}</div>
                      {report.publicationId && !isFeedback ? (
                        <a
                          href={reportedPath}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Abrir publicación denunciada
                        </a>
                      ) : null}
                      <div className="mt-2 text-xs text-rose-600">{normalizeVisibleText(report.reason || "Denuncia")} · {report.createdAt ? new Date(report.createdAt).toLocaleString("es-AR") : ""}</div>
                    </>
                  ) : null}
                </div>
              );
            }) : paginatedPublications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No se encontraron publicaciones con los filtros seleccionados.
              </div>
            ) : paginatedPublications.map((p) => {
              const publicationEditRequest = reviewableEditRequestByPublicationId.get(p.id);
              const isPublicationCurrentlyActive = String(p.status ?? "").toLowerCase().trim() === "active";
              const publicationNeedsAdminReview =
                !isPublicationCurrentlyActive &&
                (Boolean((p.fields as any)?.needsAdminReview) || Boolean(String((p.fields as any)?.adminReviewReason ?? "").trim()));
              return (
              <div key={p.id} className={`rounded-2xl border bg-white p-4 ${publicationEditRequest || publicationNeedsAdminReview ? "border-amber-300 bg-amber-50/40 shadow-[0_0_0_1px_rgba(245,158,11,0.18)]" : p.primaryGroupKey === "prestacion" ? "border-teal-200" : "border-indigo-200"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex flex-wrap items-center gap-2">
                      <span
                        title={`ID interno: ${p.id}`}
                        className="rounded-md border border-slate-300 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-white"
                      >
                        {formatPublicationCode(p)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        {statusLabel(p.status)}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${publicationTypeColors(p)}`}>
                        {publicationTypeLabel(p)}
                      </span>
                      {isFeaturedPublication(p) ? (
                        <span className="rounded-full bg-[#00A9C6]/10 px-2 py-0.5 text-xs font-semibold text-[#007D92]">destacado</span>
                      ) : null}
                      {isPartnerPublication(p) ? (
                        <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-700">partner</span>
                      ) : null}
                      {isPaidPublication(p) ? (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">paga</span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">gratis</span>
                      )}
                    </div>
                    <div className="mt-2 text-base font-semibold text-slate-900">
                      {normalizeVisibleText(
                        !p.title || /^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(p.title).trim())
                          ? p.publisherName
                            ? `Publicación de ${p.publisherName}`
                            : "Publicación de establecimiento"
                          : p.title
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Oferente: {normalizeVisibleText(p.publisherName || "Sin nombre")} · Email: {normalizeVisibleText(String((p.fields as any)?.providerEmail ?? "-"))}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Creada: {p.createdAt ? new Date(p.createdAt).toLocaleString("es-AR") : "-"}
                    </div>
                    {publicationEditRequest || publicationNeedsAdminReview ? (
                      <div className="mt-2 rounded-xl border border-amber-200 bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900">
                        {publicationEditRequest
                          ? `Revision pendiente: ${providerRequestKindDisplayLabel(parseTravelServiceExtra(publicationEditRequest).requestKind)}. Revisar solicitud antes de publicar.`
                          : "Revision pendiente: upgrade aprobado. Revisar, ajustar y guardar como Activo para publicarla."}
                      </div>
                    ) : null}
                    <div className="mt-1 text-sm text-slate-600">
                      {(() => {
                        return "Bloque: Categorías";
                      })()}
                      {p.category
                        ? ` · ${normalizeVisibleText(pickI18nText(p.categoryI18n ?? null, locale, p.category))}${
                            p.subcategory
                              ? ` · ${normalizeVisibleText(pickI18nText(p.subcategoryI18n ?? null, locale, p.subcategory))}`
                              : ""
                          }`
                        : " · Sin categoría"}
                      {p.city ? ` · ${normalizeVisibleText(p.city)}` : ""}
                      {p.country ? `, ${normalizeVisibleText(p.country)}` : ""}
                      {p.headquarterCountry ? ` · Sede: ${normalizeVisibleText(p.headquarterCountry)}` : ""}
                    </div>
                    {(() => {
                      const warnings: string[] = [];
                      if (p.status !== "active") {
                        warnings.push(`No visible porque: ${statusLabel(p.status)}`);
                      }
                      if (p.expiration) {
                        const exp = new Date(p.expiration);
                        if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
                          warnings.push("No visible porque: Expirada");
                        }
                      }
                      if (p.primaryGroupKey && p.primaryGroupKey !== "category") {
                        warnings.push("Advertencia: categoría definida en un bloque distinto a categorías.");
                      }
                      const catType = p.category ? categoryTaxonomyTypeByLabel.get(p.category) : null;
                      const subType = p.subcategory ? categoryTaxonomyTypeByLabel.get(p.subcategory) : null;
                      if (catType && subType && catType !== subType) {
                        warnings.push("Advertencia: tipo de filtro y categoría no coinciden.");
                      }
                      return warnings.length ? (
                        <div className="mt-2 space-y-1 text-xs text-amber-600">
                          {warnings.map((warning) => (
                            <div key={warning}>{warning}</div>
                          ))}
                        </div>
                      ) : null;
                    })()}
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5">Visitas: {readPublicationAnalytics(p).views}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5">Leads: {readPublicationAnalytics(p).leads}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5">Favoritos: {readPublicationAnalytics(p).favorites}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5">Compartidos: {readPublicationAnalytics(p).shares}</span>
                      {publicationLanguages(p).length ? (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-700">Idiomas: {publicationLanguages(p).join(", ")}</span>
                      ) : null}
                    </div>

                    {/* show dynamic tags */}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(p.filterOptions ?? []).slice(0, 12).map((entry) => (
                        <span
                          key={entry.filterOptionId}
                          className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700"
                        >
                          {pickI18nText(entry.filterOption.labelI18n ?? null, locale, entry.filterOption.label)}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <a
                      href={`/${p.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion"}/${encodeURIComponent(p.id)}?preview=admin`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-cyan-200 px-3 py-1.5 text-xs text-cyan-700 hover:bg-cyan-50"
                    >
                      Ver detalle
                    </a>
                    {(() => {
                      const pubLangs = publicationLanguages(p);
                      const missingLanguages = !["EN", "PT", "IT"].every((l) => pubLangs.includes(l));
                      const pubTranslatableFields: TranslatablePublicationFields = {
                        title: p.title,
                        titleI18n: p.titleI18n as any,
                        description: p.description,
                        descriptionI18n: p.descriptionI18n as any,
                        category: p.category,
                        categoryI18n: p.categoryI18n as any,
                        subcategory: p.subcategory,
                        subcategoryI18n: p.subcategoryI18n as any,
                        publisherName: p.publisherName,
                        providerInfoI18n: (p.fields as any)?.providerInfoI18n,
                        extraDescriptions: (p.fields as any)?.extraDescriptions,
                        socialLinksDetailed: (p.fields as any)?.socialLinksDetailed,
                      };
                      const isMissing = missingLanguages || isPublicationMissingTranslations(pubTranslatableFields);
                      if (!isMissing) return null;

                      return (
                        <button
                          type="button"
                          disabled={translatingPubId === p.id}
                          onClick={() => handleTranslateSinglePublication(p)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 transition cursor-pointer"
                          title="Traducir automáticamente al inglés, portugués e italiano con IA"
                        >
                          {translatingPubId === p.id ? (
                            <>
                              <RotateCw className="h-3.5 w-3.5 animate-spin text-sky-600" />
                              <span>Traduciendo...</span>
                            </>
                          ) : (
                            <>
                              <Languages className="h-3.5 w-3.5 text-sky-600" />
                              <span>🌐 Traducir con IA</span>
                            </>
                          )}
                        </button>
                      );
                    })()}
                    {publicationEditRequest ? (
                      <>
                        <button
                          type="button"
                          onClick={() => updateTravelServiceStatus(publicationEditRequest.id, "aprobado")}
                          className="rounded-lg border border-emerald-200 px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50"
                        >
                          Aceptar
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTravelServiceStatus(publicationEditRequest.id, "rechazado")}
                          className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50"
                        >
                          Rechazar
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTravelServiceStatus(publicationEditRequest.id, "falta info")}
                          className="rounded-lg border border-amber-200 px-3 py-1.5 text-xs text-amber-700 hover:bg-amber-50"
                        >
                          Falta info
                        </button>
                      </>
                    ) : null}
                    <button
                      onClick={() => editPublication(p)}
                      className="rounded-lg border border-[#00A9C6]/40 px-3 py-1.5 text-xs text-[#007D92] hover:bg-[#00A9C6]/10"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => copyPublication(p)}
                      className="rounded-lg border border-indigo-200 px-3 py-1.5 text-xs text-indigo-700 hover:bg-indigo-50"
                    >
                      Copiar del seleccionado
                    </button>
                    <button
                      onClick={() => deletePublication(p.id)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            )})}
            </div>

            {publicationTab === "publicaciones" && totalPublicationPages > 1 ? (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="text-xs text-slate-500 font-medium">
                  Página <span className="font-bold text-slate-800">{safePublicationPage}</span> de{" "}
                  <span className="font-bold text-slate-800">{totalPublicationPages}</span> · Mostrando{" "}
                  {(safePublicationPage - 1) * PUBLICATIONS_PER_PAGE + 1} -{" "}
                  {Math.min(safePublicationPage * PUBLICATIONS_PER_PAGE, filteredPublications.length)} de{" "}
                  {filteredPublications.length} publicaciones
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePublicationPage <= 1}
                    onClick={() => {
                      setPublicationCurrentPage((p) => Math.max(1, p - 1));
                      publicationsListContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    ← Anterior
                  </button>

                  {Array.from({ length: totalPublicationPages }, (_, i) => i + 1)
                    .filter((pageNum) => {
                      if (pageNum === 1 || pageNum === totalPublicationPages) return true;
                      return Math.abs(pageNum - safePublicationPage) <= 2;
                    })
                    .reduce<Array<number | string>>((acc, pageNum, idx, arr) => {
                      if (idx > 0 && pageNum - (arr[idx - 1] as number) > 1) {
                        acc.push(`ellipsis-${pageNum}`);
                      }
                      acc.push(pageNum);
                      return acc;
                    }, [])
                    .map((item) => {
                      if (typeof item === "string") {
                        return (
                          <span key={item} className="px-1.5 text-xs text-slate-400">
                            …
                          </span>
                        );
                      }
                      const isCurrent = item === safePublicationPage;
                      return (
                        <button
                          key={`page-${item}`}
                          type="button"
                          onClick={() => {
                            setPublicationCurrentPage(item);
                            publicationsListContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                          className={`h-9 min-w-[36px] rounded-xl px-2 text-xs font-bold transition ${
                            isCurrent
                              ? "bg-[#00A9C6] text-white shadow-xs"
                              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}

                  <button
                    type="button"
                    disabled={safePublicationPage >= totalPublicationPages}
                    onClick={() => {
                      setPublicationCurrentPage((p) => Math.min(totalPublicationPages, p + 1));
                      publicationsListContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          </>
          ) : null}

        </details>
      </section>
      ) : null}
      {confirmDeleteModalElement}
      <AiFieldRefineModal
        isOpen={aiRefineState.isOpen}
        onClose={() => setAiRefineState((prev) => ({ ...prev, isOpen: false }))}
        fieldType={aiRefineState.fieldType}
        currentValue={aiRefineState.currentValue}
        currentTitleValue={aiRefineState.currentTitleValue}
        initialPrompt={aiRefineState.initialPrompt}
        blockIndex={aiRefineState.blockIndex}
        metadata={{
          title: pTitleI18n.es || pTitle,
          publisherName: pPublisherName,
          category: pCategory,
          city: pCity,
          country: pCountry,
          url: pWebsite,
          scrapedHeadings: activeScrapedFactsRef.current.scrapedHeadings,
          scrapedParagraphs: activeScrapedFactsRef.current.scrapedParagraphs,
          scrapedTextContent: activeScrapedFactsRef.current.scrapedTextContent,
          rawPageTitle: activeScrapedFactsRef.current.rawPageTitle,
          mainDescription: pDescriptionI18n.es || pDescription || "",
          previousBlocks: typeof aiRefineState.blockIndex === "number"
            ? pExtraDescriptions.slice(0, aiRefineState.blockIndex).map((b) => ({
                title: b.titleI18n?.es || b.title || "",
                body: b.bodyI18n?.es || b.body || "",
              }))
            : pExtraDescriptions.map((b) => ({
                title: b.titleI18n?.es || b.title || "",
                body: b.bodyI18n?.es || b.body || "",
              })),
        }}
        onApply={handleApplyAiRefinement}
      />
      <AiScraperModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        onSelectDraftToEdit={applyAiDraftToForm}
        onApproveDirectly={handleApproveAiDraftDirectly}
        categories={categories}
        filterGroups={filterGroups}
        existingPublications={publications}
      />
    </div>
  );
}
