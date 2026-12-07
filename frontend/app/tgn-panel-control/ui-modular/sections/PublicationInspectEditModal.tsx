"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Languages,
  MapPinned,
  Pencil,
  Plus,
  RotateCw,
  Save,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import { formatPublicationCode } from "@/app/lib/publicationCode";
import {
  uploadImageAsset,
  uploadRemoteImageAssetToCloudinary,
  type ImageAsset,
} from "@/app/lib/cloudinaryUpload";
import {
  ensurePublicationTranslations,
  isPublicationMissingTranslations,
  type TranslatablePublicationFields,
} from "@/app/lib/publicationTranslationHelper";
import CountryMultiSelect from "@/components/CountryMultiSelect";
import RichTextEditor from "@/components/RichTextEditor";
import AiFieldRefineModal, { type RefineFieldType } from "@/components/AiFieldRefineModal";
import { api, fetchFullPublication } from "../shared/api";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import {
  booleanLike,
  firstNonEmpty,
  imageAssetToUrl,
  isFeaturedPublication,
  isItemExpiredNow,
  isPaidPublication,
  isPartnerPublication,
  isPrestacionRecord,
  isUsableImageUrl,
  normalizeComparable,
  normalizeStringArray,
  normalizeTaxonomyTypeAlias,
  normalizeVisibleText,
  publicationLanguages,
  publicationTypeColors,
  publicationTypeLabel,
  readPublicationAnalytics,
  readValidStoredAiApiKey,
  receivingModeLabel,
  statusLabel,
} from "../shared/helpers";
import {
  IMAGE_FILE_ACCEPT,
  type Category,
  type ExtraDescription,
  type ExtraPrice,
  type FilterGroup,
  type Lang,
  type LocationInput,
  type Publication,
  type SocialLinkDetail,
} from "../shared/types";

const PublicationEditor = dynamic(() => import("./PublicationEditor"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-[15px] text-slate-500">
      Cargando editor avanzado...
    </div>
  ),
});

export type PublicationInspectEditModalProps = {
  publication: Publication | null;
  mode: "view" | "edit";
  sessionKey: number;
  onChangeMode: (mode: "view" | "edit") => void;
  onPublicationUpdated?: (pub: Publication) => void;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const LANG_OPTIONS: Array<{ code: Lang; label: string }> = [
  { code: "es", label: "ESPAÑOL (ES)" },
  { code: "en", label: "ENGLISH (EN)" },
  { code: "pt", label: "PORTUGUÊS (PT)" },
  { code: "it", label: "ITALIANO (IT)" },
];

const LINK_KIND_OPTIONS = [
  { value: "instagram", label: "Instagram" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "web", label: "Web" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "facebook", label: "Facebook" },
  { value: "tiktok", label: "TikTok" },
  { value: "youtube", label: "YouTube" },
  { value: "email", label: "Email" },
  { value: "other", label: "Otro" },
];

const CURRENCY_OPTIONS = ["USD", "ARS", "EUR", "BRL", "GBP", "MXN", "CLP", "COP", "UYU", "PEN"];

const splitLines = (v: string) =>
  v
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

function htmlToReadableText(raw: unknown): string {
  const input = String(raw ?? "").trim();
  if (!input) return "";
  if (!/<[a-z][\s\S]*>/i.test(input)) return input;
  return input
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<\s*\/(p|div|li|h[1-6]|blockquote|tr)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function statusPillClass(status: string): string {
  const st = String(status ?? "").toLowerCase().trim();
  if (st === "active") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (st === "draft") return "border-amber-200 bg-amber-50 text-amber-800";
  if (st === "paused") return "border-slate-300 bg-slate-100 text-slate-700";
  return "border-rose-200 bg-rose-50 text-rose-700";
}

function pricePeriodLabel(period: unknown): string {
  const value = String(period ?? "").toLowerCase().trim();
  if (value === "person" || value === "persona") return "Persona";
  if (value === "day" || value === "dia" || value === "día") return "Día";
  if (value === "week" || value === "semana") return "Semana";
  if (value === "year" || value === "anio" || value === "año") return "Año";
  if (value === "hour" || value === "hora") return "Hora";
  if (value === "service" || value === "servicio") return "Servicio";
  return "Mes";
}

const normalizeLocation = <T extends { country: string; city: string; mapUrl: string }>(loc: T) => ({
  country: loc.country.trim(),
  city: loc.city.trim(),
  mapUrl: loc.mapUrl.trim(),
});

const isLocationFilled = (loc: { country: string; city: string; mapUrl: string }) =>
  Boolean(loc.country || loc.city || loc.mapUrl);

const uniqueLocations = <T extends { country: string; city: string; mapUrl: string }>(locations: T[]) => {
  const seen = new Set<string>();
  const result: T[] = [];
  locations.forEach((loc) => {
    const normalized = normalizeLocation(loc) as T;
    if (!isLocationFilled(normalized)) return;
    const key = `${normalized.country.toLowerCase()}|${normalized.city.toLowerCase()}|${normalized.mapUrl.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push(normalized);
  });
  return result;
};

export default function PublicationInspectEditModal({
  publication,
  mode,
  sessionKey,
  onChangeMode,
  onPublicationUpdated,
  onClose,
  onSaved,
}: PublicationInspectEditModalProps) {
  const {
    categories,
    filterGroups,
    countryCatalog,
    setPublications,
    refreshResources,
  } = useAdminData();

  useRequireAdminResources(["categories", "filters", "countries"]);

  const [viewLang, setViewLang] = useState<Lang>("es");
  const [expandedImage, setExpandedImage] = useState<string | null>(null);
  const [showAdvancedPrestacionEditor, setShowAdvancedPrestacionEditor] = useState(false);

  // Editable draft states (hydrated from publication)
  const [titleI18n, setTitleI18n] = useState<I18nRecord>({ es: "" });
  const [descriptionI18n, setDescriptionI18n] = useState<I18nRecord>({ es: "" });
  const [providerInfoI18n, setProviderInfoI18n] = useState<I18nRecord>({ es: "" });
  const [publisherName, setPublisherName] = useState("");
  const [providerEmail, setProviderEmail] = useState("");
  const [status, setStatus] = useState("active");
  const [featured, setFeatured] = useState(false);
  const [partner, setPartner] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [expirationDate, setExpirationDate] = useState("");
  const [expirationTime, setExpirationTime] = useState("");

  const [currency, setCurrency] = useState("USD");
  const [price, setPrice] = useState("");
  const [pricePeriod, setPricePeriod] = useState("month");
  const [extraPrices, setExtraPrices] = useState<ExtraPrice[]>([]);

  const [categorySelections, setCategorySelections] = useState<string[]>([]);
  const [subcategorySelections, setSubcategorySelections] = useState<string[]>([]);
  const [providerActivities, setProviderActivities] = useState<string[]>([]);
  const [providerTypes, setProviderTypes] = useState<string[]>([]);
  const [providerModalities, setProviderModalities] = useState<string[]>([]);
  const [serviceLanguages, setServiceLanguages] = useState<string[]>([]);
  const [customLanguageInput, setCustomLanguageInput] = useState("");
  const [prestaciones, setPrestaciones] = useState<string[]>([]);
  const [filterOptionIds, setFilterOptionIds] = useState<string[]>([]);

  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [headquarters, setHeadquarters] = useState<LocationInput[]>([{ country: "", city: "", mapUrl: "" }]);
  const [receivingCountriesMode, setReceivingCountriesMode] = useState<"all" | "only" | "except">("all");
  const [receivingCountries, setReceivingCountries] = useState<string[]>([]);
  const [tourismType, setTourismType] = useState<"receptivo" | "emisivo">("receptivo");

  const [website, setWebsite] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [providerCommentsUrl, setProviderCommentsUrl] = useState("");
  const [socialLinksDetailed, setSocialLinksDetailed] = useState<SocialLinkDetail[]>([]);
  const [extraDescriptions, setExtraDescriptions] = useState<ExtraDescription[]>([]);

  const [providerLogo, setProviderLogo] = useState("");
  const [providerLogoAsset, setProviderLogoAsset] = useState<ImageAsset | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [imageAssets, setImageAssets] = useState<ImageAsset[]>([]);
  const [newImageUrlDraft, setNewImageUrlDraft] = useState("");
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [fieldsBase, setFieldsBase] = useState<Record<string, any>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [savingStatusQuick, setSavingStatusQuick] = useState(false);
  const [translatingAll, setTranslatingAll] = useState(false);
  const [translatingField, setTranslatingField] = useState<string | null>(null);
  const [aiRefineState, setAiRefineState] = useState<{
    isOpen: boolean;
    fieldType: RefineFieldType;
    currentValue?: string;
    currentTitleValue?: string;
    blockIndex?: number;
  }>({ isOpen: false, fieldType: "description" });

  const [openExtraGroupKeys, setOpenExtraGroupKeys] = useState<Record<string, boolean>>({});
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const saveLockRef = useRef(false);
  const editVersionRef = useRef<string | null>(null);
  const [saveConflict, setSaveConflict] = useState(false);
  const editSnapshotRef = useRef<{
    titleEs: string;
    descriptionEs: string;
    providerInfoEs: string;
    extraBlocks: Array<{ titleEs: string; bodyEs: string }>;
    socialLabels: string[];
  } | null>(null);

  const isEditing = mode === "edit";

  // Hydrate all fields whenever publication or sessionKey changes
  const hydrateFromPublication = (pub: Publication) => {
    editVersionRef.current = pub.updatedAt || null;
    setSaveConflict(false);
    const f = pub.fields && typeof pub.fields === "object" ? (pub.fields as Record<string, any>) : {};
    setFieldsBase(f);

    const cleanTitle =
      pub.title && !/^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(pub.title).trim())
        ? pub.title
        : pub.publisherName
          ? `Publicación de ${pub.publisherName}`
          : "";
    const resolvedTitleI18n: I18nRecord =
      pub.titleI18n && typeof pub.titleI18n === "object"
        ? { ...pub.titleI18n, es: pub.titleI18n.es || cleanTitle }
        : { es: cleanTitle };
    const resolvedDescI18n: I18nRecord =
      pub.descriptionI18n && typeof pub.descriptionI18n === "object"
        ? { ...pub.descriptionI18n, es: pub.descriptionI18n.es ?? pub.description ?? "" }
        : { es: pub.description ?? "" };
    const resolvedProvInfoI18n: I18nRecord =
      f.providerInfoI18n && typeof f.providerInfoI18n === "object"
        ? { ...(f.providerInfoI18n as I18nRecord) }
        : { es: "" };

    setTitleI18n(resolvedTitleI18n);
    setDescriptionI18n(resolvedDescI18n);
    setProviderInfoI18n(resolvedProvInfoI18n);
    setPublisherName(pub.publisherName ?? "");
    setProviderEmail(String(f.providerEmail ?? ""));
    setStatus(pub.status ?? "active");
    setFeatured(Boolean(pub.featured));
    setPartner(Boolean(f.partner));
    setIsPaid(isPaidPublication(pub));

    if (pub.expiration) {
      const d = new Date(pub.expiration);
      if (!Number.isNaN(d.getTime())) {
        setExpirationDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
        setExpirationTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
      } else {
        setExpirationDate("");
        setExpirationTime("");
      }
    } else {
      setExpirationDate("");
      setExpirationTime("");
    }

    setCurrency(pub.currency ?? "");
    setPrice(pub.price ?? "");
    setPricePeriod(String(f.pricePeriod ?? "month"));
    const normalizedExtraPrices: ExtraPrice[] = Array.isArray(f.priceByCurrency)
      ? f.priceByCurrency
          .map((entry: any) => ({ currency: String(entry?.currency ?? "").trim(), amount: String(entry?.amount ?? "").trim() }))
          .filter((entry: ExtraPrice) => entry.currency && entry.amount)
      : [];
    setExtraPrices(normalizedExtraPrices);

    const fieldCats = normalizeStringArray(f.categorySelections);
    const fieldSubs = normalizeStringArray(f.subcategorySelections);
    setCategorySelections(fieldCats.length ? fieldCats : pub.category ? [pub.category] : []);
    setSubcategorySelections(fieldSubs.length ? fieldSubs : pub.subcategory ? [pub.subcategory] : []);

    const acts = normalizeStringArray(f.providerActivities ?? f.providerActivity);
    const types = normalizeStringArray(f.providerTypes ?? f.providerType);
    const mods = normalizeStringArray(f.providerModalities ?? f.providerModality);
    setProviderActivities(acts);
    setProviderTypes(types);
    setProviderModalities(mods);
    setServiceLanguages(normalizeStringArray(pub.languages));
    setCustomLanguageInput("");
    setPrestaciones(normalizeStringArray(f.prestaciones));
    setFilterOptionIds((pub.filterOptions ?? []).map((fo) => fo.filterOptionId));

    setCountry(pub.country ?? "");
    setCity(pub.city ?? "");
    const hqRaw: LocationInput[] = Array.isArray(f.headquarterLocations)
      ? f.headquarterLocations
          .map((loc: any) => ({
            country: String(loc?.country ?? "").trim(),
            city: String(loc?.city ?? "").trim(),
            mapUrl: String(loc?.mapUrl ?? "").trim(),
          }))
          .filter((loc: LocationInput) => loc.country || loc.city || loc.mapUrl)
      : [];
    setHeadquarters(
      hqRaw.length
        ? hqRaw
        : [{ country: String(pub.headquarterCountry ?? "").trim(), city: "", mapUrl: "" }],
    );

    const rawMode = String(f.receivingCountriesMode ?? "").toLowerCase();
    const resolvedReceivingMode: "all" | "only" | "except" =
      rawMode === "all" || rawMode === "only" || rawMode === "except"
        ? (rawMode as "all" | "only" | "except")
        : f.receivingCountriesAll === false
          ? "only"
          : "all";
    setReceivingCountriesMode(resolvedReceivingMode);
    setReceivingCountries(normalizeStringArray(f.receivingCountries));
    setTourismType(f.tourismType === "emisivo" ? "emisivo" : "receptivo");

    setWebsite(pub.website ?? "");
    setLocationAddress(String(f.locationAddress ?? ""));
    setProviderCommentsUrl(String(f.providerCommentsUrl ?? ""));

    const detailedLinks: SocialLinkDetail[] = Array.isArray(f.socialLinksDetailed)
      ? f.socialLinksDetailed
          .map((entry: any) => ({
            kind: String(entry?.kind ?? ""),
            label: String(entry?.label ?? ""),
            ...(entry?.labelI18n ? { labelI18n: entry.labelI18n as I18nRecord } : {}),
            url: String(entry?.url ?? ""),
          }))
          .filter((entry: SocialLinkDetail) => entry.kind && entry.url)
      : [];
    const fallbackSocials: SocialLinkDetail[] =
      !detailedLinks.length && pub.socialLinks && typeof pub.socialLinks === "object"
        ? Object.entries(pub.socialLinks)
            .map(([kind, url]) => ({ kind, label: "", url: String(url ?? "") }))
            .filter((entry) => entry.url)
        : [];
    const resolvedSocials = detailedLinks.length ? detailedLinks : fallbackSocials;
    setSocialLinksDetailed(resolvedSocials);

    const parsedExtras: ExtraDescription[] = Array.isArray(f.extraDescriptions)
      ? f.extraDescriptions.map((d: any) => {
          const t = String(d?.title ?? "");
          const b = String(d?.body ?? "");
          const tI18n = (d?.titleI18n ?? null) as I18nRecord | null;
          const bI18n = (d?.bodyI18n ?? null) as I18nRecord | null;
          const fbT = tI18n?.es ?? t;
          const fbB = bI18n?.es ?? b;
          return {
            title: fbT,
            body: fbB,
            titleI18n: tI18n ?? { es: fbT },
            bodyI18n: bI18n ?? { es: fbB },
            lang: "es" as Lang,
            visibleInCard: booleanLike(d?.visibleInCard),
            ...(typeof d?.prompt === "string" && d.prompt ? { prompt: d.prompt } : {}),
          };
        })
      : [];
    setExtraDescriptions(parsedExtras);

    const existingImagesRaw = Array.isArray(pub.images)
      ? pub.images
      : typeof pub.images === "string"
        ? splitLines(pub.images)
        : [];
    const existingAssets: ImageAsset[] = Array.isArray(f.imageAssets) ? (f.imageAssets as ImageAsset[]) : [];
    const dedupedImages = Array.from(
      new Set(
        [
          ...existingImagesRaw.flatMap((img) => splitLines(String(img ?? ""))),
          ...existingAssets.map((a) => imageAssetToUrl(a)).map((u) => String(u ?? "").trim()).filter(Boolean),
        ].filter((u) => Boolean(u) && isUsableImageUrl(String(u))),
      ),
    );
    setImages(dedupedImages);
    setImageAssets(existingAssets);
    setNewImageUrlDraft("");

    setProviderLogo(String(pub.providerLogo ?? f.providerLogo ?? "").trim());
    setProviderLogoAsset((f.providerLogoAsset as ImageAsset | null) ?? null);

    const normSnap = (val: unknown) => String(val ?? "").replace(/\s+/g, " ").trim();
    editSnapshotRef.current = {
      titleEs: normSnap(resolvedTitleI18n.es),
      descriptionEs: normSnap(resolvedDescI18n.es),
      providerInfoEs: normSnap(resolvedProvInfoI18n.es),
      extraBlocks: parsedExtras.map((b) => ({
        titleEs: normSnap(b.titleI18n?.es || b.title),
        bodyEs: normSnap(b.bodyI18n?.es || b.body),
      })),
      socialLabels: resolvedSocials.map((l) => normSnap(l.labelI18n?.es || l.label)),
    };
  };

  useEffect(() => {
    if (!publication) return;
    setViewLang("es");
    setExpandedImage(null);
    setShowAdvancedPrestacionEditor(false);
    setIsSaving(false);
    hydrateFromPublication(publication);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publication?.id, sessionKey]);

  useEffect(() => {
    if (!publication) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (aiRefineState.isOpen) return;
      if (expandedImage) {
        setExpandedImage(null);
        return;
      }
      if (!isSaving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [publication, expandedImage, isSaving, aiRefineState.isOpen, onClose]);

  // --- Taxonomy resolution (exact parity with PublicationEditor) ---
  const roots = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const filterGroupById = useMemo(() => {
    const map = new Map<string, FilterGroup>();
    filterGroups.forEach((group) => map.set(group.id, group));
    return map;
  }, [filterGroups]);
  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((category) => map.set(category.id, category));
    return map;
  }, [categories]);
  const childrenBy = useMemo(() => {
    const m = new Map<string, Category[]>();
    for (const c of categories) {
      if (c.parentId) m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]);
    }
    for (const [, arr] of m) {
      arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
    }
    return m;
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
    const own = normalizeTaxonomyTypeAlias(category.taxonomyType || "predeterminado");
    if (own && !["", "default", "inherit", "predeterminado"].includes(own)) return own;
    if (category.parentId) {
      const parent = categoryById.get(category.parentId);
      if (parent) return resolveCategoryTaxonomyType(parent, seen);
    }
    const effectiveBlockId = resolveCategoryBlockId(category);
    if (effectiveBlockId) {
      const block = filterGroupById.get(effectiveBlockId);
      const blockTax = normalizeTaxonomyTypeAlias(block?.taxonomyType || "predeterminado");
      if (blockTax && !["", "default", "predeterminado"].includes(blockTax)) return blockTax;
      const norm = String(block?.label ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (norm.includes("categor") || norm.includes("proposito")) return "categoria";
      if (norm.includes("actividad") || norm.includes("sector")) return "actividad";
      if (norm.includes("tipo") || norm.includes("perfil")) return "tipo";
      if (norm.includes("modalidad")) return "modalidad";
      if (norm.includes("prestacion")) return "prestacion";
      if (norm.includes("idioma")) return "idiomas";
      if ((childrenBy.get(category.id) ?? []).length === 0) return "filtro";
    }
    return "categoria";
  };

  const isCategoryRenderable = (category: Category): boolean => {
    if (category.parentId && !categoryById.has(category.parentId)) return false;
    return Boolean(resolveCategoryTaxonomyType(category));
  };

  const validRoots = useMemo(
    () => roots.filter((r) => isCategoryRenderable(r)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roots, categories, filterGroups],
  );
  const modalidadRoots = useMemo(
    () => validRoots.filter((r) => resolveCategoryTaxonomyType(r) === "modalidad"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const idiomaRoots = useMemo(
    () => validRoots.filter((r) => resolveCategoryTaxonomyType(r) === "idiomas"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const actividadRoots = useMemo(
    () => validRoots.filter((r) => resolveCategoryTaxonomyType(r) === "actividad"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const tipoRoots = useMemo(
    () => validRoots.filter((r) => ["tipo", "tipos"].includes(resolveCategoryTaxonomyType(r) || "")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const prestacionRoots = useMemo(
    () => validRoots.filter((r) => ["prestacion", "prestaciones"].includes(resolveCategoryTaxonomyType(r) || "")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const publicationCategoryRoots = useMemo(
    () =>
      validRoots.filter((r) => {
        const tax = resolveCategoryTaxonomyType(r);
        return (
          tax === "categoria" ||
          tax === "filtro" ||
          !["actividad", "modalidad", "idiomas", "prestacion", "prestaciones", "tipo", "tipos"].includes(tax || "")
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );

  const primaryCategoryRoots = useMemo(
    () =>
      publicationCategoryRoots.filter((root) => {
        const group = filterGroupById.get(resolveCategoryBlockId(root) || "");
        return [group?.key, group?.label].some((v) => /^(category|categories|categorias?)$/.test(normalizeComparable(v || "")));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [publicationCategoryRoots, filterGroupById],
  );

  const publicationCategoryGroups = useMemo(() => {
    const groups = new Map<string, { label: string; isPrimary: boolean; items: Category[] }>();
    publicationCategoryRoots.forEach((category) => {
      const blockId = resolveCategoryBlockId(category) ?? "__sin_bloque__";
      const block = blockId !== "__sin_bloque__" ? filterGroupById.get(blockId) : null;
      const label = block ? pickI18nText(block.labelI18n ?? null, viewLang, block.label) : "Categorías";
      const isPrimary = [block?.key, block?.label].some((v) => /^(category|categories|categorias?)$/.test(normalizeComparable(v || "")));
      if (!groups.has(blockId)) groups.set(blockId, { label, isPrimary, items: [] });
      groups.get(blockId)!.items.push(category);
    });
    return Array.from(groups.entries())
      .map(([key, value]) => ({
        key,
        label: value.label,
        isPrimary: value.isPrimary,
        items: value.items.sort((a, b) =>
          pickI18nText(a.descriptionI18n ?? null, viewLang, a.description).localeCompare(
            pickI18nText(b.descriptionI18n ?? null, viewLang, b.description),
            "es",
          ),
        ),
      }))
      .sort((a, b) => (a.isPrimary === b.isPrimary ? a.label.localeCompare(b.label, "es") : a.isPrimary ? -1 : 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicationCategoryRoots, filterGroupById, viewLang, categories, filterGroups]);

  const primaryCategoryGroup = useMemo(
    () => publicationCategoryGroups.find((g) => g.isPrimary) ?? publicationCategoryGroups[0] ?? null,
    [publicationCategoryGroups],
  );
  const extraClassificationGroups = useMemo(
    () => publicationCategoryGroups.filter((g) => g.key !== primaryCategoryGroup?.key),
    [publicationCategoryGroups, primaryCategoryGroup],
  );

  const selectedCategoryRoots = useMemo(
    () => publicationCategoryRoots.filter((r) => categorySelections.includes(r.description)),
    [publicationCategoryRoots, categorySelections],
  );

  const availableSubcategories = useMemo(() => {
    const byDesc = new Map<string, Category>();
    selectedCategoryRoots.forEach((root) => {
      (childrenBy.get(root.id) ?? []).forEach((child) => {
        if (!isCategoryRenderable(child) || resolveCategoryTaxonomyType(child) !== "categoria") return;
        byDesc.set(child.description, child);
      });
    });
    return Array.from(byDesc.values());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategoryRoots, childrenBy, categories, filterGroups]);

  // Keep subcategorySelections clean when parent categories are unchecked
  useEffect(() => {
    if (!isEditing) return;
    if (!selectedCategoryRoots.length) {
      if (subcategorySelections.length) setSubcategorySelections([]);
      return;
    }
    const allowed = new Set(availableSubcategories.map((c) => c.description));
    const filtered = subcategorySelections.filter((s) => allowed.has(s));
    if (filtered.length !== subcategorySelections.length) {
      setSubcategorySelections(filtered);
    }
  }, [isEditing, selectedCategoryRoots, availableSubcategories, subcategorySelections]);

  const toggleInList = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  };

  // --- Derived display helpers ---
  const isPrestacion = publication ? isPrestacionRecord(publication) : false;
  const analytics = useMemo(
    () => (publication ? readPublicationAnalytics(publication) : { views: 0, leads: 0, favorites: 0, shares: 0 }),
    [publication],
  );
  const expired = publication ? isItemExpiredNow(publication) : false;

  const currentMissingTranslations = useMemo(() => {
    const primaryRoot = categorySelections
      .map((name) => primaryCategoryRoots.find((r) => r.description === name))
      .find(Boolean);
    const primaryChild = subcategorySelections.find(
      (name) => primaryRoot && categories.some((c) => c.description === name && c.parentId === primaryRoot.id),
    );
    const checkFields: TranslatablePublicationFields = {
      title: String(titleI18n.es ?? ""),
      titleI18n: titleI18n as Record<string, string>,
      description: String(descriptionI18n.es ?? ""),
      descriptionI18n: descriptionI18n as Record<string, string>,
      category: primaryRoot?.description ?? publication?.category ?? null,
      categoryI18n: (primaryRoot?.descriptionI18n as Record<string, string> | null) ?? (publication?.categoryI18n as Record<string, string> | null),
      subcategory: primaryChild ?? publication?.subcategory ?? null,
      subcategoryI18n:
        (primaryChild
          ? (categories.find((c) => c.parentId === primaryRoot?.id && c.description === primaryChild)?.descriptionI18n as Record<string, string> | null)
          : (publication?.subcategoryI18n as Record<string, string> | null)) ?? null,
      publisherName,
      providerInfoI18n: providerInfoI18n as Record<string, string>,
      extraDescriptions,
      socialLinksDetailed,
    };
    return isPublicationMissingTranslations(checkFields);
  }, [
    titleI18n,
    descriptionI18n,
    providerInfoI18n,
    extraDescriptions,
    socialLinksDetailed,
    categorySelections,
    subcategorySelections,
    primaryCategoryRoots,
    categories,
    publication,
    publisherName,
  ]);

  const activeLanguagesSummary = useMemo(() => {
    const found = new Set<string>();
    (["es", "en", "pt", "it"] as const).forEach((l) => {
      if (String(titleI18n[l] ?? "").trim() || String(descriptionI18n[l] ?? "").trim()) {
        found.add(l.toUpperCase());
      }
    });
    if (!found.size && publication) {
      publicationLanguages(publication).forEach((l) => found.add(l));
    }
    return Array.from(found);
  }, [titleI18n, descriptionI18n, publication]);

  // --- Quick status change right from View mode ---
  const handleQuickStatusChange = async (nextStatus: string) => {
    if (!publication) return;
    setStatus(nextStatus);
    if (isEditing) return; // Will be saved with "Guardar cambios"
    if (savingStatusQuick) return;
    setSavingStatusQuick(true);
    const prevStatus = publication.status;
    setPublications((prev) => prev.map((item) => (item.id === publication.id ? { ...item, status: nextStatus } : item)));
    try {
      const res = await api<{ ok?: boolean; error?: string; item?: Publication }>("/api/admin/publications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: publication.id, status: nextStatus }),
      });
      if (res && res.ok === false) throw new Error(res.error || "No se pudo actualizar el estado.");
      const latest = res.item ?? await fetchFullPublication(publication, true);
      hydrateFromPublication(latest);
      onPublicationUpdated?.(latest);
      toast.success(`Estado actualizado a ${statusLabel(nextStatus)}.`);
      void refreshResources(["publications", "dashboardHistory"]);
    } catch (error) {
      setStatus(prevStatus);
      setPublications((prev) => prev.map((item) => (item.id === publication.id ? { ...item, status: prevStatus } : item)));
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar el estado.");
    } finally {
      setSavingStatusQuick(false);
    }
  };

  // --- Media actions (Logo & Images) ---
  const handleUploadImages = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setUploadingImages(true);
    try {
      const uploaded = await Promise.all(
        Array.from(files).map((file) =>
          uploadImageAsset(file, { folder: "admin/publications", maxSizeMB: 0.65, maxWidthOrHeight: 1600 }),
        ),
      );
      setImages((prev) => Array.from(new Set([...prev, ...uploaded.map((a) => a.url)])));
      setImageAssets((prev) => [...prev, ...uploaded]);
      toast.success(uploaded.length === 1 ? "Imagen subida correctamente." : `${uploaded.length} imágenes subidas.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron subir las imágenes.");
    } finally {
      setUploadingImages(false);
      if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    }
  };

  const handleAddImageUrls = () => {
    const parsed = splitLines(newImageUrlDraft)
      .map((raw) => (/^www\./i.test(raw) ? `https://${raw}` : raw))
      .filter((url) => isUsableImageUrl(url));
    if (!parsed.length) {
      toast.error("Ingresá al menos una URL de imagen válida (https://...).");
      return;
    }
    setImages((prev) => Array.from(new Set([...prev, ...parsed])));
    setNewImageUrlDraft("");
    toast.success(parsed.length === 1 ? "Imagen agregada." : `${parsed.length} imágenes agregadas.`);
  };

  const handleRemoveImage = (img: string) => {
    setImages((prev) => prev.filter((item) => item !== img));
    setImageAssets((prev) => prev.filter((asset) => imageAssetToUrl(asset) !== img));
  };

  const handleMoveImage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= images.length || fromIdx === toIdx) return;
    const next = [...images];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setImages(next);
  };

  const handleUploadLogo = async (file: File | null) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const uploaded = await uploadImageAsset(file, { folder: "admin/providers", maxSizeMB: 0.65, maxWidthOrHeight: 1600 });
      setProviderLogo(uploaded.url);
      setProviderLogoAsset(uploaded);
      toast.success("Logo actualizado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir el logo.");
    } finally {
      setUploadingLogo(false);
      if (logoFileInputRef.current) logoFileInputRef.current.value = "";
    }
  };

  // --- Single field & full AI translation ---
  const translateTextField = async (
    fieldKey: string,
    sourceText: string,
    isHtml: boolean,
    onResult: (translations: Record<string, string>) => void,
  ) => {
    const clean = String(sourceText ?? "").trim();
    if (!clean) {
      toast.error("Completá el texto en Español primero para traducir.");
      return;
    }
    setTranslatingField(fieldKey);
    try {
      const customKey = readValidStoredAiApiKey();
      const res = await fetch("/api/admin/translate-i18n", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, targetLangs: ["en", "pt", "it"], sourceLang: "es", isHtml, apiKey: customKey }),
      });
      const data = await res.json();
      if (!res.ok || !data?.translations) throw new Error(data?.error || "No se pudo traducir.");
      onResult(data.translations);
      toast.success("Traducido a EN, PT, IT.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al traducir.");
    } finally {
      setTranslatingField(null);
    }
  };

  const handleTranslateAllNow = async () => {
    if (translatingAll) return;
    const titleEs = String(titleI18n.es ?? "").trim();
    const descEs = String(descriptionI18n.es ?? "").trim();
    if (!titleEs && !descEs) {
      toast.error("Completá el título o la descripción en Español primero.");
      return;
    }
    setTranslatingAll(true);
    toast.loading("Traduciendo publicación completa a EN, PT, IT...", { id: "tgn-modal-translate-all" });
    try {
      const customKey = readValidStoredAiApiKey();
      const translated = await ensurePublicationTranslations(
        {
          title: titleEs,
          titleI18n: titleI18n as Record<string, string>,
          description: descEs,
          descriptionI18n: descriptionI18n as Record<string, string>,
          providerInfoI18n: providerInfoI18n as Record<string, string>,
          extraDescriptions,
          socialLinksDetailed,
        },
        { apiKey: customKey, force: true },
      );
      if (translated.titleI18n) setTitleI18n(translated.titleI18n);
      if (translated.descriptionI18n) setDescriptionI18n(translated.descriptionI18n);
      if (translated.providerInfoI18n) setProviderInfoI18n(translated.providerInfoI18n);
      if (translated.extraDescriptions) setExtraDescriptions(translated.extraDescriptions as ExtraDescription[]);
      if (translated.socialLinksDetailed) setSocialLinksDetailed(translated.socialLinksDetailed as SocialLinkDetail[]);
      toast.success("Publicación traducida a EN, PT, IT.", { id: "tgn-modal-translate-all" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al traducir.", { id: "tgn-modal-translate-all" });
    } finally {
      setTranslatingAll(false);
    }
  };

  // --- Save Publication (with automatic AI translation if changed or missing!) ---
  const handleSaveChanges = async () => {
    if (!publication || isSaving || saveLockRef.current) return;
    if (!editVersionRef.current || saveConflict) {
      toast.error("Recarga la versión actual antes de guardar para evitar sobrescribir cambios.");
      return;
    }
    const expectedUpdatedAt = editVersionRef.current;
    const titleEs = firstNonEmpty(titleI18n.es, titleI18n[viewLang]);
    const descEs = firstNonEmpty(descriptionI18n.es, descriptionI18n[viewLang]);
    if (!titleEs || !descEs) {
      toast.error("Título y descripción en Español son obligatorios.");
      return;
    }

    saveLockRef.current = true;
    setIsSaving(true);

    try {
      const effectiveCategorySelections = categorySelections.filter(Boolean);
      const effectiveSubcategorySelections = subcategorySelections.filter(Boolean);
      const primaryRoot = effectiveCategorySelections
        .map((name) => primaryCategoryRoots.find((r) => r.description === name))
        .find(Boolean);
      const primaryChild = effectiveSubcategorySelections.find(
        (name) => primaryRoot && categories.some((c) => c.description === name && c.parentId === primaryRoot.id),
      );
      const resolvedCategoryName = isPrestacion
        ? publication.category || null
        : primaryRoot?.description || (primaryCategoryRoots.length ? null : publication.category || null);
      const resolvedSubcategoryName = isPrestacion
        ? publication.subcategory || null
        : primaryChild || (primaryCategoryRoots.length ? null : publication.subcategory || null);
      let effectiveCategoryI18n: I18nRecord | null = isPrestacion
        ? ((publication.categoryI18n as I18nRecord | null) ?? null)
        : ((primaryRoot?.descriptionI18n as I18nRecord | null) ||
            (primaryRoot ? { es: primaryRoot.description } : (publication.categoryI18n as I18nRecord | null)));
      let effectiveSubcategoryI18n: I18nRecord | null = isPrestacion
        ? ((publication.subcategoryI18n as I18nRecord | null) ?? null)
        : primaryChild
          ? ((categories.find((c) => c.parentId === primaryRoot?.id && c.description === primaryChild)?.descriptionI18n as I18nRecord | null) || {
              es: primaryChild,
            })
          : ((publication.subcategoryI18n as I18nRecord | null) ?? null);

      let effectiveTitleI18n: I18nRecord = { ...titleI18n, es: titleEs };
      let effectiveDescI18n: I18nRecord = { ...descriptionI18n, es: descEs };
      let effectiveProviderInfoI18n: I18nRecord = { ...providerInfoI18n };
      let effectiveExtraDescriptions = extraDescriptions;
      let effectiveSocialLinksDetailed = socialLinksDetailed;

      // Detect Spanish text edits so changed fields get re-translated cleanly
      const normWritten = (val: unknown) => String(val ?? "").replace(/\s+/g, " ").trim();
      const snap = editSnapshotRef.current;
      let shouldAutoTranslate = false;

      if (snap) {
        const titleChanged = normWritten(titleEs) !== snap.titleEs;
        const descChanged = normWritten(descEs) !== snap.descriptionEs;
        const provChanged = normWritten(effectiveProviderInfoI18n?.es) !== snap.providerInfoEs;
        const curExtras = effectiveExtraDescriptions.map((b) => ({
          titleEs: normWritten(b.titleI18n?.es || b.title),
          bodyEs: normWritten(b.bodyI18n?.es || b.body),
        }));
        const extraChanged = JSON.stringify(curExtras) !== JSON.stringify(snap.extraBlocks);
        const curSocials = effectiveSocialLinksDetailed.map((l) => normWritten(l.labelI18n?.es || l.label));
        const socialChanged = JSON.stringify(curSocials) !== JSON.stringify(snap.socialLabels);

        if (titleChanged || descChanged || provChanged || extraChanged || socialChanged) {
          shouldAutoTranslate = true;
          if (titleChanged) effectiveTitleI18n = { es: titleEs };
          if (descChanged) effectiveDescI18n = { es: descEs };
          if (provChanged) effectiveProviderInfoI18n = { es: String(effectiveProviderInfoI18n?.es ?? "").trim() };
          if (extraChanged) {
            effectiveExtraDescriptions = effectiveExtraDescriptions.map((block, idx) => {
              const prevBlock = snap.extraBlocks[idx];
              const curT = normWritten(block.titleI18n?.es || block.title);
              const curB = normWritten(block.bodyI18n?.es || block.body);
              const tChanged = !prevBlock || curT !== prevBlock.titleEs;
              const bChanged = !prevBlock || curB !== prevBlock.bodyEs;
              return {
                ...block,
                titleI18n: tChanged ? { es: block.titleI18n?.es || block.title || "" } : block.titleI18n,
                bodyI18n: bChanged ? { es: block.bodyI18n?.es || block.body || "" } : block.bodyI18n,
              };
            });
          }
          if (socialChanged) {
            effectiveSocialLinksDetailed = effectiveSocialLinksDetailed.map((link, idx) => {
              const curL = normWritten(link.labelI18n?.es || link.label);
              const prevL = snap.socialLabels[idx];
              if (prevL === undefined || curL !== prevL) {
                return { ...link, labelI18n: curL ? { es: link.labelI18n?.es || link.label } : undefined };
              }
              return link;
            });
          }
        }
      }

      // Also always check if ANY EN/PT/IT translation is missing even if ES didn't change
      if (
        !shouldAutoTranslate &&
        isPublicationMissingTranslations({
          title: titleEs,
          titleI18n: effectiveTitleI18n as Record<string, string>,
          description: descEs,
          descriptionI18n: effectiveDescI18n as Record<string, string>,
          category: resolvedCategoryName,
          categoryI18n: effectiveCategoryI18n as Record<string, string> | null,
          subcategory: resolvedSubcategoryName,
          subcategoryI18n: effectiveSubcategoryI18n as Record<string, string> | null,
          providerInfoI18n: effectiveProviderInfoI18n as Record<string, string>,
          extraDescriptions: effectiveExtraDescriptions,
          socialLinksDetailed: effectiveSocialLinksDetailed,
        })
      ) {
        shouldAutoTranslate = true;
      }

      let didAutoTranslate = false;
      if (shouldAutoTranslate) {
        setTranslatingAll(true);
        toast.loading("Traduciendo automáticamente a EN, PT, IT con IA...", { id: "tgn-modal-auto-translate" });
        try {
          const customKey = readValidStoredAiApiKey();
          const translated = await ensurePublicationTranslations(
            {
              title: titleEs,
              titleI18n: effectiveTitleI18n as Record<string, string>,
              description: descEs,
              descriptionI18n: effectiveDescI18n as Record<string, string>,
              category: resolvedCategoryName,
              categoryI18n: effectiveCategoryI18n as Record<string, string> | null,
              subcategory: resolvedSubcategoryName,
              subcategoryI18n: effectiveSubcategoryI18n as Record<string, string> | null,
              providerInfoI18n: effectiveProviderInfoI18n as Record<string, string>,
              extraDescriptions: effectiveExtraDescriptions,
              socialLinksDetailed: effectiveSocialLinksDetailed,
            },
            { apiKey: customKey },
          );
          if (translated.titleI18n) effectiveTitleI18n = translated.titleI18n;
          if (translated.descriptionI18n) effectiveDescI18n = translated.descriptionI18n;
          if (translated.categoryI18n) effectiveCategoryI18n = translated.categoryI18n;
          if (translated.subcategoryI18n) effectiveSubcategoryI18n = translated.subcategoryI18n;
          if (translated.providerInfoI18n) effectiveProviderInfoI18n = translated.providerInfoI18n;
          if (translated.extraDescriptions) effectiveExtraDescriptions = translated.extraDescriptions as ExtraDescription[];
          if (translated.socialLinksDetailed) effectiveSocialLinksDetailed = translated.socialLinksDetailed as SocialLinkDetail[];
          didAutoTranslate = true;
        } catch (err) {
          console.warn("Auto-translate on modal save warning:", err);
        } finally {
          toast.dismiss("tgn-modal-auto-translate");
          setTranslatingAll(false);
        }
      }

      // Optimize images & logo assets cleanly
      const assetsByUrl = new Map<string, ImageAsset>(
        imageAssets
          .map((a) => [imageAssetToUrl(a), a] as const)
          .filter((entry): entry is readonly [string, ImageAsset] => Boolean(entry[0])),
      );
      const optimizedImageAssets: ImageAsset[] = images.length
        ? await Promise.all(
            images.map(async (url) => {
              const existing = assetsByUrl.get(url);
              return existing || uploadRemoteImageAssetToCloudinary(url, { folder: "admin/publications" });
            }),
          )
        : [];
      const optimizedImageList = optimizedImageAssets.map((a) => a.url).filter(Boolean);

      const optimizedLogoAsset = providerLogo
        ? providerLogoAsset && imageAssetToUrl(providerLogoAsset) === providerLogo
          ? providerLogoAsset
          : await uploadRemoteImageAssetToCloudinary(providerLogo, { folder: "admin/providers" })
        : null;
      const optimizedLogoUrl = optimizedLogoAsset?.url || providerLogo || null;

      // Normalize social links
      const normalizedSocialLinksDetailed = effectiveSocialLinksDetailed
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
            if (/^https?:\/\//i.test(rawUrl) || /^mailto:/i.test(rawUrl) || /^tel:/i.test(rawUrl)) return rawUrl;
            return `https://${rawUrl}`;
          })(),
        }))
        .filter((entry) => entry.kind && entry.url);

      const socialLinksRecord = normalizedSocialLinksDetailed.reduce<Record<string, string>>((acc, entry) => {
        if (!acc[entry.kind]) acc[entry.kind] = entry.url;
        return acc;
      }, {});

      // Sync filterOptionIds with prestaciones
      const validFilterIds = new Set(filterGroups.flatMap((g) => (g.options ?? []).map((o) => o.id)));
      const nextFilterIds = new Set<string>(filterOptionIds.filter((id) => validFilterIds.has(id)));
      const prestacionGroup = filterGroups.find((g) => {
        const key = normalizeComparable(g.key);
        const tax = normalizeComparable(String(g.taxonomyType ?? ""));
        return ["prestacion", "prestaciones"].includes(key) || ["prestacion", "prestaciones"].includes(tax);
      });
      if (prestacionGroup?.options?.length && !isPrestacion) {
        const prestOptIds = new Set(prestacionGroup.options.map((o) => o.id));
        Array.from(nextFilterIds).forEach((id) => {
          if (prestOptIds.has(id)) nextFilterIds.delete(id);
        });
        prestaciones.filter(Boolean).forEach((val) => {
          const matched = prestacionGroup.options.find((o) => normalizeComparable(o.value) === normalizeComparable(val));
          if (matched?.id) nextFilterIds.add(matched.id);
        });
      }

      // Locations & Expiration
      const travelDestinations = uniqueLocations([{ country, city, mapUrl: locationAddress }]);
      const headquarterLocations = uniqueLocations(headquarters);
      const destinationCountries = travelDestinations.map((d) => d.country).filter(Boolean);

      const buildExpirationIso = () => {
        const dStr = expirationDate.trim();
        if (!dStr) return null;
        const [y, m, d] = dStr.split("-").map(Number);
        if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
        const [hh = 23, mm = 59] = (expirationTime.trim() || "23:59").split(":").map(Number);
        const dt = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 23, Number.isFinite(mm) ? mm : 59, 0, 0);
        return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
      };

      const cleanedLanguages = Array.from(new Set(serviceLanguages.map((l) => l.trim()).filter(Boolean)));

      const payload: Record<string, any> = {
        expectedUpdatedAt,
        title: titleEs,
        titleI18n: effectiveTitleI18n,
        description: descEs,
        descriptionI18n: effectiveDescI18n,
        publisherName: publisherName.trim() || null,
        status,
        featured,
        category: resolvedCategoryName,
        categoryI18n: effectiveCategoryI18n,
        subcategory: resolvedSubcategoryName,
        subcategoryI18n: effectiveSubcategoryI18n,
        primaryGroupKey: publication.primaryGroupKey || (isPrestacion ? "prestacion" : "category"),
        contentLanguage: publication.contentLanguage || "es",
        country: country.trim() || null,
        headquarterCountry: headquarterLocations[0]?.country || null,
        city: city.trim() || null,
        currency: /\d/.test(price || "") ? currency || null : null,
        price: price.trim() || null,
        languages: cleanedLanguages.length ? cleanedLanguages : null,
        images: optimizedImageList.length ? optimizedImageList : null,
        website: website.trim() || null,
        socialLinks: Object.keys(socialLinksRecord).length ? socialLinksRecord : null,
        expiration: buildExpirationIso(),
        filterOptionIds: Array.from(nextFilterIds),
        fields: {
          ...fieldsBase,
          isPaid,
          billingType: isPaid ? "paga" : "gratis",
          partner,
          providerEmail: providerEmail.trim() || null,
          locationAddress: locationAddress.trim() || null,
          providerInfoI18n: Object.keys(effectiveProviderInfoI18n).length ? effectiveProviderInfoI18n : null,
          providerCommentsUrl: providerCommentsUrl.trim() || null,
          providerActivity: providerActivities[0] || null,
          providerType: providerTypes[0] || null,
          providerModality: providerModalities[0] || null,
          providerActivities: providerActivities.filter(Boolean),
          providerTypes: providerTypes.filter(Boolean),
          providerModalities: providerModalities.filter(Boolean),
          categorySelections: effectiveCategorySelections,
          subcategorySelections: effectiveSubcategorySelections,
          prestaciones: prestaciones.filter(Boolean),
          providerLogo: optimizedLogoUrl,
          providerLogoAsset: optimizedLogoAsset,
          imageAssets: optimizedImageAssets,
          pricePeriod: pricePeriod || null,
          priceByCurrency: extraPrices
            .map((e) => ({ currency: String(e.currency ?? "").trim().toUpperCase(), amount: String(e.amount ?? "").trim() }))
            .filter((e) => e.currency && e.amount),
          destinationCountries: isPrestacion ? fieldsBase.destinationCountries ?? destinationCountries : destinationCountries,
          receivingCountries: receivingCountriesMode === "all" ? [] : receivingCountries,
          receivingCountriesAll: receivingCountriesMode === "all",
          receivingCountriesMode,
          travelDestinations: isPrestacion ? fieldsBase.travelDestinations ?? travelDestinations : travelDestinations,
          headquarterLocations,
          tourismType,
          extraDescriptions: effectiveExtraDescriptions
            .map((d) => {
              const t = firstNonEmpty(d.titleI18n?.es, d.titleI18n?.[viewLang], d.title);
              const b = firstNonEmpty(d.bodyI18n?.es, d.bodyI18n?.[viewLang], d.body);
              const blockPrompt = typeof (d as any)?.prompt === "string" ? String((d as any).prompt).trim().slice(0, 1500) : "";
              return {
                title: t,
                body: b,
                titleI18n: { ...d.titleI18n, es: firstNonEmpty(d.titleI18n?.es, t) },
                bodyI18n: { ...d.bodyI18n, es: firstNonEmpty(d.bodyI18n?.es, b) },
                visibleInCard: booleanLike(d.visibleInCard),
                ...(blockPrompt ? { prompt: blockPrompt } : {}),
              };
            })
            .filter((d) => d.title || d.body),
          socialLinksDetailed: normalizedSocialLinksDetailed,
          ...(isPrestacion
            ? {
                prestationHeroTitle: firstNonEmpty(effectiveTitleI18n.es, titleEs),
                prestationHeroTitleI18n: { ...(fieldsBase.prestationHeroTitleI18n ?? {}), ...effectiveTitleI18n },
                prestationHeroSubtitle: firstNonEmpty(effectiveDescI18n.es, descEs),
                prestationHeroSubtitleI18n: { ...(fieldsBase.prestationHeroSubtitleI18n ?? {}), ...effectiveDescI18n },
              }
            : {}),
          ...(status === "active"
            ? {
                needsAdminReview: false,
                adminReviewReason: null,
                adminReviewResolvedAt: new Date().toISOString(),
              }
            : {}),
        },
      };

      const saved = await api<{ item?: Publication }>(`/api/admin/publications?id=${encodeURIComponent(publication.id)}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const msg = didAutoTranslate
        ? "Cambios guardados y traducidos automáticamente a EN, PT, IT."
        : "Cambios guardados con éxito.";
      toast.success(msg);

      // Refresh admin data & update modal live publication
      await refreshResources(["publications", "dashboardHistory"]).catch(() => {});
      const refreshedFull = await fetchFullPublication(publication, true).catch(() => saved.item ?? null);
      if (refreshedFull) {
        hydrateFromPublication(refreshedFull);
        onPublicationUpdated?.(refreshedFull);
      }
      onSaved(msg);
      onChangeMode("view");
    } catch (error: any) {
      if (error?.status === 409) setSaveConflict(true);
      const message = String(error?.message ?? "").trim();
      toast.error(message ? `Error al guardar: ${message}` : "Error: no se pudo guardar la publicación.");
    } finally {
      setIsSaving(false);
      saveLockRef.current = false;
    }
  };

  if (!publication) return null;

  const titleInLang = normalizeVisibleText(pickI18nText(titleI18n, viewLang, String(titleI18n.es ?? "")));
  const descriptionInLang = htmlToReadableText(pickI18nText(descriptionI18n, viewLang, String(descriptionI18n.es ?? "")));
  const providerInfoInLang = htmlToReadableText(pickI18nText(providerInfoI18n, viewLang, ""));
  const previewHref = `/${isPrestacion ? "prestaciones" : "publicacion"}/${encodeURIComponent(publication.id)}?preview=admin`;

  // Split selected categories cleanly between primary Categories and other classification blocks
  const primaryCatDescSet = new Set((primaryCategoryGroup?.items ?? []).map((item) => item.description));
  const selectedPrimaryCats = primaryCategoryGroup
    ? categorySelections.filter((c) => primaryCatDescSet.has(c))
    : categorySelections;

  const renderLink = (value: unknown) => {
    const raw = String(value ?? "").trim();
    if (!raw) return <span className="text-slate-400">-</span>;
    if (/^(https?:\/\/|mailto:|tel:)/i.test(raw)) {
      return (
        <a
          href={raw}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 break-all font-medium text-[#007D94] underline decoration-[#00A9C6]/40 underline-offset-2 hover:text-[#005f70]"
        >
          <span>{raw}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" />
        </a>
      );
    }
    return <span className="break-all text-slate-800">{raw}</span>;
  };

  const renderQuickEditBadge = (label = "Editar") =>
    !isEditing ? (
      <button
        type="button"
        onClick={() => onChangeMode("edit")}
        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:border-[#00A9C6] hover:bg-cyan-50 hover:text-[#007D94]"
        title="Editar directamente en el modal"
      >
        <Pencil className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
    ) : null;

  const renderChipPicker = (
    options: Category[],
    selected: string[],
    onToggle: (val: string) => void,
    emptyText = "Sin opciones configuradas",
  ) => {
    if (!options.length) return <span className="text-sm text-slate-400">{emptyText}</span>;
    return (
      <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pr-1">
        {options.map((opt) => {
          const checked = selected.includes(opt.description);
          const label = pickI18nText(opt.descriptionI18n ?? null, viewLang, opt.description);
          return (
            <button
              key={opt.id || opt.description}
              type="button"
              onClick={() => onToggle(opt.description)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition ${
                checked
                  ? "border-[#00A9C6] bg-[#00A9C6]/15 font-semibold text-[#00697C] shadow-2xs"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/50 hover:bg-slate-50"
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                  checked ? "border-[#00A9C6] bg-[#00A9C6] text-white" : "border-slate-300 bg-white"
                }`}
              >
                {checked ? <Check className="h-3 w-3" /> : null}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-5"
        onClick={() => {
          if (!isSaving) onClose();
        }}
      >
        <div
          className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-50 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sticky Header (estilo Captura 3 + estado editable directo) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00A9C6]/15 to-cyan-100 text-[#007D94]">
                {isPrestacion ? <FileText className="h-6 w-6" /> : <Building2 className="h-6 w-6" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-xl font-bold text-slate-900 sm:text-2xl">
                    {titleInLang || publisherName || "Publicación"}
                  </h3>
                  <span className="rounded-md bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold tracking-wide text-white">
                    {formatPublicationCode(publication)}
                  </span>
                  {/* Quick Status Selector right in modal header */}
                  <div className="relative inline-flex items-center">
                    <select
                      aria-label="Cambiar estado de publicación"
                      value={status}
                      disabled={savingStatusQuick || isSaving}
                      onChange={(e) => { void handleQuickStatusChange(e.target.value); }}
                      className={`h-7 cursor-pointer appearance-none rounded-full border pl-3 pr-7 text-xs font-bold outline-none transition disabled:opacity-60 ${statusPillClass(status)}`}
                      title="Cambiar estado directamente"
                    >
                      <option value="active">Activo</option>
                      <option value="draft">Borrador</option>
                      <option value="paused">Pausado</option>
                      <option value="hidden">Oculto</option>
                      {!["active", "draft", "paused", "hidden"].includes(status) ? (
                        <option value={status}>{statusLabel(status)}</option>
                      ) : null}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
                  </div>
                  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${publicationTypeColors(publication)}`}>
                    {publicationTypeLabel(publication)}
                  </span>
                  {featured ? (
                    <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-[#007D94]">
                      Destacado
                    </span>
                  ) : null}
                  {partner ? (
                    <span className="inline-flex items-center rounded-full bg-cyan-100 px-2.5 py-0.5 text-xs font-semibold text-cyan-800">
                      Partner
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 truncate text-sm text-slate-500">
                  {normalizeVisibleText(publisherName || "Sin oferente")}
                  {providerEmail ? ` · ${normalizeVisibleText(providerEmail)}` : ""}
                  {publication.createdAt ? ` · Creada: ${new Date(publication.createdAt).toLocaleString("es-AR")}` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {showAdvancedPrestacionEditor ? (
                <button
                  type="button"
                  onClick={() => setShowAdvancedPrestacionEditor(false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Volver a la ficha</span>
                </button>
              ) : isEditing ? (
                <>
                  {saveConflict ? (
                    <div role="alert" className="max-w-sm rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      La publicación ha cambiado. Tu borrador sigue aquí. Copia los cambios que quieras conservar antes de recargar.
                      <button type="button" className="mt-2 block font-semibold underline" onClick={async () => {
                        if (!window.confirm("¿Recargar la versión actual? Se descartará el borrador de este formulario.")) return;
                        try {
                          const latest = await fetchFullPublication(publication, true);
                          hydrateFromPublication(latest);
                          onPublicationUpdated?.(latest);
                        } catch { toast.error("No se pudo recargar la publicación."); }
                      }}>Recargar versión actual</button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    disabled={isSaving || saveConflict}
                    onClick={() => { void handleSaveChanges(); }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#00A9C6] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0095AE] disabled:opacity-60"
                  >
                    {isSaving ? <RotateCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    <span>{isSaving ? (translatingAll ? "Traduciendo..." : "Guardando...") : "Guardar cambios"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      hydrateFromPublication(publication);
                      onChangeMode("view");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    <span>Cancelar</span>
                  </button>
                </>
              ) : (
                <>
                  <a
                    href={previewHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/70 px-3.5 py-2 text-sm font-semibold text-[#007D94] transition hover:bg-cyan-100"
                  >
                    <span>Ver en web</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                  {isPrestacion ? (
                    <button
                      type="button"
                      onClick={() => setShowAdvancedPrestacionEditor(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-800 transition hover:bg-teal-100"
                    >
                      <span>Bloques de prestación</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onChangeMode("edit")}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#00A9C6] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0095AE]"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>Editar</span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div ref={scrollBodyRef} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            {showAdvancedPrestacionEditor ? (
              <PublicationEditor
                isNewPublicationPage={false}
                showEditorForm
                aiModalOpen={false}
                initialPublication={publication}
                initialMode="edit"
                sessionKey={sessionKey}
                embeddedInModal
                onOpenEditorForm={() => {}}
                onCloseEditorForm={() => {
                  setShowAdvancedPrestacionEditor(false);
                  onClose();
                }}
                onCancelEdit={() => setShowAdvancedPrestacionEditor(false)}
                onSavingChange={setIsSaving}
                onSetAiModalOpen={() => {}}
                onSaved={(msg) => onSaved(msg)}
              />
            ) : (
              <>
                {/* Language Tabs + Translation Status Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-sm sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                      <Languages className="h-4 w-4 text-[#00A9C6]" />
                      <span>{isEditing ? "Editando en idioma:" : "Idioma:"}</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {LANG_OPTIONS.map((opt) => {
                        const active = viewLang === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => setViewLang(opt.code)}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                              active
                                ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D94]"
                                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isEditing ? (
                      <button
                        type="button"
                        disabled={translatingAll || isSaving}
                        onClick={() => { void handleTranslateAllNow(); }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-cyan-300 bg-cyan-50 px-3.5 py-1.5 text-xs font-bold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                      >
                        {translatingAll ? <RotateCw className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
                        <span>{translatingAll ? "Traduciendo..." : "Traducir todo a EN, PT, IT"}</span>
                      </button>
                    ) : null}
                    {currentMissingTranslations ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                        <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                        <span>Faltan idiomas — al guardar la IA traduce automáticamente</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Multilenguaje completo (ES, EN, PT, IT)</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Top 2-column summary: Resumen y Oferente + Plan, Precio y Métricas */}
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Card 1: Resumen y Oferente */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <FileText className="h-5 w-5 text-[#00A9C6]" />
                        <span>Resumen y Oferente</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {renderQuickEditBadge()}
                        <span className="max-w-[160px] truncate rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-500" title={publication.id}>
                          {publication.id}
                        </span>
                      </div>
                    </div>
                    <div className="grid gap-x-5 gap-y-3.5 sm:grid-cols-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Oferente</div>
                        {isEditing ? (
                          <input
                            value={publisherName}
                            onChange={(e) => setPublisherName(e.target.value)}
                            placeholder="Nombre del oferente"
                            className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-medium text-slate-900 outline-none focus:border-[#00A9C6] focus:ring-2 focus:ring-[#00A9C6]/20"
                          />
                        ) : (
                          <div className="mt-0.5 text-[15px] font-semibold text-slate-900">
                            {normalizeVisibleText(publisherName || "-")}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Email</div>
                        {isEditing ? (
                          <input
                            type="email"
                            value={providerEmail}
                            onChange={(e) => setProviderEmail(e.target.value)}
                            placeholder="email@oferente.com"
                            className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-medium text-slate-900 outline-none focus:border-[#00A9C6] focus:ring-2 focus:ring-[#00A9C6]/20"
                          />
                        ) : (
                          <div className="mt-0.5 break-all text-[15px] font-medium text-slate-800">
                            {normalizeVisibleText(providerEmail) || "-"}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Estado</div>
                        <select
                          value={status}
                          disabled={savingStatusQuick || isSaving}
                          onChange={(e) => { void handleQuickStatusChange(e.target.value); }}
                          className={`mt-1 h-10 w-full cursor-pointer rounded-xl border px-3 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-[#00A9C6]/25 ${statusPillClass(status)}`}
                        >
                          <option value="active">Activo</option>
                          <option value="draft">Borrador</option>
                          <option value="paused">Pausado</option>
                          <option value="hidden">Oculto</option>
                          {!["active", "draft", "paused", "hidden"].includes(status) ? (
                            <option value={status}>{statusLabel(status)}</option>
                          ) : null}
                        </select>
                        {expired ? <div className="mt-1 text-xs font-bold text-rose-600">Publicación vencida</div> : null}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Idiomas cargados</div>
                        <div className="mt-2 text-[15px] font-medium text-slate-800">
                          {activeLanguagesSummary.length ? activeLanguagesSummary.join(", ") : "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Creada</div>
                        <div className="mt-1 text-[15px] font-medium text-slate-700">
                          {publication.createdAt ? new Date(publication.createdAt).toLocaleString("es-AR") : "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Vencimiento</div>
                        {isEditing ? (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <input
                              type="date"
                              value={expirationDate}
                              onChange={(e) => setExpirationDate(e.target.value)}
                              className="h-9 min-w-[130px] flex-1 rounded-xl border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-[#00A9C6]"
                            />
                            <input
                              type="time"
                              value={expirationTime}
                              onChange={(e) => setExpirationTime(e.target.value)}
                              className="h-9 w-24 rounded-xl border border-slate-200 bg-white px-2 text-sm text-slate-900 outline-none focus:border-[#00A9C6]"
                            />
                            {expirationDate ? (
                              <button
                                type="button"
                                onClick={() => { setExpirationDate(""); setExpirationTime(""); }}
                                className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                              >
                                Quitar
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <div className="mt-1 text-[15px] font-medium text-slate-700">
                            {publication.expiration ? new Date(publication.expiration).toLocaleString("es-AR") : "Sin vencimiento"}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Plan, Precio y Métricas */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        <span>Plan, Precio y Métricas</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {renderQuickEditBadge()}
                        <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${isPaid ? "bg-violet-100 text-violet-700" : "bg-emerald-100 text-emerald-700"}`}>
                          {isPaid ? "Paga" : "Gratis"}
                        </span>
                      </div>
                    </div>
                    <div className="grid gap-x-5 gap-y-3.5 sm:grid-cols-2">
                      <div className={isEditing ? "sm:col-span-2" : ""}>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Precio publicado</div>
                        {isEditing ? (
                          <div className="mt-1 grid gap-2 sm:grid-cols-[100px_1fr_130px]">
                            <select
                              value={currency}
                              onChange={(e) => setCurrency(e.target.value)}
                              className="h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-[#00A9C6]"
                            >
                              <option value="">Moneda</option>
                              {CURRENCY_OPTIONS.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                              {currency && !CURRENCY_OPTIONS.includes(currency) ? <option value={currency}>{currency}</option> : null}
                            </select>
                            <input
                              value={price}
                              onChange={(e) => setPrice(e.target.value)}
                              placeholder="Ej: 150 o Precio a convenir"
                              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-[15px] text-slate-900 outline-none focus:border-[#00A9C6]"
                            />
                            <select
                              value={pricePeriod}
                              onChange={(e) => setPricePeriod(e.target.value)}
                              className="h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-800 outline-none focus:border-[#00A9C6]"
                            >
                              <option value="month">Mes</option>
                              <option value="person">Persona</option>
                              <option value="day">Día</option>
                              <option value="week">Semana</option>
                              <option value="year">Año</option>
                              <option value="hour">Hora</option>
                              <option value="service">Servicio</option>
                            </select>
                          </div>
                        ) : (
                          <div className="mt-0.5 text-base font-bold text-slate-900">
                            {price
                              ? `${currency || ""} ${price} / ${pricePeriodLabel(pricePeriod)}`.trim()
                              : "Gratis / No especificado"}
                          </div>
                        )}
                      </div>

                      <div className={isEditing ? "sm:col-span-2" : ""}>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Visibilidad y plan</div>
                        {isEditing ? (
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setFeatured((v) => !v)}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                                featured ? "border-[#00A9C6] bg-[#00A9C6]/15 text-[#00697C]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <span>{featured ? "✓ Destacada" : "Destacada"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPartner((v) => !v)}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                                partner ? "border-cyan-500 bg-cyan-100 text-cyan-900" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <span>{partner ? "✓ Partner" : "Partner"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsPaid((v) => !v)}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                                isPaid ? "border-violet-400 bg-violet-100 text-violet-800" : "border-emerald-300 bg-emerald-50 text-emerald-800"
                              }`}
                            >
                              <span>{isPaid ? "Plan: Paga" : "Plan: Gratis"}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="mt-0.5 text-[15px] font-medium text-slate-800">
                            {[featured ? "Destacada" : "Estándar", partner ? "Partner" : null].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="sm:col-span-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Precios alternativos</span>
                            <button
                              type="button"
                              onClick={() => setExtraPrices((prev) => [...prev, { currency: "EUR", amount: "" }])}
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#007D94] hover:underline"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Agregar moneda</span>
                            </button>
                          </div>
                          {extraPrices.length > 0 ? (
                            <div className="mt-1.5 space-y-1.5">
                              {extraPrices.map((ep, idx) => (
                                <div key={`ep-${idx}`} className="flex items-center gap-2">
                                  <select
                                    value={ep.currency}
                                    onChange={(e) =>
                                      setExtraPrices((prev) => prev.map((item, i) => (i === idx ? { ...item, currency: e.target.value } : item)))
                                    }
                                    className="h-9 w-24 rounded-lg border border-slate-200 bg-white px-2 text-sm"
                                  >
                                    {CURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                                  </select>
                                  <input
                                    value={ep.amount}
                                    onChange={(e) =>
                                      setExtraPrices((prev) => prev.map((item, i) => (i === idx ? { ...item, amount: e.target.value } : item)))
                                    }
                                    placeholder="Monto"
                                    className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setExtraPrices((prev) => prev.filter((_, i) => i !== idx))}
                                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : extraPrices.length > 0 ? (
                        <div className="sm:col-span-2">
                          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Precios alternativos</div>
                          <div className="mt-0.5 text-[15px] font-medium text-slate-800">
                            {extraPrices.map((item) => `${item.currency} ${item.amount}`).join(" · ")}
                          </div>
                        </div>
                      ) : null}

                      <div className="sm:col-span-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Rendimiento</div>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                            <div className="text-xs font-medium text-slate-500">Visitas</div>
                            <div className="text-base font-bold text-slate-900">{analytics.views}</div>
                          </div>
                          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                            <div className="text-xs font-medium text-slate-500">Leads</div>
                            <div className="text-base font-bold text-slate-900">{analytics.leads}</div>
                          </div>
                          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                            <div className="text-xs font-medium text-slate-500">Favoritos</div>
                            <div className="text-base font-bold text-slate-900">{analytics.favorites}</div>
                          </div>
                          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                            <div className="text-xs font-medium text-slate-500">Compartidos</div>
                            <div className="text-base font-bold text-slate-900">{analytics.shares}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 3: Datos de la publicación */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                      <MapPinned className="h-5 w-5 text-[#00A9C6]" />
                      <span>Datos de la publicación</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderQuickEditBadge("Editar datos")}
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {isEditing ? "Editando:" : "Vista:"} {LANG_OPTIONS.find((l) => l.code === viewLang)?.label}
                      </span>
                    </div>
                  </div>

                  {/* Título de la publicación */}
                  <div className="mb-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Título de la publicación ({viewLang.toUpperCase()})
                      </div>
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setAiRefineState({
                                isOpen: true,
                                fieldType: "title",
                                currentValue: String(titleI18n[viewLang] ?? titleI18n.es ?? ""),
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Reformular con IA</span>
                          </button>
                          <button
                            type="button"
                            disabled={translatingField === "title"}
                            onClick={() => {
                              void translateTextField("title", String(titleI18n.es ?? ""), false, (trans) => {
                                setTitleI18n((prev) => ({ ...prev, ...trans }));
                              });
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50"
                          >
                            <Languages className="h-3.5 w-3.5" />
                            <span>{translatingField === "title" ? "Traduciendo..." : "Traducir EN/PT/IT"}</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                    {isEditing ? (
                      <input
                        value={String(titleI18n[viewLang] ?? "")}
                        onChange={(e) => setTitleI18n((prev) => ({ ...prev, [viewLang]: e.target.value }))}
                        placeholder={`Título en ${viewLang.toUpperCase()}...`}
                        className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-lg font-bold text-slate-900 outline-none focus:border-[#00A9C6] focus:ring-2 focus:ring-[#00A9C6]/20"
                      />
                    ) : (
                      <div className="mt-1 text-lg font-bold text-slate-900 sm:text-xl">
                        {titleInLang || "-"}
                      </div>
                    )}
                  </div>

                  {/* Categorías y Subcategorías (siempre claras, marcables/desmarcables en edición!) */}
                  <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {/* Categorías principales */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          {primaryCategoryGroup?.label || "Categorías"} ({selectedPrimaryCats.length})
                        </div>
                        {renderQuickEditBadge("Cambiar")}
                      </div>
                      {isEditing && primaryCategoryGroup ? (
                        renderChipPicker(primaryCategoryGroup.items, categorySelections, (val) =>
                          toggleInList(categorySelections, val, setCategorySelections),
                        )
                      ) : (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {selectedPrimaryCats.length ? (
                            selectedPrimaryCats.map((cat) => (
                              <span key={cat} className="rounded-full border border-cyan-200 bg-cyan-50/80 px-2.5 py-0.5 text-sm font-medium text-[#00697C]">
                                {cat}
                              </span>
                            ))
                          ) : (
                            <span className="text-[15px] text-slate-400">-</span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Subcategorías */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Subcategorías ({subcategorySelections.length})
                        </div>
                      </div>
                      {isEditing ? (
                        renderChipPicker(
                          availableSubcategories,
                          subcategorySelections,
                          (val) => toggleInList(subcategorySelections, val, setSubcategorySelections),
                          "Seleccioná al menos una categoría para ver subcategorías",
                        )
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">
                          {subcategorySelections.join(", ") || "-"}
                        </div>
                      )}
                    </div>

                    {/* Tipo de perfil */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Tipo de perfil ({providerTypes.length})
                      </div>
                      {isEditing ? (
                        renderChipPicker(tipoRoots, providerTypes, (val) => toggleInList(providerTypes, val, setProviderTypes))
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">{providerTypes.join(", ") || "-"}</div>
                      )}
                    </div>

                    {/* Actividad */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Actividad ({providerActivities.length})
                      </div>
                      {isEditing ? (
                        renderChipPicker(actividadRoots, providerActivities, (val) =>
                          toggleInList(providerActivities, val, setProviderActivities),
                        )
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">{providerActivities.join(", ") || "-"}</div>
                      )}
                    </div>

                    {/* Modalidad */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Modalidad ({providerModalities.length})
                      </div>
                      {isEditing ? (
                        renderChipPicker(modalidadRoots, providerModalities, (val) =>
                          toggleInList(providerModalities, val, setProviderModalities),
                        )
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">{providerModalities.join(", ") || "-"}</div>
                      )}
                    </div>

                    {/* Idiomas del servicio */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Idiomas del servicio ({serviceLanguages.length})
                      </div>
                      {isEditing ? (
                        <div className="space-y-2">
                          {renderChipPicker(idiomaRoots, serviceLanguages, (val) =>
                            toggleInList(serviceLanguages, val, setServiceLanguages),
                          )}
                          <div className="flex gap-2">
                            <input
                              value={customLanguageInput}
                              onChange={(e) => setCustomLanguageInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && customLanguageInput.trim()) {
                                  e.preventDefault();
                                  const nextVal = customLanguageInput.trim();
                                  if (!serviceLanguages.includes(nextVal)) setServiceLanguages((prev) => [...prev, nextVal]);
                                  setCustomLanguageInput("");
                                }
                              }}
                              placeholder="Agregar otro idioma (Enter)..."
                              className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = customLanguageInput.trim();
                                if (!nextVal) return;
                                if (!serviceLanguages.includes(nextVal)) setServiceLanguages((prev) => [...prev, nextVal]);
                                setCustomLanguageInput("");
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              + Agregar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">{serviceLanguages.join(", ") || "-"}</div>
                      )}
                    </div>

                    {/* Bloques adicionales de filtros/clasificación (agrupados prolijamente por bloque!) */}
                    {extraClassificationGroups.length > 0 ? (
                      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 sm:col-span-2 lg:col-span-3">
                        <div className="mb-2 flex items-center justify-between">
                          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Bloques de clasificación y filtros
                          </div>
                          {renderQuickEditBadge("Marcar / desmarcar")}
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {extraClassificationGroups.map((group) => {
                            const selectedInGroup = group.items.filter((item) => categorySelections.includes(item.description));
                            const isExpanded = isEditing || Boolean(openExtraGroupKeys[group.key]);
                            return (
                              <div key={group.key} className="rounded-xl border border-slate-200/70 bg-white p-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenExtraGroupKeys((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                                  }
                                  className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                                >
                                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    {group.label}
                                  </span>
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
                                    {selectedInGroup.length}/{group.items.length}
                                  </span>
                                </button>
                                {isEditing ? (
                                  <div className="mt-2">
                                    {renderChipPicker(group.items, categorySelections, (val) =>
                                      toggleInList(categorySelections, val, setCategorySelections),
                                    )}
                                  </div>
                                ) : (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {selectedInGroup.length ? (
                                      selectedInGroup.map((item) => (
                                        <span key={item.id} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-sm font-medium text-slate-800">
                                          {pickI18nText(item.descriptionI18n ?? null, viewLang, item.description)}
                                        </span>
                                      ))
                                    ) : isExpanded ? (
                                      <span className="text-sm text-slate-400">Ninguno marcado</span>
                                    ) : (
                                      <span className="text-sm text-slate-400">-</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {/* Prestaciones vinculadas */}
                    {!isPrestacion && prestacionRoots.length > 0 ? (
                      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 sm:col-span-2 lg:col-span-3">
                        <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Prestaciones vinculadas ({prestaciones.length})
                        </div>
                        {isEditing ? (
                          renderChipPicker(prestacionRoots, prestaciones, (val) => toggleInList(prestaciones, val, setPrestaciones))
                        ) : (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {prestaciones.length ? (
                              prestaciones.map((item) => (
                                <span key={item} className="rounded-full border border-teal-200 bg-teal-50 px-3 py-0.5 text-sm font-medium text-teal-800">
                                  {item}
                                </span>
                              ))
                            ) : (
                              <span className="text-[15px] text-slate-400">-</span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {/* Destino / Ciudad */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Destino / Ciudad</div>
                      {isEditing ? (
                        <div className="mt-1.5 space-y-2">
                          <input
                            list="tgn-modal-countries-list"
                            value={country}
                            onChange={(e) => setCountry(e.target.value)}
                            placeholder="País destino"
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                          />
                          <input
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Ciudad destino"
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                          />
                          <datalist id="tgn-modal-countries-list">
                            {countryCatalog.map((c) => <option key={c} value={c} />)}
                          </datalist>
                        </div>
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">
                          {[city, country].filter(Boolean).join(", ") || "-"}
                        </div>
                      )}
                    </div>

                    {/* Sede principal (+ extras) */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2" : ""}`}>
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Sede principal</div>
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => setHeadquarters((prev) => [...prev, { country: "", city: "", mapUrl: "" }])}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#007D94] hover:underline"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Agregar sede</span>
                          </button>
                        ) : null}
                      </div>
                      {isEditing ? (
                        <div className="mt-1.5 space-y-2">
                          {headquarters.map((hq, idx) => (
                            <div key={`hq-${idx}`} className="grid gap-1.5 sm:grid-cols-[1fr_1fr_1fr_auto]">
                              <input
                                list="tgn-modal-countries-list"
                                value={hq.country}
                                onChange={(e) =>
                                  setHeadquarters((prev) => prev.map((item, i) => (i === idx ? { ...item, country: e.target.value } : item)))
                                }
                                placeholder="País sede"
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                              />
                              <input
                                value={hq.city}
                                onChange={(e) =>
                                  setHeadquarters((prev) => prev.map((item, i) => (i === idx ? { ...item, city: e.target.value } : item)))
                                }
                                placeholder="Ciudad sede"
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                              />
                              <input
                                value={hq.mapUrl}
                                onChange={(e) =>
                                  setHeadquarters((prev) => prev.map((item, i) => (i === idx ? { ...item, mapUrl: e.target.value } : item)))
                                }
                                placeholder="URL mapa (opc.)"
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                              />
                              {headquarters.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => setHeadquarters((prev) => prev.filter((_, i) => i !== idx))}
                                  className="rounded-lg border border-rose-200 px-2 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">
                          {headquarters
                            .map((loc) => [loc.city, loc.country].filter(Boolean).join(", "))
                            .filter(Boolean)
                            .join(" · ") || "-"}
                        </div>
                      )}
                    </div>

                    {/* Tipos de viajeros & Turismo */}
                    <div className={`rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 ${isEditing ? "sm:col-span-2 lg:col-span-3" : ""}`}>
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Tipos de viajeros y turismo</div>
                      {isEditing ? (
                        <div className="mt-2 grid gap-3 sm:grid-cols-2">
                          <select
                            value={receivingCountriesMode}
                            onChange={(e) => setReceivingCountriesMode(e.target.value as "all" | "only" | "except")}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
                          >
                            <option value="all">Recibe viajeros de todos los países</option>
                            <option value="only">Solo ciertos países</option>
                            <option value="except">Todos los países excepto...</option>
                          </select>
                          <select
                            value={tourismType}
                            onChange={(e) => setTourismType(e.target.value === "emisivo" ? "emisivo" : "receptivo")}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
                          >
                            <option value="receptivo">Turismo Receptivo</option>
                            <option value="emisivo">Turismo Emisivo</option>
                          </select>
                          {receivingCountriesMode !== "all" ? (
                            <div className="sm:col-span-2">
                              <CountryMultiSelect
                                label={receivingCountriesMode === "except" ? "Países que NO recibe" : "Países que recibe"}
                                selected={receivingCountries}
                                onChange={setReceivingCountries}
                                placeholder="Seleccionar países..."
                              />
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="mt-1 text-[15px] font-medium text-slate-900">
                          {receivingModeLabel(receivingCountriesMode)}
                          {receivingCountries.length ? ` (${receivingCountries.join(", ")})` : ""} ·{" "}
                          {tourismType === "emisivo" ? "Emisivo" : "Receptivo"}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Contacto & Enlaces */}
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-[15px]">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Contacto y Enlaces</div>
                      {isEditing ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSocialLinksDetailed((prev) => [
                              ...prev,
                              { kind: "instagram", label: "", labelI18n: { es: "" }, url: "" },
                            ])
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-[#007D94] hover:bg-cyan-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Agregar enlace social</span>
                        </button>
                      ) : (
                        renderQuickEditBadge()
                      )}
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Web principal</div>
                        {isEditing ? (
                          <input
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                            placeholder="https://..."
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                          />
                        ) : (
                          <div className="mt-0.5">{renderLink(website)}</div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Dirección / Mapa</div>
                        {isEditing ? (
                          <input
                            value={locationAddress}
                            onChange={(e) => setLocationAddress(e.target.value)}
                            placeholder="Dirección o link de Google Maps"
                            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                          />
                        ) : (
                          <div className="mt-0.5">{renderLink(locationAddress)}</div>
                        )}
                      </div>
                      {isEditing || providerCommentsUrl ? (
                        <div className="sm:col-span-2">
                          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Enlace de reseñas / comentarios</div>
                          {isEditing ? (
                            <input
                              value={providerCommentsUrl}
                              onChange={(e) => setProviderCommentsUrl(e.target.value)}
                              placeholder="https://..."
                              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                            />
                          ) : (
                            <div className="mt-0.5">{renderLink(providerCommentsUrl)}</div>
                          )}
                        </div>
                      ) : null}
                    </div>

                    {socialLinksDetailed.length > 0 ? (
                      <div className="mt-3.5 space-y-2 border-t border-slate-200/70 pt-3">
                        {isEditing ? (
                          socialLinksDetailed.map((link, idx) => (
                            <div key={`edit-social-${idx}`} className="grid gap-2 sm:grid-cols-[130px_1fr_1.4fr_auto]">
                              <select
                                value={link.kind}
                                onChange={(e) =>
                                  setSocialLinksDetailed((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, kind: e.target.value } : item)),
                                  )
                                }
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                              >
                                {LINK_KIND_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                              </select>
                              <input
                                value={String(link.labelI18n?.[viewLang] ?? (viewLang === "es" ? link.label : "") ?? "")}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSocialLinksDetailed((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            label: viewLang === "es" ? val : item.label,
                                            labelI18n: { ...(item.labelI18n ?? {}), [viewLang]: val },
                                          }
                                        : item,
                                    ),
                                  );
                                }}
                                placeholder={`Etiqueta (${viewLang.toUpperCase()})`}
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                              />
                              <input
                                value={link.url}
                                onChange={(e) =>
                                  setSocialLinksDetailed((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item)),
                                  )
                                }
                                placeholder="https://..."
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => setSocialLinksDetailed((prev) => prev.filter((_, i) => i !== idx))}
                                className="rounded-lg border border-rose-200 bg-white px-2.5 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ))
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {socialLinksDetailed.map((link, idx) => {
                              const lbl = pickI18nText(link.labelI18n ?? null, viewLang, link.label || link.kind || "Enlace");
                              return (
                                <div key={`view-social-${idx}`}>
                                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">{lbl}</div>
                                  <div className="mt-0.5">{renderLink(link.url)}</div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* Descripciones */}
                  <div className="mt-4 space-y-3.5">
                    {/* Descripción principal */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Descripción principal ({viewLang.toUpperCase()})
                        </div>
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAiRefineState({
                                  isOpen: true,
                                  fieldType: "description",
                                  currentValue: String(descriptionI18n[viewLang] ?? descriptionI18n.es ?? ""),
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Reformular con IA</span>
                            </button>
                            <button
                              type="button"
                              disabled={translatingField === "description"}
                              onClick={() => {
                                void translateTextField("description", String(descriptionI18n.es ?? ""), true, (trans) => {
                                  setDescriptionI18n((prev) => ({ ...prev, ...trans }));
                                });
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50"
                            >
                              <Languages className="h-3.5 w-3.5" />
                              <span>{translatingField === "description" ? "Traduciendo..." : "Traducir EN/PT/IT"}</span>
                            </button>
                          </div>
                        ) : (
                          renderQuickEditBadge()
                        )}
                      </div>
                      {isEditing ? (
                        <div className="rounded-xl bg-white">
                          <RichTextEditor
                            value={String(descriptionI18n[viewLang] ?? "")}
                            onChange={(next) => setDescriptionI18n((prev) => ({ ...prev, [viewLang]: next }))}
                            placeholder={`Descripción en ${viewLang.toUpperCase()}...`}
                          />
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
                          {descriptionInLang || "-"}
                        </div>
                      )}
                    </div>

                    {/* Descripción del oferente */}
                    {isEditing || providerInfoInLang ? (
                      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Descripción del oferente ({viewLang.toUpperCase()})
                          </div>
                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setAiRefineState({
                                    isOpen: true,
                                    fieldType: "provider_info",
                                    currentValue: String(providerInfoI18n[viewLang] ?? providerInfoI18n.es ?? ""),
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Reformular con IA</span>
                              </button>
                              <button
                                type="button"
                                disabled={translatingField === "providerInfo"}
                                onClick={() => {
                                  void translateTextField("providerInfo", String(providerInfoI18n.es ?? ""), true, (trans) => {
                                    setProviderInfoI18n((prev) => ({ ...prev, ...trans }));
                                  });
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50"
                              >
                                <Languages className="h-3.5 w-3.5" />
                                <span>{translatingField === "providerInfo" ? "Traduciendo..." : "Traducir EN/PT/IT"}</span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                        {isEditing ? (
                          <div className="rounded-xl bg-white">
                            <RichTextEditor
                              value={String(providerInfoI18n[viewLang] ?? "")}
                              onChange={(next) => setProviderInfoI18n((prev) => ({ ...prev, [viewLang]: next }))}
                              placeholder={`Información del oferente en ${viewLang.toUpperCase()}...`}
                            />
                          </div>
                        ) : (
                          <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
                            {providerInfoInLang}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {/* Bloques adicionales de descripción */}
                    {isEditing || extraDescriptions.length > 0 ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Bloques de descripción adicionales ({extraDescriptions.length})
                          </div>
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExtraDescriptions((prev) => [
                                  ...prev,
                                  {
                                    title: "",
                                    body: "",
                                    titleI18n: { es: "" },
                                    bodyI18n: { es: "" },
                                    lang: viewLang,
                                    visibleInCard: false,
                                  },
                                ])
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold text-[#007D94] hover:bg-cyan-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Agregar bloque</span>
                            </button>
                          ) : null}
                        </div>
                        {extraDescriptions.map((block, idx) => {
                          const blockTitle = pickI18nText(block.titleI18n ?? null, viewLang, block.title || `Bloque ${idx + 1}`);
                          const blockBody = htmlToReadableText(pickI18nText(block.bodyI18n ?? null, viewLang, block.body || ""));
                          return (
                            <div key={`extra-desc-${idx}`} className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-4">
                              {isEditing ? (
                                <div className="space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <input
                                      value={String(block.titleI18n?.[viewLang] ?? (viewLang === "es" ? block.title : "") ?? "")}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setExtraDescriptions((prev) =>
                                          prev.map((item, i) =>
                                            i === idx
                                              ? {
                                                  ...item,
                                                  title: viewLang === "es" ? val : item.title,
                                                  titleI18n: { ...(item.titleI18n ?? {}), [viewLang]: val },
                                                }
                                              : item,
                                          ),
                                        );
                                      }}
                                      placeholder={`Título del bloque (${viewLang.toUpperCase()})`}
                                      className="h-10 min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-bold text-slate-900"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(block.visibleInCard)}
                                          onChange={(e) =>
                                            setExtraDescriptions((prev) =>
                                              prev.map((item, i) => (i === idx ? { ...item, visibleInCard: e.target.checked } : item)),
                                            )
                                          }
                                          className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                                        />
                                        <span>Visible en tarjeta</span>
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAiRefineState({
                                            isOpen: true,
                                            fieldType: "extra_block",
                                            blockIndex: idx,
                                            currentTitleValue: String(block.titleI18n?.[viewLang] ?? block.title ?? ""),
                                            currentValue: String(block.bodyI18n?.[viewLang] ?? block.body ?? ""),
                                          })
                                        }
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                                      >
                                        <Sparkles className="h-3.5 w-3.5" />
                                        <span>IA</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setExtraDescriptions((prev) => prev.filter((_, i) => i !== idx))}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        <span>Quitar</span>
                                      </button>
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-white">
                                    <RichTextEditor
                                      value={String(block.bodyI18n?.[viewLang] ?? (viewLang === "es" ? block.body : "") ?? "")}
                                      onChange={(val) =>
                                        setExtraDescriptions((prev) =>
                                          prev.map((item, i) =>
                                            i === idx
                                              ? {
                                                  ...item,
                                                  body: viewLang === "es" ? val : item.body,
                                                  bodyI18n: { ...(item.bodyI18n ?? {}), [viewLang]: val },
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                      placeholder={`Contenido del bloque (${viewLang.toUpperCase()})...`}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-base font-bold text-slate-900">{blockTitle}</div>
                                    {block.visibleInCard ? (
                                      <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-[#007D94]">
                                        Visible en tarjeta
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
                                    {blockBody || "-"}
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  {/* Logo y Galería de imágenes (quitar, subir, agregar URL, portada y orden!) */}
                  <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-[240px_1fr]">
                    {/* Logo */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Logo del oferente</div>
                        {renderQuickEditBadge("Cambiar")}
                      </div>
                      <div className="mt-2.5 flex flex-col gap-2.5">
                        {providerLogo ? (
                          <div className="relative w-fit">
                            <button
                              type="button"
                              onClick={() => setExpandedImage(providerLogo)}
                              className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={providerLogo}
                                alt="Logo del oferente"
                                referrerPolicy="no-referrer"
                                className="h-24 w-24 object-cover transition duration-200 group-hover:scale-105"
                              />
                            </button>
                            {isEditing ? (
                              <button
                                type="button"
                                onClick={() => { setProviderLogo(""); setProviderLogoAsset(null); }}
                                className="absolute -right-2 -top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                                title="Quitar logo"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400">Sin logo</span>
                        )}
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              ref={logoFileInputRef}
                              type="file"
                              accept={IMAGE_FILE_ACCEPT}
                              className="hidden"
                              onChange={(e) => { void handleUploadLogo(e.target.files?.[0] ?? null); }}
                            />
                            <button
                              type="button"
                              disabled={uploadingLogo}
                              onClick={() => logoFileInputRef.current?.click()}
                              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#007D94] hover:bg-cyan-100 disabled:opacity-50"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>{uploadingLogo ? "Subiendo logo..." : "Subir logo"}</span>
                            </button>
                            <input
                              value={providerLogo}
                              onChange={(e) => setProviderLogo(e.target.value)}
                              placeholder="o pegá URL del logo..."
                              className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* Galería de imágenes */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                          <ImageIcon className="h-4 w-4" />
                          <span>Galería de imágenes ({images.length})</span>
                        </div>
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              ref={imageFileInputRef}
                              type="file"
                              multiple
                              accept={IMAGE_FILE_ACCEPT}
                              className="hidden"
                              onChange={(e) => { void handleUploadImages(e.target.files); }}
                            />
                            <button
                              type="button"
                              disabled={uploadingImages}
                              onClick={() => imageFileInputRef.current?.click()}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#00A9C6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0095AE] disabled:opacity-50"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>{uploadingImages ? "Subiendo..." : "+ Subir imágenes"}</span>
                            </button>
                          </div>
                        ) : (
                          renderQuickEditBadge("Quitar / añadir")
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {images.length ? (
                          images.map((img, idx) => (
                            <div
                              key={`pub-img-${idx}-${img.slice(0, 24)}`}
                              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
                            >
                              <button
                                type="button"
                                onClick={() => setExpandedImage(img)}
                                className="block w-full cursor-pointer"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img}
                                  alt={`imagen-${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="h-28 w-full object-cover transition duration-200 group-hover:scale-105"
                                />
                              </button>
                              {idx === 0 ? (
                                <span className="absolute left-2 top-2 rounded-full bg-slate-900/85 px-2 py-0.5 text-[11px] font-bold text-white">
                                  Portada
                                </span>
                              ) : null}
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveImage(img)}
                                    className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-rose-600/95 text-white shadow transition hover:bg-rose-700"
                                    title="Quitar imagen"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                  <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-white px-2 py-1.5">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => handleMoveImage(idx, idx - 1)}
                                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                                        title="Mover a la izquierda"
                                      >
                                        <ArrowLeft className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === images.length - 1}
                                        onClick={() => handleMoveImage(idx, idx + 1)}
                                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                                        title="Mover a la derecha"
                                      >
                                        <ArrowRight className="h-3 w-3" />
                                      </button>
                                    </div>
                                    {idx > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => handleMoveImage(idx, 0)}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                        title="Poner como portada"
                                      >
                                        <Star className="h-3 w-3" />
                                        <span>Portada</span>
                                      </button>
                                    ) : (
                                      <span className="text-[11px] font-semibold text-emerald-700">Principal</span>
                                    )}
                                  </div>
                                </>
                              ) : null}
                            </div>
                          ))
                        ) : (
                          <span className="col-span-full text-sm text-slate-400">Sin imágenes cargadas.</span>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
                          <input
                            value={newImageUrlDraft}
                            onChange={(e) => setNewImageUrlDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddImageUrls();
                              }
                            }}
                            placeholder="Pegar URL de imagen (https://...) para añadir"
                            className="h-9 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                          />
                          <button
                            type="button"
                            onClick={handleAddImageUrls}
                            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Añadir URL</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Sticky Bottom Footer */}
          {!showAdvancedPrestacionEditor ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-white px-5 py-3.5 sm:px-6">
              {isEditing ? (
                <>
                  <p className="text-sm text-slate-600">
                    Al guardar cambios, la IA traduce automáticamente cualquier texto modificado o idioma faltante (<b className="text-slate-900">EN, PT, IT</b>).
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={translatingAll || isSaving}
                      onClick={() => { void handleTranslateAllNow(); }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-4 py-2.5 text-sm font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                    >
                      <Languages className="h-4 w-4" />
                      <span>{translatingAll ? "Traduciendo..." : "Traducir todo"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => { void handleSaveChanges(); }}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#00A9C6] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0095AE] disabled:opacity-60"
                    >
                      {isSaving ? <RotateCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      <span>{isSaving ? (translatingAll ? "Traduciendo y guardando..." : "Guardando...") : "Guardar cambios"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        hydrateFromPublication(publication);
                        onChangeMode("view");
                      }}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-500">
                    Podés cambiar el <b className="text-slate-800">Estado</b> directo arriba o tocar <b className="text-slate-800">Editar</b> para modificar cualquier campo acá mismo.
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onChangeMode("edit")}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#00A9C6] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0095AE]"
                    >
                      <Pencil className="h-4 w-4" />
                      <span>Editar publicación</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      Cerrar
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* AI Field Refine Modal */}
      <AiFieldRefineModal
        isOpen={aiRefineState.isOpen}
        onClose={() => setAiRefineState((prev) => ({ ...prev, isOpen: false }))}
        fieldType={aiRefineState.fieldType}
        currentValue={aiRefineState.currentValue}
        currentTitleValue={aiRefineState.currentTitleValue}
        blockIndex={aiRefineState.blockIndex}
        metadata={{
          title: String(titleI18n.es ?? ""),
          publisherName,
          category: categorySelections.join(", "),
          city,
          country,
          url: website,
          mainDescription: String(descriptionI18n.es ?? ""),
          previousBlocks:
            typeof aiRefineState.blockIndex === "number"
              ? extraDescriptions.slice(0, aiRefineState.blockIndex).map((b) => ({
                  title: String(b.titleI18n?.es || b.title || ""),
                  body: String(b.bodyI18n?.es || b.body || ""),
                }))
              : [],
        }}
        onApply={(data) => {
          const { resultText, resultTitle, translations, blockIndex, promptUsed } = data;
          if (aiRefineState.fieldType === "title") {
            if (resultText) {
              if (translations && (translations.en || translations.pt || translations.it)) {
                setTitleI18n((prev) => ({
                  ...prev,
                  ...translations,
                  [viewLang]: resultText,
                  ...(viewLang === "es" ? { es: resultText } : {}),
                }));
              } else {
                setTitleI18n((prev) => ({ ...prev, [viewLang]: resultText, ...(viewLang === "es" ? { es: resultText } : {}) }));
              }
              toast.success("Título reformulado con IA.");
            }
          } else if (aiRefineState.fieldType === "description") {
            if (resultText) {
              if (translations && (translations.en || translations.pt || translations.it)) {
                setDescriptionI18n((prev) => ({
                  ...prev,
                  ...translations,
                  [viewLang]: resultText,
                  ...(viewLang === "es" ? { es: resultText } : {}),
                }));
              } else {
                setDescriptionI18n((prev) => ({ ...prev, [viewLang]: resultText, ...(viewLang === "es" ? { es: resultText } : {}) }));
              }
              toast.success("Descripción reformulada con IA.");
            }
          } else if (aiRefineState.fieldType === "provider_info") {
            if (resultText) {
              if (translations && (translations.en || translations.pt || translations.it)) {
                setProviderInfoI18n((prev) => ({
                  ...prev,
                  ...translations,
                  [viewLang]: resultText,
                  ...(viewLang === "es" ? { es: resultText } : {}),
                }));
              } else {
                setProviderInfoI18n((prev) => ({ ...prev, [viewLang]: resultText, ...(viewLang === "es" ? { es: resultText } : {}) }));
              }
              toast.success("Descripción del oferente reformulada con IA.");
            }
          } else if (aiRefineState.fieldType === "extra_block") {
            const targetIdx = typeof blockIndex === "number" ? blockIndex : aiRefineState.blockIndex;
            if (typeof targetIdx === "number") {
              setExtraDescriptions((prev) =>
                prev.map((item, i) => {
                  if (i !== targetIdx) return item;
                  const nextTitleI18n = translations?.titleI18n
                    ? { ...(item.titleI18n ?? {}), ...translations.titleI18n, [viewLang]: resultTitle || item.titleI18n?.[viewLang] || "" }
                    : resultTitle
                      ? { ...(item.titleI18n ?? {}), [viewLang]: resultTitle }
                      : item.titleI18n;
                  const nextBodyI18n = translations?.bodyI18n
                    ? { ...(item.bodyI18n ?? {}), ...translations.bodyI18n, [viewLang]: resultText }
                    : { ...(item.bodyI18n ?? {}), [viewLang]: resultText };
                  return {
                    ...item,
                    title: viewLang === "es" && resultTitle ? resultTitle : item.title || nextTitleI18n?.es || resultTitle || "",
                    body: viewLang === "es" ? resultText : item.body || nextBodyI18n?.es || resultText,
                    titleI18n: nextTitleI18n,
                    bodyI18n: nextBodyI18n,
                    prompt: promptUsed || item.prompt,
                  };
                }),
              );
              toast.success("Bloque reformulado con IA.");
            }
          }
          setAiRefineState((prev) => ({ ...prev, isOpen: false }));
        }}
      />

      {/* Image Lightbox */}
      {expandedImage ? (
        <div
          className="fixed inset-0 z-[360] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setExpandedImage(null)}
        >
          <div className="relative max-h-[90vh] max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setExpandedImage(null)}
              className="absolute -right-2 -top-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition hover:bg-slate-100"
              aria-label="Cerrar imagen"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={expandedImage}
              alt="Vista ampliada"
              referrerPolicy="no-referrer"
              className="max-h-[85vh] max-w-full rounded-2xl border border-white/20 object-contain shadow-2xl"
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
