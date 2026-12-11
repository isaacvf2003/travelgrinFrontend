"use client";

import { providerExtraNotes } from "@/app/lib/providerDraftPresentation";

import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  FileText,
  ImageIcon,
  Languages,
  MapPinned,
  RotateCw,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import {
  validatePublicationImages,
  uploadImageAsset,
  uploadRemoteImageAssetToCloudinary,
  type ImageAsset,
} from "@/app/lib/cloudinaryUpload";
import CountryMultiSelect from "@/components/CountryMultiSelect";
import RichTextEditor from "@/components/RichTextEditor";
import AiScraperModal, { type ScrapedPublicationDraft } from "@/components/admin/AiScraperModal";
import AiFieldRefineModal, { type RefineFieldType } from "@/components/AiFieldRefineModal";
import {
  ensurePublicationTranslations,
  isPublicationMissingTranslations,
} from "@/app/lib/publicationTranslationHelper";
import { api, fetchFullPublication } from "../shared/api";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import { renderLangTabs } from "../shared/LangTabs";
import { AdminEditorSection } from "../shared/StatsChartCard";
import {
  booleanLike,
  firstNonEmpty,
  firstNonEmptyI18n,
  getLangEditValue,
  getLangMediaValue,
  imageAssetToUrl,
  isPaidPublication,
  isUsableImageUrl,
  normalizeComparable,
  normalizeProviderPlanLabel,
  normalizeStringArray,
  normalizeTaxonomyTypeAlias,
  parseProviderLinks,
  parseTravelServiceExtra,
  providerSubmissionDetailRows,
  providerDisplayName,
  providerRequestKindDisplayLabel,
  providerRootEmail,
  readValidStoredAiApiKey,
  serviceEffectiveStatus,
  setLangText,
} from "../shared/helpers";
import {
  createEmptyPrestacionColorBlock,
  createEmptyPrestacionFaq,
  createEmptyPrestacionHeroInfoBlock,
  createEmptyPrestacionResource,
  createEmptyPrestacionStep,
  IMAGE_FILE_ACCEPT,
  type Category,
  type ExtraDescription,
  type ExtraPrice,
  type FilterGroup,
  type Lang,
  type LocationInput,
  type PrestacionColorBlock,
  type PrestacionFaq,
  type PrestacionHeroInfoBlock,
  type PrestacionResource,
  type PrestacionStep,
  type Publication,
  type SocialLinkDetail,
  type TravelService,
} from "../shared/types";

export type PublicationEditorProps = {
  isNewPublicationPage: boolean;
  showEditorForm: boolean;
  aiModalOpen: boolean;
  initialPublication: Publication | null;
  initialMode: "new" | "edit" | "copy";
  sessionKey: number;
  scrollTargetRef?: RefObject<HTMLElement | null>;
  embeddedInModal?: boolean;
  onOpenEditorForm: () => void;
  onCloseEditorForm: () => void;
  onCancelEdit?: () => void;
  onSavingChange?: (saving: boolean) => void;
  onSetAiModalOpen: (open: boolean) => void;
  onSaved: (message: string, tone?: "success" | "error" | "info") => void;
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
  return clean
    .split(" ")
    .filter((w) => w.length > 2 && !/^(?:de|del|la|las|los|el|y|e|en|al|provincia|departamento|ciudad|argentina|chile)$/i.test(w))
    .sort()
    .join(" ");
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

export default function PublicationEditor({
  isNewPublicationPage,
  showEditorForm,
  aiModalOpen,
  initialPublication,
  initialMode,
  sessionKey,
  scrollTargetRef,
  embeddedInModal = false,
  onOpenEditorForm,
  onCloseEditorForm,
  onCancelEdit,
  onSavingChange,
  onSetAiModalOpen,
  onSaved,
}: PublicationEditorProps) {
  const router = useRouter();
  const {
    basePath,
    categories,
    filterGroups,
    publications,
    travelServices,
    refreshResources,
  } = useAdminData();

  useRequireAdminResources(["categories", "filters", "publications", "travelServices"]);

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
  const [pExtraDescriptions, setPExtraDescriptions] = useState<ExtraDescription[]>([]);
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
  const [approvedProviderPickerOpen, setApprovedProviderPickerOpen] = useState(false);
  const [approvedProviderExpandedEmail, setApprovedProviderExpandedEmail] = useState<string | null>(null);
  const [pPrestacionResources, setPPrestacionResources] = useState<PrestacionResource[]>([createEmptyPrestacionResource()]);
  const [pPrestacionSteps, setPPrestacionSteps] = useState<PrestacionStep[]>([createEmptyPrestacionStep()]);
  const [pPrestacionFaqs, setPPrestacionFaqs] = useState<PrestacionFaq[]>([createEmptyPrestacionFaq()]);
  const [pPrestacionColorBlocks, setPPrestacionColorBlocks] = useState<PrestacionColorBlock[]>([createEmptyPrestacionColorBlock()]);
  const [resourceItemDrafts, setResourceItemDrafts] = useState<Record<number, string>>({});
  const [resourceButtonDrafts, setResourceButtonDrafts] = useState<
    Record<number, { label: string; labelI18n: I18nRecord; url: string; style: "primary" | "secondary"; bgColor: string; textColor: string }>
  >({});

  const [pFilterOptionIds, setPFilterOptionIds] = useState<string[]>([]);
  const [savingPublication, setSavingPublication] = useState(false);
  const [closingAfterSave, setClosingAfterSave] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [draggedImageIdx, setDraggedImageIdx] = useState<number | null>(null);

  useEffect(() => {
    onSavingChange?.(savingPublication);
  }, [savingPublication, onSavingChange]);

  const editTextSnapshotRef = useRef<{
    titleEs: string;
    descriptionEs: string;
    providerInfoEs: string;
    extraBlocks: Array<{ titleEs: string; bodyEs: string }>;
    socialLabels: string[];
  } | null>(null);
  const publicationLockRef = useRef(false);
  const editingVersionRef = useRef<string | null>(null);
  const lastHydratedSessionRef = useRef<number>(-1);

  // --- Taxonomy & Category lookups ---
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
    for (const [, arr] of m) arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.description || "").localeCompare(b.description || ""));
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

  const isCategoryRenderable = (category: Category): boolean => {
    if (category.parentId && !categoryById.has(category.parentId)) return false;
    return Boolean(resolveCategoryTaxonomyType(category));
  };

  const validRoots = useMemo(
    () => roots.filter((root) => isCategoryRenderable(root)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roots, categories, filterGroups],
  );
  const modalidadRoots = useMemo(
    () => validRoots.filter((root) => resolveCategoryTaxonomyType(root) === "modalidad"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const idiomaRoots = useMemo(
    () => validRoots.filter((root) => resolveCategoryTaxonomyType(root) === "idiomas"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const actividadRoots = useMemo(
    () => validRoots.filter((root) => resolveCategoryTaxonomyType(root) === "actividad"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const tipoRoots = useMemo(
    () => validRoots.filter((root) => ["tipo", "tipos"].includes(resolveCategoryTaxonomyType(root) || "")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );
  const prestacionRoots = useMemo(
    () => validRoots.filter((root) => ["prestacion", "prestaciones"].includes(resolveCategoryTaxonomyType(root) || "")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );

  const primaryCategoryRoots = useMemo(
    () =>
      publicationCategoryRoots.filter((root) => {
        const group = filterGroupById.get(resolveCategoryBlockId(root) || "");
        return [group?.key, group?.label].some((value) => /^(category|categories|categorias?)$/.test(normalizeComparable(value || "")));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [publicationCategoryRoots, filterGroupById],
  );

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
            "es",
          ),
        ),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "es"));
  };

  const publicationCategoryGroups = useMemo(
    () => groupCategoriesForPublicationPicker(publicationCategoryRoots),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [publicationCategoryRoots, filterGroupById, pLang, categories, filterGroups],
  );

  const linkedPublicationCategoryRoots = useMemo(
    () =>
      validRoots.filter((root) => {
        const resolvedTaxonomyType = resolveCategoryTaxonomyType(root);
        return !["prestacion", "prestaciones"].includes(resolvedTaxonomyType || "");
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validRoots, categories, filterGroups],
  );

  const linkedPublicationCategoryGroups = useMemo(
    () => groupCategoriesForPublicationPicker(linkedPublicationCategoryRoots),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linkedPublicationCategoryRoots, filterGroupById, pLang, categories, filterGroups],
  );

  const publicationSelectedRoots = useMemo(
    () => publicationCategoryRoots.filter((root) => pCategorySelections.includes(root.description)),
    [publicationCategoryRoots, pCategorySelections],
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicationSelectedRoots, childrenBy, categories, filterGroups]);

  const publicationSubcategoryPanelMeta = useMemo(() => {
    if (!publicationSelectedRoots.length) return null;
    return {
      selectedCount: publicationSelectedRoots.length,
      categoryLabels: publicationSelectedRoots.map((root) =>
        pickI18nText(root.descriptionI18n ?? null, pLang, root.description),
      ),
    };
  }, [publicationSelectedRoots, pLang]);

  // --- Approved providers picker ---
  const userOferentes = useMemo(
    () => travelServices.filter((item) => String(item.taxonomyType ?? "").toLowerCase() === "oferente"),
    [travelServices],
  );
  const approvedOferentes = useMemo(
    () => userOferentes.filter((item) => serviceEffectiveStatus(item) === "aprobado"),
    [userOferentes],
  );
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

  // --- Effects ---
  useEffect(() => {
    if (!pCountry.trim()) return;
    if (pHeadquarterCountry.trim()) return;
    setPHeadquarterCountry(pCountry);
  }, [pCountry, pHeadquarterCountry]);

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

    const categoriesChanged =
      mappedCategories.length !== pCategorySelections.length || mappedCategories.some((v, i) => v !== pCategorySelections[i]);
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

    const subcategoriesChanged =
      mappedSubcategories.length !== pSubcategorySelections.length || mappedSubcategories.some((v, i) => v !== pSubcategorySelections[i]);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  ]);

  // Hydrate form when parent initiates edit/copy/new session
  useEffect(() => {
    if (lastHydratedSessionRef.current === sessionKey) return;
    lastHydratedSessionRef.current = sessionKey;
    setClosingAfterSave(false);
    if ((initialMode === "edit" || initialMode === "copy") && initialPublication) {
      applyPublicationToEditor(initialPublication);
      if (initialMode === "copy") {
        setEditingId(null);
        setPStatus("draft");
        setPFeatured(false);
        setPPartner(false);
        setPIsPaid(false);
        setPTitleI18n((prev) => ({ ...prev, es: `${String(prev.es ?? initialPublication.title ?? "").trim()} (copia)` }));
        setPTitle((prev) => `${String(prev || initialPublication.title || "").trim()} (copia)`);
        setSaveMessage("Copia cargada. Editá los campos necesarios y guardá como nueva publicación.");
        window.setTimeout(() => setSaveMessage(""), 4500);
      }
    } else if (initialMode === "new" && showEditorForm) {
      resetEditorFields();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey, initialMode, initialPublication, showEditorForm]);

  const scrollToTop = () => {
    if (embeddedInModal) return;
    window.setTimeout(() => scrollTargetRef?.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const setEditingLang = (lang: Lang) => {
    setPLang(lang);
    if (embeddedInModal) return;
    window.setTimeout(() => {
      scrollTargetRef?.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  };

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

  // --- Images ---
  const imageList = useMemo(() => {
    const urls = splitLines(pImageUrls).map((raw) => {
      const trimmed = raw.trim();
      if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
      return trimmed;
    });
    const uploads = pImageUploads.map((item) => String(item).trim()).filter(Boolean);
    const all = [...urls, ...uploads].filter(isUsableImageUrl);
    return Array.from(new Set(all));
  }, [pImageUrls, pImageUploads]);

  const removeImage = (img: string) => {
    setPImageUploads((prev) => prev.filter((item) => item !== img));
    setPImageUrls((prev) => splitLines(prev).filter((item) => item !== img).join("\n"));
    setPImageUploadAssets((prev) => prev.filter((asset) => imageAssetToUrl(asset) !== img));
  };

  const reorderImages = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const currentList = [...imageList];
    if (fromIdx >= currentList.length || toIdx >= currentList.length) return;
    const [moved] = currentList.splice(fromIdx, 1);
    currentList.splice(toIdx, 0, moved);
    setPImageUrls(currentList.join("\n"));
    setPImageUploads((prev) => [...prev].sort((a, b) => currentList.indexOf(a) - currentList.indexOf(b)));
    setPImageUploadAssets((prev) =>
      [...prev].sort((a, b) => currentList.indexOf(imageAssetToUrl(a)) - currentList.indexOf(imageAssetToUrl(b))),
    );
  };

  const makeCoverImage = (img: string) => {
    const fromIdx = imageList.indexOf(img);
    if (fromIdx > 0) reorderImages(fromIdx, 0);
  };

  async function uploadPublicationImage(file: File) {
    try {
      const uploaded = await uploadImageAsset(file, { folder: "admin/publications", maxSizeMB: 0.65, maxWidthOrHeight: 1600 });
      setSaveMessage("");
      return uploaded;
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "No se pudo subir la imagen.");
      throw error;
    }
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

  function resetEditorFields() {
    editTextSnapshotRef.current = null;
    editingVersionRef.current = null;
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
    setPExtraPrices([]);
    setPLanguages("");
    setPImageUrls("");
    setPImageUploads([]);
    setPImageUploadAssets([]);
    setPWebsite("");
    setPLocationAddress("");
    setPReceivingCountries([]);
    setPReceivingCountriesMode("all");
    setPTourismType("receptivo");
    setPExtraDescriptions([]);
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
    setPPrestacionHeroImage("");
    setPPrestacionHeroImageI18n({ es: "" });
    setPPrestacionHeroInfoBlocks([createEmptyPrestacionHeroInfoBlock()]);
    setPPrestacionRelatedIds([]);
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
  }

  function applyPublicationToEditor(pub: Publication) {
    scrollToTop();
    setPTourismType("receptivo");
    setEditingId(pub.id);
    editingVersionRef.current = pub.updatedAt || null;
    const cleanInitialTitle =
      pub.title && !/^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(pub.title).trim())
        ? pub.title
        : pub.publisherName
          ? `Publicación de ${pub.publisherName}`
          : "";
    setPTitle(cleanInitialTitle);
    setPTitleI18n(
      pub.titleI18n?.es && !/^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(pub.titleI18n.es).trim())
        ? pub.titleI18n
        : { es: cleanInitialTitle },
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
    setPCategorySelections(fieldCategorySelections.length ? fieldCategorySelections : pub.category ? [pub.category] : []);
    setPSubcategorySelections(fieldSubcategorySelections.length ? fieldSubcategorySelections : pub.subcategory ? [pub.subcategory] : []);
    setPPrimaryGroupKey(pub.primaryGroupKey || "category");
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
          .filter(
            (entry: ExtraPrice, index: number, self: ExtraPrice[]) =>
              entry.currency && entry.amount && self.findIndex((item) => item.currency === entry.currency) === index,
          )
      : [];
    setPExtraPrices(normalizedPriceByCurrency.filter((entry: ExtraPrice) => entry.currency !== String(pub.currency ?? "").trim()));
    setPLanguages(Array.isArray(pub.languages) ? pub.languages.join(", ") : pub.languages ?? "");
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
        ].filter((url) => Boolean(url) && isUsableImageUrl(String(url))),
      ),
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
    const rawReceivingMode = String((pub.fields as any)?.receivingCountriesMode ?? "").toLowerCase();
    const resolvedReceivingMode =
      rawReceivingMode === "all" || rawReceivingMode === "only" || rawReceivingMode === "except"
        ? rawReceivingMode
        : (pub.fields as any)?.receivingCountriesAll === false
          ? "only"
          : "all";
    setPReceivingCountries(Array.isArray((pub.fields as any)?.receivingCountries) ? (pub.fields as any).receivingCountries : []);
    setPReceivingCountriesMode(resolvedReceivingMode as "all" | "only" | "except");
    setPProviderInfoI18n((pub.fields as any)?.providerInfoI18n ?? { es: "" });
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
    setPProviderActivities(providerActivities.length ? providerActivities : legacyProviderActivity ? [legacyProviderActivity] : []);
    setPProviderTypes(providerTypes.length ? providerTypes : legacyProviderType ? [legacyProviderType] : []);
    setPProviderModalities(
      Array.isArray((pub.fields as any)?.providerModalities)
        ? (pub.fields as any).providerModalities.map((entry: any) => String(entry))
        : [],
    );
    setPProviderOrigin((pub.fields as any)?.providerOrigin ?? "");
    setPProviderLogo((pub.fields as any)?.providerLogo ?? "");
    setPPrestaciones(
      Array.isArray((pub.fields as any)?.prestaciones)
        ? (pub.fields as any).prestaciones.map((entry: any) => String(entry))
        : [],
    );
    const linkedPrestacionCategory =
      String((pub.fields as any)?.prestationResources?.[0]?.prestationRef ?? "").trim() ||
      String((pub.fields as any)?.prestationSteps?.[0]?.prestationRef ?? "").trim() ||
      String((pub.fields as any)?.prestationFaqs?.[0]?.prestationRef ?? "").trim() ||
      String((pub.fields as any)?.prestationColorBlocks?.[0]?.prestationRef ?? "").trim();
    const resolvedPrestacionCategory =
      linkedPrestacionCategory ||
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
            : [],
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
        : [createEmptyPrestacionHeroInfoBlock()],
    );
    setPPrestacionRelatedIds(
      Array.isArray((pub.fields as any)?.prestationRelatedPublicationIds)
        ? (pub.fields as any).prestationRelatedPublicationIds.map((entry: any) => String(entry)).filter(Boolean)
        : [],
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
            checkItems: Array.isArray(entry?.checkItems) ? entry.checkItems.map((item: any) => String(item)).filter(Boolean) : [],
            checkItemsI18n: Array.isArray(entry?.checkItemsI18n)
              ? entry.checkItemsI18n.map((item: any, idx: number) => (item ?? { es: String(entry?.checkItems?.[idx] ?? "") }) as I18nRecord)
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
        : [createEmptyPrestacionResource()],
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
        : [createEmptyPrestacionStep()],
    );
    setPPrestacionFaqs(
      Array.isArray((pub.fields as any)?.prestationFaqs)
        ? (pub.fields as any).prestationFaqs.map((entry: any) => ({
            question: String(entry?.question ?? ""),
            questionI18n: (entry?.questionI18n ?? { es: String(entry?.question ?? "") }) as I18nRecord,
            answer: String(entry?.answer ?? ""),
            answerI18n: (entry?.answerI18n ?? { es: String(entry?.answer ?? "") }) as I18nRecord,
            prestationRef: String(entry?.prestationRef ?? ""),
          }))
        : [createEmptyPrestacionFaq()],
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
        : [createEmptyPrestacionColorBlock()],
    );
    const parsedExtraDescriptions = Array.isArray((pub.fields as any)?.extraDescriptions)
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
      : [];
    setPExtraDescriptions(parsedExtraDescriptions);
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
    const resolvedSocialLinks = detailedLinks.length
      ? detailedLinks
      : Object.entries(pub.socialLinks ?? {})
          .map(([kind, url]) => ({
            kind,
            label: "",
            url: String(url ?? ""),
          }))
          .filter((entry) => entry.url);
    setPSocialLinksDetailed(resolvedSocialLinks);

    const normSnap = (val: unknown) => String(val ?? "").replace(/\s+/g, " ").trim();
    const initialTitleForSnap =
      pub.primaryGroupKey === "prestacion"
        ? normSnap((pub.fields as any)?.prestationHeroTitleI18n?.es || (pub.fields as any)?.prestationHeroTitle || cleanInitialTitle)
        : normSnap(
            pub.titleI18n?.es && !/^(?:sin[-_\s]*datos|sin[-_\s]*t[ií]tulo)$/i.test(String(pub.titleI18n.es).trim())
              ? pub.titleI18n.es
              : cleanInitialTitle,
          );
    const initialDescForSnap =
      pub.primaryGroupKey === "prestacion"
        ? normSnap((pub.fields as any)?.prestationHeroSubtitleI18n?.es || (pub.fields as any)?.prestationHeroSubtitle || pub.descriptionI18n?.es || pub.description)
        : normSnap(pub.descriptionI18n?.es || pub.description);
    editTextSnapshotRef.current = {
      titleEs: initialTitleForSnap,
      descriptionEs: initialDescForSnap,
      providerInfoEs: normSnap((pub.fields as any)?.providerInfoI18n?.es),
      extraBlocks: parsedExtraDescriptions.map((b: any) => ({
        titleEs: normSnap(b.titleI18n?.es || b.title),
        bodyEs: normSnap(b.bodyI18n?.es || b.body),
      })),
      socialLabels: resolvedSocialLinks.map((l: any) => normSnap(l.labelI18n?.es || l.label)),
    };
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

  function cancelEdit() {
    if (onCancelEdit) {
      onCancelEdit();
      return;
    }
    resetEditorFields();
    if (!isNewPublicationPage) {
      onCloseEditorForm();
      scrollToTop();
    }
  }

  // --- Save Publication ---
  async function createPublication() {
    if (savingPublication || publicationLockRef.current) return;
    if (editingId && !editingVersionRef.current) {
      toast.error("Abre de nuevo la publicación para cargar su versión actual. Tu borrador no se ha guardado.");
      return;
    }
    const expectedUpdatedAt = editingVersionRef.current;
    publicationLockRef.current = true;
    const prestacionHeroTitle = firstNonEmptyI18n(pPrestacionHeroTitleI18n);
    const isPrestacion = Boolean(pPrestacionCategory.trim() || prestacionHeroTitle || (editingId && pPrimaryGroupKey === "prestacion"));
    const fallbackPrestacionTitle = firstNonEmpty(
      pPrestacionResources[0]?.title,
      pPrestacionSteps[0]?.title,
      pPrestacionFaqs[0]?.question,
      "Prestación",
    );
    const fallbackPrestacionDescription = firstNonEmpty(
      pPrestacionResources[0]?.subtitle,
      pPrestacionColorBlocks[0]?.text,
      pPrestacionSteps[0]?.subtitle,
      "Contenido de prestación",
    );
    const title = isPrestacion
      ? firstNonEmpty(pPrestacionHeroTitleI18n.es, prestacionHeroTitle, fallbackPrestacionTitle, pTitleI18n.es, pTitle)
      : firstNonEmpty(pTitleI18n.es, pTitle);
    const titleI18n = isPrestacion ? { ...pTitleI18n, ...pPrestacionHeroTitleI18n, es: title } : { ...pTitleI18n, es: title };
    const description = isPrestacion
      ? firstNonEmpty(pPrestacionHeroSubtitleI18n.es, pDescriptionI18n.es, pDescription, fallbackPrestacionDescription)
      : firstNonEmpty(pDescriptionI18n.es, pDescription);
    if (!title || !description) {
      const errMsg =
        pEditorMode === "prestacion"
          ? "Completá el título del hero o seleccioná la prestación vinculada."
          : "Título y descripción en Español son obligatorios.";
      setSaveMessage(errMsg);
      toast.error(errMsg);
      publicationLockRef.current = false;
      return;
    }
    try {
      if (isPrestacion) {
        const localizedImages = [pPrestacionHeroImageI18n, ...pPrestacionResources.map((card) => card.imageI18n), ...pPrestacionSteps.map((step) => step.imageI18n)];
        await validatePublicationImages([
          ...localizedImages.flatMap((images) => Object.values(images || {})),
          pPrestacionHeroImage,
          ...pPrestacionResources.map((card) => card.image),
          ...pPrestacionSteps.map((step) => step.image),
        ]);
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Revisá la imagen de la prestación.";
      setSaveMessage(errMsg);
      toast.error(errMsg);
      publicationLockRef.current = false;
      return;
    }
    setSaveMessage("");
    setSavingPublication(true);

    let effectiveTitleI18n = titleI18n;
    let effectiveDescI18n = {
      ...pDescriptionI18n,
      ...(isPrestacion ? pPrestacionHeroSubtitleI18n : {}),
      es: description,
    };
    let effectiveProviderInfoI18n = pProviderInfoI18n;
    let effectiveExtraDescriptions = pExtraDescriptions;
    let effectiveSocialLinksDetailed = pSocialLinksDetailed;

    const effectiveCategorySelections = pCategorySelections.filter(Boolean);
    const effectiveSubcategorySelections = pSubcategorySelections.filter(Boolean);
    const normalizedPrestacionCategory = isPrestacion ? firstNonEmpty(pPrestacionCategory) : "";
    const selectedPrestacionRoot = isPrestacion
      ? prestacionRoots.find((option) => normalizeComparable(option.description) === normalizeComparable(normalizedPrestacionCategory))
      : null;
    const selectedPrestacionCategoryI18n = normalizedPrestacionCategory
      ? selectedPrestacionRoot?.descriptionI18n ?? { es: normalizedPrestacionCategory }
      : null;
    const primaryRoot = effectiveCategorySelections
      .map((name) => primaryCategoryRoots.find((root) => root.description === name))
      .find(Boolean);
    const primaryChild = effectiveSubcategorySelections.find(
      (name) => primaryRoot && categories.some((child) => child.description === name && child.parentId === primaryRoot.id),
    );
    const resolvedCategoryName = isPrestacion
      ? normalizedPrestacionCategory || null
      : primaryRoot?.description || (primaryCategoryRoots.length ? null : pCategory || null);
    const resolvedSubcategoryName = isPrestacion
      ? normalizedPrestacionCategory || null
      : primaryChild || (primaryCategoryRoots.length ? null : pSubcategory || null);
    let effectiveCategoryI18n: I18nRecord | null = isPrestacion
      ? (selectedPrestacionCategoryI18n as I18nRecord | null)
      : ((primaryRoot?.descriptionI18n as I18nRecord | null) || (primaryRoot ? { es: primaryRoot.description } : pCategoryI18n));
    let effectiveSubcategoryI18n: I18nRecord | null = isPrestacion
      ? (selectedPrestacionCategoryI18n as I18nRecord | null)
      : primaryChild
        ? ((categories.find((child) => child.parentId === primaryRoot?.id && child.description === primaryChild)?.descriptionI18n as I18nRecord | null) || { es: primaryChild })
        : pSubcategoryI18n;

    // Preserve existing translations and only fill missing languages.
    let shouldAutoTranslate = false;

    // Siempre verificamos también si falta alguna traducción (EN, PT, IT) al guardar — tanto en nueva como en edición
    if (
      !shouldAutoTranslate &&
      isPublicationMissingTranslations({
        title,
        titleI18n: effectiveTitleI18n,
        description,
        descriptionI18n: effectiveDescI18n,
        category: resolvedCategoryName,
        categoryI18n: effectiveCategoryI18n,
        subcategory: resolvedSubcategoryName,
        subcategoryI18n: effectiveSubcategoryI18n,
        providerInfoI18n: effectiveProviderInfoI18n,
        extraDescriptions: effectiveExtraDescriptions,
        socialLinksDetailed: effectiveSocialLinksDetailed,
      })
    ) {
      shouldAutoTranslate = true;
    }

    let didAutoTranslate = false;
    if (shouldAutoTranslate) {
      setTranslatingAll(true);
      setSaveMessage("🌐 Traduciendo automáticamente a EN, PT, IT con IA...");
      toast.loading("Traduciendo automáticamente a EN, PT, IT con IA...", { id: "tgn-pub-auto-translate" });
      try {
        const customKey = readValidStoredAiApiKey();
        const translated = await ensurePublicationTranslations(
          {
            title,
            titleI18n: effectiveTitleI18n,
            description,
            descriptionI18n: effectiveDescI18n,
            category: resolvedCategoryName,
            categoryI18n: effectiveCategoryI18n,
            subcategory: resolvedSubcategoryName,
            subcategoryI18n: effectiveSubcategoryI18n,
            providerInfoI18n: effectiveProviderInfoI18n,
            extraDescriptions: effectiveExtraDescriptions,
            socialLinksDetailed: effectiveSocialLinksDetailed,
          },
          { apiKey: customKey },
        );

        if (translated.titleI18n) {
          effectiveTitleI18n = translated.titleI18n;
          setPTitleI18n(translated.titleI18n);
        }
        if (translated.descriptionI18n) {
          effectiveDescI18n = translated.descriptionI18n;
          setPDescriptionI18n(translated.descriptionI18n);
        }
        if (translated.categoryI18n) {
          effectiveCategoryI18n = translated.categoryI18n;
          setPCategoryI18n(translated.categoryI18n);
        }
        if (translated.subcategoryI18n) {
          effectiveSubcategoryI18n = translated.subcategoryI18n;
          setPSubcategoryI18n(translated.subcategoryI18n);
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
        didAutoTranslate = true;
      } catch (transErr) {
        console.warn("Auto-translation warning during save:", transErr);
      } finally {
        toast.dismiss("tgn-pub-auto-translate");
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
      ? pPrestacionCategory
        ? [pPrestacionCategory]
        : []
      : pPrestaciones.filter(Boolean);
    if (prestacionGroup?.options?.length) {
      const prestacionOptionIds = new Set(prestacionGroup.options.map((option) => option.id));
      Array.from(selectedGroupOptionIds).forEach((optionId) => {
        if (prestacionOptionIds.has(optionId)) {
          selectedGroupOptionIds.delete(optionId);
        }
      });
      selectedPrestacionesValues.forEach((prestacionValue) => {
        const matchedOption = prestacionGroup.options.find(
          (option) => normalizeComparable(option.value) === normalizeComparable(prestacionValue),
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
      }),
    );
    const headquarterLocations = uniqueLocations([primaryHeadquarter, ...extraHeadquarters]);
    const baseDestinationCountries = travelDestinations.map((dest) => dest.country).filter(Boolean);
    const destinationCountries = isPrestacion
      ? Array.from(new Set(pPrestacionDestinationCountries.map((country) => String(country ?? "").trim()).filter(Boolean)))
      : baseDestinationCountries;

    const existingImageAssets = Array.isArray((pFieldsBase as any).imageAssets) ? ((pFieldsBase as any).imageAssets as ImageAsset[]) : [];
    const uploadedAssetsByUrl = new Map<string, ImageAsset>(pImageUploadAssets.map((asset) => [asset.url, asset] as const));
    const existingAssetsByUrl = new Map<string, ImageAsset>(
      existingImageAssets
        .map((asset) => [imageAssetToUrl(asset), asset] as const)
        .filter((entry): entry is readonly [string, ImageAsset] => Boolean(entry[0])),
    );
    const optimizedImageAssets: ImageAsset[] = imageList.length
      ? await Promise.all(
          imageList.map(async (url) => {
            const existingUpload = uploadedAssetsByUrl.get(url) || existingAssetsByUrl.get(url);
            return existingUpload || uploadRemoteImageAssetToCloudinary(url, { folder: "admin/publications" });
          }),
        )
      : [];
    const optimizedImageList = optimizedImageAssets.map((asset) => asset.url).filter(Boolean);
    const existingProviderLogoAsset = (pFieldsBase as any).providerLogoAsset as ImageAsset | undefined;
    const optimizedProviderLogoAsset = pProviderLogo
      ? existingProviderLogoAsset && imageAssetToUrl(existingProviderLogoAsset) === pProviderLogo
        ? existingProviderLogoAsset
        : await uploadRemoteImageAssetToCloudinary(pProviderLogo, { folder: "admin/providers" })
      : null;
    const optimizedProviderLogo = optimizedProviderLogoAsset?.url || pProviderLogo;

    const payload = {
      title,
      titleI18n: effectiveTitleI18n,
      description,
      descriptionI18n: effectiveDescI18n,
      publisherName: pPublisherName || null,
      status: pStatus,
      featured: pFeatured,

      category: resolvedCategoryName,
      categoryI18n: effectiveCategoryI18n,
      subcategory: resolvedSubcategoryName,
      subcategoryI18n: effectiveSubcategoryI18n,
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
        prestationHeroTitle: firstNonEmptyI18n(isPrestacion ? effectiveTitleI18n : pPrestacionHeroTitleI18n),
        prestationHeroTitleI18n: isPrestacion ? { ...pPrestacionHeroTitleI18n, ...effectiveTitleI18n } : pPrestacionHeroTitleI18n,
        prestationHeroSubtitle: firstNonEmptyI18n(isPrestacion ? effectiveDescI18n : pPrestacionHeroSubtitleI18n),
        prestationHeroSubtitleI18n: isPrestacion ? { ...pPrestacionHeroSubtitleI18n, ...effectiveDescI18n } : pPrestacionHeroSubtitleI18n,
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
          checkItems: (entry.checkItemsI18n ?? []).map((it, idx) => firstNonEmptyI18n(it, entry.checkItems[idx])).filter(Boolean),
          buttons: (entry.buttons ?? []).map((btn) => ({ ...btn, label: firstNonEmptyI18n(btn.labelI18n, btn.label) })),
          colorNoteTitle: firstNonEmptyI18n(entry.colorNoteTitleI18n, entry.colorNoteTitle),
          colorNoteText: firstNonEmptyI18n(entry.colorNoteTextI18n, entry.colorNoteText),
          prestationRef: normalizedPrestacionCategory || "",
        })),
        prestationSteps: pPrestacionSteps.map((entry) => ({
          ...entry,
          title: firstNonEmptyI18n(entry.titleI18n, entry.title),
          subtitle: firstNonEmptyI18n(entry.subtitleI18n, entry.subtitle),
          image: firstNonEmptyI18n(entry.imageI18n, entry.image),
          imageI18n: entry.imageI18n,
          prestationRef: normalizedPrestacionCategory || "",
        })),
        prestationFaqs: pPrestacionFaqs.map((entry) => ({
          ...entry,
          question: firstNonEmptyI18n(entry.questionI18n, entry.question),
          answer: firstNonEmptyI18n(entry.answerI18n, entry.answer),
          prestationRef: normalizedPrestacionCategory || "",
        })),
        prestationColorBlocks: pPrestacionColorBlocks.map((entry) => ({ ...entry, prestationRef: normalizedPrestacionCategory || "" })),
        prestationRelatedPublicationIds: pPrestacionRelatedIds,
        providerOrigin: pProviderOrigin || null,
        providerLogo: optimizedProviderLogo || null,
        providerLogoAsset: optimizedProviderLogoAsset || null,
        imageAssets: optimizedImageAssets,
        pricePeriod: pPricePeriod || null,
        priceNegotiable: /^(precio a convenir|a convenir|negociable|negotiable)$/i.test(pPrice.trim()),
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
            const extraTitle = firstNonEmpty(d.titleI18n?.es, d.titleI18n?.[pLang], d.title);
            const extraBody = firstNonEmpty(d.bodyI18n?.es, d.bodyI18n?.[pLang], d.body);
            const blockPrompt = typeof (d as any)?.prompt === "string" ? String((d as any).prompt).trim().slice(0, 1500) : "";
            return {
              title: extraTitle,
              body: extraBody,
              titleI18n: { ...d.titleI18n, es: firstNonEmpty(d.titleI18n?.es, extraTitle) },
              bodyI18n: { ...d.bodyI18n, es: firstNonEmpty(d.bodyI18n?.es, extraBody) },
              visibleInCard: booleanLike(d.visibleInCard),
              ...(blockPrompt ? { prompt: blockPrompt } : {}),
            };
          })
          .filter((d) => d.title || d.body),
      },
      socialLinks: Object.keys(socialLinks).length ? socialLinks : null,
      expiration: buildExpirationIso(),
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

    const wasEditing = Boolean(editingId);
    const wasFromScrapingQueue = activeDraftQueueIndex !== null;

    try {
      if (editingId) {
        await api(`/api/admin/publications?id=${encodeURIComponent(editingId)}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...payload, expectedUpdatedAt }),
        });
      } else {
        await api("/api/admin/publications", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      const baseSuccessMsg = wasEditing
        ? "Edición completada con éxito."
        : wasFromScrapingQueue
          ? "Publicación desde scraping completada con éxito."
          : "Publicación creada con éxito.";
      const successMsg = didAutoTranslate
        ? `${baseSuccessMsg.replace(/\.$/, "")} (traducida automáticamente a EN, PT, IT).`
        : baseSuccessMsg;
      toast.success(successMsg);

      if (activeDraftQueueIndex !== null) {
        try {
          if (typeof window !== "undefined") {
            const rawQueue = window.sessionStorage.getItem("tgn_ai_drafts_queue");
            if (rawQueue) {
              const q = JSON.parse(rawQueue);
              if (Array.isArray(q) && activeDraftQueueIndex >= 0 && activeDraftQueueIndex < q.length) {
                q.splice(activeDraftQueueIndex, 1);
                if (q.length > 0) window.sessionStorage.setItem("tgn_ai_drafts_queue", JSON.stringify(q));
                else window.sessionStorage.removeItem("tgn_ai_drafts_queue");
              }
            }
          }
        } catch {}
      }

      if (isNewPublicationPage) {
        setClosingAfterSave(true);
        resetEditorFields();
        onCloseEditorForm();
        onSaved(successMsg, "success");
        try {
          sessionStorage.setItem("publicationSaved", successMsg);
        } catch {}
        const targetUrl = `${basePath}?section=publicaciones`;
        router.replace(targetUrl);
        if (typeof window !== "undefined") {
          window.setTimeout(() => {
            if (window.location.pathname.includes("/publicaciones/nueva")) {
              window.location.assign(targetUrl);
            }
          }, 1500);
        }
      } else {
        await refreshResources(["publications", "dashboardHistory"]).catch(() => {});
        resetEditorFields();
        onSaved(successMsg, "success");
        onCloseEditorForm();
        scrollToTop();
      }
    } catch (error: any) {
      const message = String(error?.message ?? "").trim();
      const errMsg = message ? `Error al guardar: ${message}` : "Error: no se pudo guardar la publicación.";
      setSaveMessage(errMsg);
      toast.error(errMsg);
    } finally {
      setSavingPublication(false);
      publicationLockRef.current = false;
    }
  }

  // --- Apply Approved Provider ---
  const applyOferenteToPublication = async (serviceId: string) => {
    const selected = approvedOferentes.find((item) => item.id === serviceId);
    if (!selected) return;
    setPApprovedProviderSearch("");
    setApprovedProviderPickerOpen(false);
    setApprovedProviderExpandedEmail(null);
    const extra = parseTravelServiceExtra(selected);

    const rawCategories = normalizeStringArray((extra.category as string[] | string | undefined) ?? selected.category);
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
      aliases.forEach((alias) =>
        categoryAliasToMeta.set(normalizeComparable(alias), {
          value: category.description,
          root: root.description,
          taxonomy: resolveCategoryTaxonomyType(category),
          parentId: category.parentId ?? null,
        }),
      );
    });
    const selectedCategoryMetas = rawCategories.map(
      (value) => categoryAliasToMeta.get(normalizeComparable(value)) ?? { value, root: value, taxonomy: "categoria", parentId: null },
    );
    const manualFilterMetas = normalizeStringArray(extra.filterSelections as string[] | string | undefined).map(value=>categoryAliasToMeta.get(normalizeComparable(value))).filter((item):item is NonNullable<typeof item>=>Boolean(item)&&!["actividad","modalidad","idiomas","prestacion","prestaciones","tipo","tipos"].includes(item?.taxonomy||""));
    const mappedCategories = Array.from(new Set([...selectedCategoryMetas.filter(item=>item.taxonomy==="categoria"),...manualFilterMetas].map(item=>item.root).filter(Boolean)));
    const mappedSubcategories = Array.from(
      new Set([...selectedCategoryMetas.filter(item=>item.taxonomy==="categoria"),...manualFilterMetas].filter(item=>item.parentId).map(item=>item.value).filter(Boolean)),
    );
    const categoryActivities = selectedCategoryMetas.filter((item) => item.taxonomy === "actividad").map((item) => item.root || item.value).filter(Boolean);
    const categoryModalities = selectedCategoryMetas.filter((item) => item.taxonomy === "modalidad").map((item) => item.root || item.value).filter(Boolean);
    const categoryTypes = selectedCategoryMetas.filter((item) => ["tipo", "tipos"].includes(item.taxonomy || "")).map((item) => item.root || item.value).filter(Boolean);
    const categoryPrestaciones = selectedCategoryMetas.filter((item) => ["prestacion", "prestaciones"].includes(item.taxonomy || "")).map((item) => item.root || item.value).filter(Boolean);
    const profileTypes = Array.from(new Set([...normalizeStringArray((extra.typeProfile as string[] | string | undefined) ?? selected.typeProfile), ...categoryTypes]));
    const activities = Array.from(new Set([...normalizeStringArray((extra.activity as string[] | string | undefined) ?? selected.activity), ...categoryActivities]));
    const modalities = Array.from(new Set([...normalizeStringArray((extra.modality as string[] | string | undefined) ?? selected.modality), ...categoryModalities]));
    const languages = normalizeStringArray((extra.languages as string[] | string | undefined) ?? selected.languages);
    const existingPubSummary = extra.sourcePublicationId ? publications.find((p) => p.id === extra.sourcePublicationId) ?? null : null;
    const existingPub = existingPubSummary?.adminListSummary
      ? await fetchFullPublication(existingPubSummary).catch(() => existingPubSummary)
      : existingPubSummary;

    let images = normalizeStringArray(extra.images as string[] | string | undefined);
    let imageAssets = Array.isArray(extra.imageAssets) ? (extra.imageAssets as ImageAsset[]) : [];
    const existingImages = existingPub && Array.isArray(existingPub.images) ? existingPub.images.map(String) : [];
    const imagesAreIdentical = images.length === existingImages.length && images.every((img, idx) => img === existingImages[idx]);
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

    const explicitLinks = [
      { kind: "linkedin", label: "Profesional", url: String(extra.professionalLink ?? "").trim() },
      { kind: "whatsapp", label: "WhatsApp", url: String(extra.whatsappLink ?? "").trim() },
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
    const extraVenues = Array.isArray(extra.venues) ? (extra.venues as Array<Record<string, unknown>>) : [];
    const receivingMode = String(extra.receivingCountriesMode ?? "all").toLowerCase();
    const normalizedReceivingMode = receivingMode === "except" || receivingMode === "only" ? receivingMode : "all";
    const receivingCountries = normalizeStringArray(extra.receivingCountries as string[] | string | undefined);

    setPPublisherName(providerDisplayName(selected));
    setPProviderEmail(selected.email || "");
    const providerLang = (["es","en","pt","it"].includes(String(extra.locale)) ? String(extra.locale) : "es") as Lang;
    setPContentLanguage(providerLang);
    setPLang(providerLang);
    const titleVal = String(extra.publicationTitle ?? "").trim();
    setPTitle(titleVal);
    setPTitleI18n({ [providerLang]: titleVal });
    const planCandidate = String(extra.planType ?? extra.publicationPlan ?? extra.requestedPlan ?? selected.publicationPlan ?? "").trim().toLowerCase();
    const rawDurationDays = Number(
      extra.planDurationDays ?? (extra.promoMeta as any)?.durationDays ?? (selected as any).durationDays ?? (extra.fields as any)?.planDurationDays ?? 0,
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
      ...prev,
      imageAssets,
      providerLogoAsset,
      filterSelections: normalizeStringArray(extra.filterSelections as string[] | string | undefined),
      excludedPrestaciones: normalizeStringArray(extra.excludedPrestaciones as string[] | string | undefined),
      conditionalAnswers: extra.conditionalAnswers && typeof extra.conditionalAnswers==="object" && !Array.isArray(extra.conditionalAnswers) ? extra.conditionalAnswers : {},
      conditionalDetails: Array.isArray(extra.conditionalDetails)?extra.conditionalDetails:[],
      startDate: String(extra.startDate??""),
      keyCountries: normalizeStringArray(extra.keyCountries as string[] | string | undefined),
      travelOrientation: String(extra.travelOrientation??""),
      requirements: String(extra.requirements??""),
      availability: String(extra.availability??""),
      priceNegotiable: extra.priceNegotiable===true,
      isOfrezco: extra.isOfrezco===true,
      isIntermediario: extra.isIntermediario===true,
      providerDescription: String(extra.providerDescription??""),
      destinationMapUrl: String(extra.destinationMapUrl??""),
      sourceServiceId: selected.id,
      requestKind: String(extra.requestKind ?? "").trim() || null,
      previousPlan: String(extra.previousPlan ?? "").trim() || null,
      requestedPlan: String(extra.requestedPlan ?? extra.publicationPlan ?? selected.publicationPlan ?? "").trim() || null,
      planDurationDays: effectiveDays > 0 ? effectiveDays : null,
      publicationPlan: planCandidate.includes("monthly") || planCandidate.includes("mensual") ? "monthly" : isSelectedPaidPlan ? "featured" : "basic_free",
    }));
    const baseDescription = String(selected.contanos || extra.contanos || extra.description || "").trim();
    setPDescription(baseDescription);
    setPDescriptionI18n({ [providerLang]: baseDescription });

    const newExtraDescriptions: ExtraDescription[] = [];
    const includedText = providerExtraNotes(extra.included ?? (selected as any).included ?? (extra as any).fields?.included,
      [...categoryPrestaciones,...normalizeStringArray(extra.prestaciones as string[] | string | undefined)]);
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
    const notIncludedText = providerExtraNotes(extra.notIncluded ?? (selected as any).notIncluded ?? (extra as any).fields?.notIncluded,
      normalizeStringArray(extra.excludedPrestaciones as string[] | string | undefined));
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

    const incomingExtraDescriptions = Array.isArray(extra.extraDescriptions)
      ? extra.extraDescriptions
      : Array.isArray((selected as any).extraDescriptions)
        ? (selected as any).extraDescriptions
        : Array.isArray((extra as any).fields?.extraDescriptions)
          ? (extra as any).fields.extraDescriptions
          : [];

    if (incomingExtraDescriptions.length) {
      incomingExtraDescriptions.forEach((d: any) => {
        const title = String(d?.title ?? "").trim();
        const body = String(d?.body ?? "").trim();
        const titleLower = title.toLowerCase();
        const includedBlock = titleLower === "incluye";
        const excludedBlock = titleLower === "no incluye" || titleLower === "no_incluye";
        if ((includedBlock && includedText) || (excludedBlock && notIncludedText)) return;
        const selectedLabels = includedBlock ? [...categoryPrestaciones,...normalizeStringArray(extra.prestaciones as string[] | string | undefined)]
          : excludedBlock ? normalizeStringArray(extra.excludedPrestaciones as string[] | string | undefined) : [];
        if ((includedBlock || excludedBlock || ["requisitos","disponibilidad y duración"].includes(titleLower)) &&
          !providerExtraNotes(d?.bodyI18n?.es ?? body,selectedLabels)) return;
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
    const blockTitles = [
      {es:"Requisitos",en:"Requirements",pt:"Requisitos",it:"Requisiti"},
      {es:"Disponibilidad y duración",en:"Availability and duration",pt:"Disponibilidade e duração",it:"Disponibilità e durata"},
      {es:"Orientación para el viaje",en:"Travel guidance",pt:"Orientação para a viagem",it:"Orientamento per il viaggio"},
      {es:"Fecha de inicio",en:"Start date",pt:"Data de início",it:"Data di inizio"},
      {es:"Detalles del precio",en:"Price details",pt:"Detalhes do preço",it:"Dettagli del prezzo"},
    ];
    const safePlain = (v:unknown)=>String(v??"").trim().slice(0,500).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    const conditionalDetails = Array.isArray(extra.conditionalDetails) ? extra.conditionalDetails : [];
    const notesFor = (key:string) => conditionalDetails.flatMap((entry:any)=>{
      if (entry?.question !== key || !String(entry.value ?? "").trim()) return [];
      return [[entry.label || entry.category,entry.value].filter(Boolean).join(": ")];
    }).join("\n");
    const additionalBlocks = [
      [extra.requirements, notesFor("field-requirements")],
      [extra.availability, notesFor("field-duration")],
      [extra.travelOrientation],
      [extra.startDate || notesFor("field-start")],
      [notesFor("field-cost")],
    ];
    additionalBlocks.forEach((values,index)=>{
      const body=safePlain([...new Set(values.map(value=>providerExtraNotes(value)).filter(Boolean))].join("\n"));
      const titles=blockTitles[index];
      if(body&&!newExtraDescriptions.some(b=>b.title===titles.es||b.title===titles[providerLang]))newExtraDescriptions.push({title:titles[providerLang],body,titleI18n:titles,bodyI18n:{[providerLang]:body},lang:providerLang,visibleInCard:false});
    });
    setPExtraDescriptions(newExtraDescriptions);
    const providerProfileText = String(extra.providerDescription ?? extra.providerInfo ?? "").trim();
    setPProviderInfoI18n({[providerLang]:safePlain(providerProfileText)});
    setPProviderActivities(activities);
    setPProviderActivity(activities[0]||"");
    setPProviderTypes(profileTypes);
    setPProviderType(profileTypes[0]||"");
    setPProviderModalities(modalities);
    setPPrestaciones(Array.from(new Set([...categoryPrestaciones, ...normalizeStringArray(extra.prestaciones as string[] | string | undefined)])));
    setPLanguages(languages.join(", "));
    setPCategorySelections(mappedCategories);
    setPSubcategorySelections(mappedSubcategories);
    // Resolve generic choices to the original filter group, never to the UI question title.
    const manualValues=normalizeStringArray(extra.filterSelections as string[] | string | undefined);
    const selectedManualIds=new Set<string>();
    for(const value of manualValues){
      const candidates=categories.filter(category=>normalizeComparable(category.description)===normalizeComparable(value));
      if(candidates.length!==1)continue;
      const category=candidates[0];
      const groupId=resolveCategoryBlockId(category);
      const group=filterGroups.find(group=>group.id===groupId);
      for(const option of group?.options??[]){if([option.label,option.value].some(text=>normalizeComparable(String(text??""))===normalizeComparable(value)))selectedManualIds.add(option.id);}
    }
    setPFilterOptionIds([...selectedManualIds]);
    setPReceivingCountriesMode(normalizedReceivingMode as "all" | "except" | "only");
    setPReceivingCountries(normalizedReceivingMode === "all" ? [] : receivingCountries);
    setPCountry(selected.destinationCountry || String(extra.destinationCountry ?? ""));
    setPHeadquarterCountry(selected.headquarterCountry || String(extra.headquarterCountry ?? "") || "");
    setPHeadquarterMapUrl(String(extra.headquarterMapUrl ?? ""));
    setPHeadquarterCity(String(extra.headquarterCity ?? extraVenues[0]?.city ?? ""));
    setPHeadquarterExtras(
      extraVenues.filter((venue,index)=>index!==0 || String(venue.country??"")!==String(extra.headquarterCountry??selected.headquarterCountry??"") || String(venue.city??"")!==String(extra.headquarterCity??"")).map((venue) => ({
        country: String(venue.country ?? ""),
        city: String(venue.city ?? venue.address ?? ""),
        mapUrl: String(venue.mapUrl ?? ""),
      })),
    );
    setPCity(String(extra.destinationCity ?? selected.city ?? extra.city ?? ""));
    setPLocationAddress(String(extra.destinationMapUrl??""));
    setPProviderStartYear(String(extra.providerStartYear??"").replace(/[^0-9]/g,"").slice(0,4));
    setPPricePeriod(["month","week","day","year","once"].includes(String(extra.pricePeriod))?String(extra.pricePeriod):"");
    const { website, socialLinks } = parseProviderLinks(selected.website || String(extra.website ?? ""));
    setPWebsite(website);
    const linkByKey = new Map<string, SocialLinkDetail>();
    [...detailedFormLinks, ...socialLinks, ...explicitLinks].forEach((entry) => {
      const key = `${entry.kind}:${entry.url}`;
      if (!linkByKey.has(key)) linkByKey.set(key, entry);
    });
    setPSocialLinksDetailed(Array.from(linkByKey.values()));
    const primaryPrice = extra.priceNegotiable===true ? "Precio a convenir" : selected.price || String(extra.price ?? "") || String(priceByCurrency[0]?.amount ?? "");
    const primaryCurrency = String(selected.currency || extra.currency || priceByCurrency[0]?.currency || "").trim();
    setPPrice(primaryPrice);
    setPCurrency(extra.priceNegotiable===true?"":primaryCurrency);
    setPExtraPrices(extra.priceNegotiable===true?[]:priceByCurrency.filter(entry=>entry.currency!==primaryCurrency));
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
        `${resolvedExpirationDate.getFullYear()}-${String(resolvedExpirationDate.getMonth() + 1).padStart(2, "0")}-${String(resolvedExpirationDate.getDate()).padStart(2, "0")}`,
      );
      setPExpirationTime(`${String(resolvedExpirationDate.getHours()).padStart(2, "0")}:${String(resolvedExpirationDate.getMinutes()).padStart(2, "0")}`);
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

  // --- AI Scraper & Refine Handlers ---
  const applyAiDraftToForm = (draft: ScrapedPublicationDraft, index?: number) => {
    if (typeof index === "number") setActiveDraftQueueIndex(index);
    activeScrapedFactsRef.current = {
      scrapedHeadings: (draft as any).scrapedHeadings,
      scrapedParagraphs: (draft as any).scrapedParagraphs,
      scrapedTextContent: (draft as any).scrapedTextContent,
      rawPageTitle: (draft as any).rawPageTitle,
      customTitlePrompt:
        (draft as any).customTitlePrompt || (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_title_prompt") : null) || "",
      customDescPrompt:
        (draft as any).customDescriptionPrompt ||
        (draft as any).customDescPrompt ||
        (typeof window !== "undefined" ? window.localStorage.getItem("tgn_custom_desc_prompt") : null) ||
        "",
    };
    const cleanTitleStr = (s: string) => {
      if (!s) return "";
      const res = s
        .replace(/\s*[-–—|]\s*(?:Home|Inicio|Portada|Bienvenidos?|Sitio Oficial|Página Oficial|Web Oficial|Portal Oficial|Principal|Oficial)\s*$/i, "")
        .replace(/^(?:Home|Inicio|Portada|Bienvenidos?|Sitio Oficial|Página Oficial|Web Oficial|Portal Oficial|Principal|Oficial)\s*[-–—|]\s*/i, "")
        .trim();
      const parts = res.split(/\s*[-–—|]\s*/);
      if (parts.length >= 2 && parts[0].trim().toLowerCase() === parts[1].trim().toLowerCase()) return parts[0].trim();
      return res;
    };
    let titleEs = cleanTitleStr(draft.title || "");
    if (!titleEs || /^(?:sin[-_\s]*datos|no[-_\s]*disponible|n\/?a|untitled|sin[-_\s]*t[ií]tulo|title|titulo)$/i.test(titleEs)) titleEs = "";

    let pubName = cleanTitleStr(draft.publisherName || draft.title || "");
    const GENERIC_PUB_REGEX =
      /^(?:home(?:\s*page)?|homepage|inicio|portada|bienvenidos?|principal|sitio\s*oficial|p[aá]gina\s*(?:principal|oficial|de\s*inicio)?|web\s*oficial|portal(?:\s*oficial)?|login|acceso|contacto|novedades|art[ií]culo|untitled|sin\s*datos|no\s*disponible|n\/?a|oferente|establecimiento|empresa|instituci[oó]n)$/i;
    if (GENERIC_PUB_REGEX.test(pubName.trim())) {
      if (draft.url) {
        try {
          const hostParts = new URL(draft.url)
            .hostname.replace(/^www\./, "")
            .split(".")
            .filter((p) => !/^(?:com|org|net|edu|gob|gov|ar|cl|uy|br|io|co|es|mx|lat|app|dev)$/i.test(p));
          pubName = hostParts.length > 0
            ? hostParts
                .map((part) => (part.length <= 4 && /^[a-z]+$/i.test(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()))
                .join(" ")
            : "";
        } catch {
          pubName = "";
        }
      } else {
        pubName = "";
      }
    }
    setPPublisherName(pubName);

    if (!titleEs) {
      if (pubName) titleEs = `Propuestas y servicios de ${pubName}`;
      else if (draft.url) {
        try {
          titleEs = `Publicación de ${new URL(draft.url).hostname.replace(/^www\./, "")}`;
        } catch {
          titleEs = "Propuestas y servicios";
        }
      } else {
        titleEs = "Propuestas y servicios";
      }
    }
    setPTitle(titleEs);
    setPTitleI18n({ es: titleEs, en: draft.titleI18n?.en || "", pt: draft.titleI18n?.pt || "", it: draft.titleI18n?.it || "" });

    const descEs = draft.descriptionI18n?.es || draft.description || "";
    setPDescription(descEs);
    setPDescriptionI18n({ es: descEs, en: draft.descriptionI18n?.en || "", pt: draft.descriptionI18n?.pt || "", it: draft.descriptionI18n?.it || "" });

    const extraDescInit: ExtraDescription[] = (draft.extraDescriptions || []).map((d: any) => {
      const bTitleEs = d.titleI18n?.es || d.title || "";
      let bBodyEs = String(d.bodyI18n?.es || d.body || "").trim();
      if (!bBodyEs || /^(?:<p>)?\s*sin[-_\s]*datos\s*(?:<\/p>)?$/i.test(bBodyEs) || bBodyEs === "SIN_DATOS") {
        const realParas = (draft as any).scrapedParagraphs || activeScrapedFactsRef.current?.scrapedParagraphs;
        bBodyEs = Array.isArray(realParas) && realParas.length > 0 ? `<p>${realParas[0].trim()}</p>` : "";
      }
      return {
        title: bTitleEs,
        body: bBodyEs,
        titleI18n: { es: bTitleEs, en: "", pt: "", it: "" },
        bodyI18n: { es: bBodyEs, en: "", pt: "", it: "" },
        lang: (d.lang || "es") as Lang,
        visibleInCard: d.visibleInCard !== false,
        prompt: d.prompt,
      };
    });
    setPExtraDescriptions(extraDescInit);

    const provEs = draft.providerInfoI18n?.es || (draft as any).providerInfo || "";
    setPProviderInfoI18n({ es: provEs, en: draft.providerInfoI18n?.en || "", pt: draft.providerInfoI18n?.pt || "", it: draft.providerInfoI18n?.it || "" });
    setPProviderStartYear((draft.providerStartYear ? String(draft.providerStartYear).trim() : "0") || "0");
    setPProviderRating(draft.providerRating || "0");
    setPProviderReviewCount(draft.providerReviewCount ?? "0");
    setPProviderCommentsUrl(draft.providerCommentsUrl || "");

    const BAD_GFX =
      /(?:^|\/|[._-])(?:icons?|iconos?|ico|glyphs?|pictos?|pictograms?|pictogramas?|simbolos?|symbols?|vectores?|vectors?|cliparts?|illustrations?|ilustracions?|ilustraciones|drawings?|dibujos?|emojis?|stickers?|stamps?|badge|badges|button|buttons|boton|botones|btn|avatar|avatars|bullet|bullets|star|stars|rating|estrella|estrellas|check|tick|arrow|arrows|flecha|flechas|chevron|spinner|loader|loading|receipt|placeholder|megaphone|megafono|pixel|spacer|1x1|transparent|fav-?icon|flaticon|fontawesome|dashicons|material-icons|ionicons|app-store|google-play|visa|mastercard|amex|paypal|mercadopago|afip|data-fiscal|qr|qr-code|facebook|instagram|twitter|tiktok|youtube|whatsapp|linkedin|social|redes-sociales|telemedicina|turnos|residencias|citas|chat|contacto|mail|correo|envelope|telefono|phone|call|ubicacion|location|marker|pin|map-pin|map_pin|mapa-?small|static-?map|map-?thumbnail|calendar|calendario|clock|reloj|default[-_]?user|user[-_]?(?:avatar|icon|placeholder|thumb|profile)|usuario[-_]?(?:avatar|icono|placeholder|perfil)|patient[-_]?(?:icon|avatar)|paciente[-_]?(?:icono|avatar)|doctor-icon|med-icon|medical-icon|hospital-icon|school-icon|edu-icon|iosfa|iosfared|pami|ioma|osde|swissmedical|galeno|medife|omint|logo|logos|brand|brands|isologo|isologos|isotipo|isotipos|escudo|escudos|shield|shields|emblem|emblema|emblemas|sello|sellos)(?:[/._-]|\.[a-z0-9]{3,4}(?:\?|$))|\.svg(?:\?|$|\b)|\.ico(?:\?|$|\b)/i;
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

    const headquarterRaw =
      Array.isArray(draft.headquarterLocations) && draft.headquarterLocations.length > 0
        ? draft.headquarterLocations
        : [{ country: draft.headquarterCountry || "", city: draft.headquarterCity || "", mapUrl: draft.locationAddress || "" }];
    const primaryHq = headquarterRaw[0] || { country: draft.headquarterCountry || "", city: draft.headquarterCity || "", mapUrl: draft.locationAddress || "" };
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
      })),
    );
    if (Array.isArray(draft.destinationCountries) && draft.destinationCountries.length > 0) {
      setPPrestacionDestinationCountries(draft.destinationCountries);
    }

    const draftReceivingList = Array.isArray(draft.receivingCountries)
      ? draft.receivingCountries.map((c) => String(c ?? "").trim()).filter(Boolean)
      : [];
    const draftReceivingMode: "all" | "only" | "except" =
      (draft.receivingCountriesMode === "only" || draft.receivingCountriesMode === "except") && draftReceivingList.length > 0
        ? draft.receivingCountriesMode
        : "all";
    setPReceivingCountriesMode(draftReceivingMode);
    setPReceivingCountries(draftReceivingMode === "all" ? [] : draftReceivingList);

    const hasNumericDraftPrice = Boolean(draft.price && /\d/.test(String(draft.price)));
    setPCurrency(hasNumericDraftPrice ? draft.currency || "" : "");
    setPPrice(hasNumericDraftPrice ? String(draft.price).trim() : "Precio a convenir");
    setPPricePeriod(hasNumericDraftPrice ? draft.pricePeriod || "" : "");

    const resolvedLangs = new Set<string>();
    const rawLangs = (draft.languages || "Español").split(",").map((s) => s.trim()).filter(Boolean);
    for (const rawLang of rawLangs) {
      const lNorm = rawLang.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const match = idiomaRoots.find((r) => {
        const rNorm = r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        return rNorm === lNorm || rNorm.includes(lNorm) || lNorm.includes(rNorm);
      });
      if (match) resolvedLangs.add(match.description);
      else if (rawLang.trim()) resolvedLangs.add(rawLang.trim());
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
    setPWebsite(draft.website || parsedWebsite);
    const linkMap = new Map<string, SocialLinkDetail>();
    [...(draft.socialLinksDetailed || []), ...parsedSocialLinks].forEach((entry) => {
      if (entry && entry.url) {
        const kind = String(entry.kind || "web").toLowerCase().trim();
        let u = String(entry.url).trim();
        if (kind === "phone" && !u.startsWith("tel:")) u = `tel:${u.replace(/[^\d+]/g, "")}`;
        const key = `${kind}:${u}`;
        if (!linkMap.has(key)) {
          const defaultLabel =
            String(entry.label || "").trim() ||
            (kind === "phone" ? "Teléfono de contacto" : kind === "whatsapp" ? "WhatsApp" : kind === "email" ? "Email de contacto" : "Página Oficial");
          linkMap.set(key, { kind, label: defaultLabel, labelI18n: (entry as any).labelI18n || { es: defaultLabel }, url: u });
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
      (candidate) => candidate !== root && !primaryCategoryRoots.includes(candidate) && categoryNames.includes(normalizeComparable(candidate.description)),
    );
    const finalCatSel = Array.from(new Set([...(root ? [root.description] : []), ...otherSelections.map((candidate) => candidate.description)]));
    const finalSubcatSel = root
      ? Array.from(new Set(categories.filter((c) => c.parentId === root.id && subcategoryNames.includes(normalizeComparable(c.description))).map((c) => c.description)))
      : [];

    const isEduDraft =
      !/\b(deportv|televisi[oó]n|streaming|canal de tv|deportes?|f[uú]tbol|automovilismo|tc|turismo carretera|noticias|radio)\b/i.test(
        `${draft.title} ${draft.publisherName || ""} ${draft.url || ""}`.toLowerCase(),
      ) &&
      /universidad|facultad|instituto universitario|colegio|escuela|academia/i.test(`${draft.title} ${draft.publisherName || ""} ${draft.url || ""}`.toLowerCase());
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
          .filter(Boolean),
      ),
    );
    setPPrestaciones(resolvedPrestaciones);

    const resolvedActivities = new Set<string>();
    const rawActivities =
      Array.isArray(draft.providerActivities) && draft.providerActivities.length > 0
        ? draft.providerActivities
        : draft.providerActivity
          ? [draft.providerActivity]
          : [];
    for (const rawAct of rawActivities) {
      const actNorm = rawAct.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const escapedAct = actNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = actividadRoots.find((r) => {
        const rNorm = r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const escapedR = rNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return rNorm === actNorm || new RegExp(`\\b${escapedAct}\\b`, "i").test(rNorm) || new RegExp(`\\b${escapedR}\\b`, "i").test(actNorm);
      });
      if (match) resolvedActivities.add(match.description);
    }
    if (isEduDraft) {
      for (const act of Array.from(resolvedActivities)) {
        if (/salud|asistencia\s*social|medic|hosteler|turism|alojam|profesional|tecnic|agricult|ganader|pesca|comercio/i.test(act)) resolvedActivities.delete(act);
      }
      const eduAct = actividadRoots.find((r) => /educaci|formaci/i.test(r.description.toLowerCase()));
      if (eduAct) resolvedActivities.add(eduAct.description);
    }
    const isLegalConsultingDraft = !isEduDraft && /abogad|estudio jur[ií]dico|notar|escriban|visas?|migra|consultor[ií]a legal|cbi|immi/i.test(draftTextFull);
    if (isLegalConsultingDraft) {
      for (const act of Array.from(resolvedActivities)) {
        if (/inmobiliari|bienes\s*ra[ií]ces/i.test(act)) resolvedActivities.delete(act);
      }
      const profAct = actividadRoots.find((r) => /profesionales|t[eé]cnicos/i.test(r.description.toLowerCase()));
      if (profAct) resolvedActivities.add(profAct.description);
    }
    if (isSportsGymDraft) {
      for (const act of Array.from(resolvedActivities)) {
        if (/hosteler|turism|alojam|agricult|ganader|pesca|miner|construcci|inmobiliari|salud\s+y|asistencia\s+social|manufactura/i.test(act)) resolvedActivities.delete(act);
      }
      const sportsAct = actividadRoots.find((r) => /deporte|fitness|bienestar|gimnasio|actividad\s+f[ií]sica/i.test(r.description.toLowerCase()));
      if (sportsAct) resolvedActivities.add(sportsAct.description);
    }
    const actSel = Array.from(resolvedActivities);
    setPProviderActivities(actSel);
    setPProviderActivity(actSel[0] || "");

    const resolvedTypes = new Set<string>();
    const rawTypes =
      Array.isArray(draft.providerTypes) && draft.providerTypes.length > 0 ? draft.providerTypes : draft.providerType ? [draft.providerType] : [];
    for (const rawType of rawTypes) {
      const typeNorm = rawType.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const match = tipoRoots.find((r) => {
        const rNorm = r.description.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        return rNorm === typeNorm || rNorm.includes(typeNorm) || typeNorm.includes(rNorm);
      });
      if (match) resolvedTypes.add(match.description);
    }
    const isPublicGov =
      /\b(\.gov|\.gob|\.mil)\b/i.test(draft.url || "") ||
      /\b(organismo p[uú]blico|hospital p[uú]blico|hospital nacional|samic|ministerio|secretar[ií]a|municipalidad|municipal|comunal|gobierno|universidad nacional|nacional de|ciudad de)\b/i.test(
        `${draft.title} ${draft.publisherName || ""} ${draft.url || ""}`.toLowerCase(),
      );
    if (isPublicGov) {
      for (const t of Array.from(resolvedTypes)) {
        if (/privad|agencia|empresa|profesional independiente/i.test(t)) resolvedTypes.delete(t);
      }
      const pubType = tipoRoots.find((r) => /p[uú]blico|estatal|gobiern|municipal/i.test(r.description.toLowerCase()));
      if (pubType) resolvedTypes.add(pubType.description);
    }
    if (isOngDraft) {
      for (const t of Array.from(resolvedTypes)) {
        if (/privad|empresa|profesional independiente/i.test(t)) resolvedTypes.delete(t);
      }
      const ongType = tipoRoots.find((r) => /\b(?:ong|sin fines de lucro|fundaci|asociaci)\b/i.test(r.description.toLowerCase()));
      if (ongType) resolvedTypes.add(ongType.description);
    }
    if (resolvedTypes.size === 0 && tipoRoots.length > 0) {
      const defaultMatch = isPublicGov
        ? tipoRoots.find((r) => /p[uú]blico|estatal|gobiern|municipal/i.test(r.description.toLowerCase())) || tipoRoots[0]
        : isOngDraft
          ? tipoRoots.find((r) => /\b(?:ong|sin fines de lucro|fundaci|asociaci)\b/i.test(r.description.toLowerCase())) || tipoRoots[0]
          : tipoRoots.find((r) => /privad|empresa/i.test(r.description.toLowerCase())) || tipoRoots[0];
      if (defaultMatch) resolvedTypes.add(defaultMatch.description);
    }
    const typeSel = Array.from(resolvedTypes);
    setPProviderTypes(typeSel);
    setPProviderType(typeSel[0] || "");

    const modSel = draft.providerModalities?.length ? [...draft.providerModalities] : [];
    if (isSportsGymDraft) {
      const onlineClasses = /clases?\s+online|clases?\s+virtuales|entrenamiento\s+a\s+distancia|app\s+de\s+entrenamiento/i.test(
        `${draft.title} ${draft.description || ""}`.toLowerCase(),
      );
      let filteredMods = modSel.filter((m: string) => !/gesti[oó]n|tr[aá]mite/i.test(m));
      if (!onlineClasses) filteredMods = filteredMods.filter((m: string) => !/online|virtual|remoto|distancia/i.test(m));
      const presMod = modalidadRoots.find((r) => /presencial/i.test(r.description.toLowerCase()))?.description;
      if (presMod && !filteredMods.includes(presMod)) filteredMods.unshift(presMod);
      setPProviderModalities(filteredMods);
    } else {
      setPProviderModalities(modSel);
    }

    if (draft.images && draft.images.length) setPImageUrls(draft.images.join("\n"));
    onOpenEditorForm();
    scrollToTop();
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
          if (matchAct || matchType || matchMod || matchPres) matchedFilterOptionIds.push(opt.id);
        });
      });

      const root = [targetDraft.category, ...(targetDraft.categorySelections || [])]
        .map((name) => primaryCategoryRoots.find((candidate) => normalizeComparable(candidate.description) === normalizeComparable(name || "")))
        .find(Boolean);
      const children = root ? categories.filter((child) => child.parentId === root.id) : [];
      const selectedChildren = Array.from(
        new Set(
          [targetDraft.subcategory, ...(targetDraft.subcategorySelections || [])]
            .map((name) => children.find((child) => normalizeComparable(child.description) === normalizeComparable(name || ""))?.description)
            .filter((name): name is string => Boolean(name)),
        ),
      );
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
        currency: hasNumericDirectPrice ? targetDraft.currency || null : null,
        price: hasNumericDirectPrice ? String(targetDraft.price).trim() : "Precio a convenir",
        pricePeriod: hasNumericDirectPrice ? targetDraft.pricePeriod || null : null,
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
          pricePeriod: hasNumericDirectPrice ? targetDraft.pricePeriod || null : null,
          locationAddress: null,
          headquarterLocations: targetDraft.headquarterLocations?.length
            ? targetDraft.headquarterLocations
            : targetDraft.headquarterCity || targetDraft.headquarterCountry
              ? [{ city: targetDraft.headquarterCity || "", country: targetDraft.headquarterCountry || "", mapUrl: targetDraft.locationAddress || "" }]
              : [],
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

      refreshResources(["publications", "dashboardHistory"]).catch(() => {});
      const okMsg = "Publicación desde scraping completada con éxito.";
      onSaved(okMsg, "success");
      toast.success(okMsg);
      return true;
    } catch (err) {
      console.error("Error approving AI draft directly:", err);
      const errMsg =
        err instanceof Error && err.message ? `Error al publicar borrador: ${err.message}` : "Error al publicar el borrador escrapeado.";
      toast.error(errMsg);
      return false;
    }
  };

  const handleDirectReformulateField = async (
    target: "title" | "description" | "provider_info" | { type: "extra_block"; index: number },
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
      let blockIdx: number | undefined;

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
        promptToUse =
          savedDescPrompt || "Reformular la descripción en párrafos HTML <p> fluidos, profesionales y naturales, destacando la propuesta de valor sin plantillas rígidas";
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
          previousBlocks:
            typeof blockIdx === "number"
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
        throw new Error(
          isVercelTimeout
            ? "El servicio de IA tardó en responder. Por favor intenta nuevamente en unos segundos."
            : rawText && rawText.length < 160 && !rawText.includes("<")
              ? rawText
              : `El servicio de IA tardó en responder (${res.status}). Intenta nuevamente.`,
        );
      }

      if (!res.ok || !data?.success || !data?.result) {
        throw new Error(data?.error || "No se pudo reformular el campo con IA.");
      }

      const { result } = data;
      if (fieldType === "title") {
        const resultText = result.title || result.text || "";
        if (resultText) {
          setPTitleI18n((prev) => ({ ...prev, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
          if (sourceLang === "es" || !pTitle) setPTitle(resultText);
          setSaveMessage("✨ ¡Título reformulado con IA!");
        }
      } else if (fieldType === "description") {
        const resultText = result.description || result.text || "";
        if (resultText) {
          setPDescriptionI18n((prev) => ({ ...prev, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
          if (sourceLang === "es" || !pDescription) setPDescription(resultText);
          setSaveMessage("✨ ¡Descripción reformulada con IA!");
        }
      } else if (fieldType === "provider_info") {
        const resultText = result.providerInfo || result.text || "";
        if (resultText) {
          setPProviderInfoI18n((prev) => ({ ...prev, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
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
                title: sourceLang === "es" && resultTitle ? resultTitle : d.title || nextTitleI18n.es || resultTitle || "",
                body: sourceLang === "es" ? resultText : d.body || nextBodyI18n.es || resultText,
                titleI18n: nextTitleI18n,
                bodyI18n: nextBodyI18n,
                prompt: promptToUse || d.prompt,
              };
            }),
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
        { apiKey: customKey, force: true },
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
        !currentTitleI18n.en || !currentTitleI18n.pt || !currentTitleI18n.it || !currentDescI18n.en || !currentDescI18n.pt || !currentDescI18n.it;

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
            { apiKey: customKey },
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

      const currentImages =
        Array.isArray(imageList) && imageList.length > 0 ? imageList : pImageUrls.split("\n").map((s) => s.trim()).filter(Boolean);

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
      onSaved("✓ Borrador actualizado en la lista de webs escrapeadas.", "success");
      toast.success("Borrador actualizado en la lista.");
      setActiveDraftQueueIndex(null);
      setEditingId(null);
      onCloseEditorForm();
      onSetAiModalOpen(true);
    } catch (err) {
      console.error("Error saving draft back to queue:", err);
      toast.error("Error al guardar el borrador en la lista.");
    }
  };

  const handleOpenAiRefineModal = (fieldType: RefineFieldType, blockIndex?: number) => {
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
        setPTitleI18n((prev) => ({ ...prev, ...translations, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
      } else {
        setPTitleI18n((prev) => ({ ...prev, [sourceLang]: resultText }));
      }
      if (sourceLang === "es" || !pTitle) setPTitle(resultText);
    } else if (aiRefineState.fieldType === "description") {
      if (translations && (translations.en || translations.pt || translations.it)) {
        setPDescriptionI18n((prev) => ({ ...prev, ...translations, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
      } else {
        setPDescriptionI18n((prev) => ({ ...prev, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
      }
      if (sourceLang === "es" || !pDescription) setPDescription(resultText);
    } else if (aiRefineState.fieldType === "provider_info") {
      if (translations && (translations.en || translations.pt || translations.it)) {
        setPProviderInfoI18n((prev) => ({ ...prev, ...translations, [sourceLang]: resultText, ...(sourceLang === "es" ? { es: resultText } : {}) }));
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
            title: sourceLang === "es" && resultTitle ? resultTitle : d.title || nextTitleI18n.es || resultTitle || "",
            body: sourceLang === "es" ? resultText : d.body || nextBodyI18n.es || resultText,
            titleI18n: nextTitleI18n,
            bodyI18n: nextBodyI18n,
            prompt: promptUsed || d.prompt,
          };
        }),
      );
    } else if (aiRefineState.fieldType === "new_extra_block") {
      const newTitle = resultTitle || "Información adicional";
      const tMap = translations?.titleI18n || { es: newTitle, en: newTitle, pt: newTitle, it: newTitle };
      const bMap = translations?.bodyI18n || { es: resultText, en: resultText, pt: resultText, it: resultText };
      setPExtraDescriptions((prev) => [
        ...prev,
        { title: newTitle, body: resultText, titleI18n: tMap, bodyI18n: bMap, lang: "es", visibleInCard: false, prompt: promptUsed },
      ]);
    }
    setAiRefineState((prev) => ({ ...prev, isOpen: false }));
  };

  // --- Sub-renderers ---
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
    placeholderText = "Seleccionar opciones",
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
      if (!pickerRoots.length) return <div className="mt-3 text-sm text-slate-500">No hay categorías disponibles.</div>;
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
                            setPCategorySelections((prev) => (prev.includes(category.description) ? prev : [...prev, category.description]));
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
                                    setPSubcategorySelections((prev) => (prev.includes(subcategory.description) ? prev : [...prev, subcategory.description]));
                                    setPCategorySelections((prev) => (prev.includes(category.description) ? prev : [...prev, category.description]));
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

    if (!pCategorySelections.length) return <div className="mt-3 text-sm text-slate-500">Primero seleccioná una categoría.</div>;
    if (!publicationSubcategoryOptions.length) return <div className="mt-3 text-sm text-slate-500">No hay subcategorías para la categoría seleccionada.</div>;

    return (
      <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#00A9C6]">Subcategorías</div>
          <div className="px-2 pb-2 text-xs font-medium text-slate-500">
            {publicationSubcategoryPanelMeta ? `${publicationSubcategoryPanelMeta.selectedCount} categoría(s) seleccionada(s)` : null}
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
                      setPSubcategorySelections((prev) => (prev.includes(subcategory.description) ? prev : [...prev, subcategory.description]));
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

  return (
    <>
      {isNewPublicationPage && closingAfterSave ? (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-sm font-medium text-emerald-900">
          <span>Publicación guardada con éxito. Volviendo al listado de publicaciones...</span>
          <button
            type="button"
            onClick={() => router.replace(`${basePath}?section=publicaciones`)}
            className="shrink-0 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            Ir al listado
          </button>
        </div>
      ) : showEditorForm || isNewPublicationPage ? (
        <div
          className={
            embeddedInModal
              ? "pub-modal-editor"
              : "mt-6 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4"
          }
        >
          {embeddedInModal ? (
            <style>{`
              .pub-modal-editor label { font-size: 0.9375rem; line-height: 1.4; }
              .pub-modal-editor input:not([type="checkbox"]):not([type="radio"]):not([type="color"]),
              .pub-modal-editor select,
              .pub-modal-editor textarea { font-size: 0.95rem; }
              .pub-modal-editor .text-xs { font-size: 0.875rem; line-height: 1.35rem; }
              .pub-modal-editor .text-\\[11px\\],
              .pub-modal-editor .text-\\[10px\\] { font-size: 0.8125rem; line-height: 1.2rem; }
              .pub-modal-editor .text-sm { font-size: 0.95rem; line-height: 1.45rem; }
            `}</style>
          ) : (
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-xl font-semibold text-slate-900">{editingId ? "Editar publicación" : "Nueva publicación"}</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSetAiModalOpen(true)}
                  className="rounded-lg border border-[#00A9C6] bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#007D92] hover:bg-cyan-100"
                >
                  Generar con IA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDraftQueueIndex(null);
                    setEditingId(null);
                    onCloseEditorForm();
                    if (isNewPublicationPage) {
                      router.push(`${basePath}?section=publicaciones`);
                    }
                    scrollToTop();
                  }}
                  className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}

          <div
            className={
              embeddedInModal
                ? "grid gap-5"
                : "grid gap-5 rounded-[28px] bg-gradient-to-b from-slate-50 to-[#F8FBFD] p-3 sm:p-5"
            }
          >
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
                      setActiveDraftQueueIndex(null);
                      setEditingId(null);
                      onCloseEditorForm();
                      onSetAiModalOpen(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                  >
                    <span>← Volver a la lista</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { void handleSaveCurrentDraftBackToQueue(); }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700"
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
                  onClick={() => { void handleTranslateAllFields(); }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300 bg-gradient-to-r from-cyan-600 to-[#007D92] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
                >
                  {translatingAll || translatingField === "all" ? (
                    <RotateCw className="h-3.5 w-3.5 animate-spin text-white" />
                  ) : (
                    <Languages className="h-3.5 w-3.5 text-white" />
                  )}
                  {translatingAll || translatingField === "all" ? "Traduciendo todo..." : "🌐 Traducir publicación completa a EN, PT, IT"}
                </button>
              </div>
              <div className="mt-2">
                {renderLangTabs(
                  pLang,
                  (l) => {
                    setPLang(l);
                    setEditingLang(l);
                  },
                  (lang) => {
                    if (lang === "es") return "🇪🇸 Español (ES)";
                    if (lang === "en") return "🇬🇧 English (EN)";
                    if (lang === "pt") return "🇧🇷 Português (PT)";
                    if (lang === "it") return "🇮🇹 Italiano (IT)";
                    return String(lang || "").toUpperCase();
                  },
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm shadow-slate-200/60">
              <button
                type="button"
                onClick={() => setPEditorMode("publicacion")}
                className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition sm:flex-none ${
                  pEditorMode === "publicacion"
                    ? "bg-[#273166] text-white shadow-[0_12px_30px_rgba(39,49,102,0.22)]"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                Publicación
              </button>
              <button
                type="button"
                onClick={() => {
                  setPEditorMode("prestacion");
                  if (!pPrestacionResources.length) setPPrestacionResources([createEmptyPrestacionResource()]);
                  if (!pPrestacionSteps.length) setPPrestacionSteps([createEmptyPrestacionStep()]);
                  if (!pPrestacionFaqs.length) setPPrestacionFaqs([createEmptyPrestacionFaq()]);
                  if (!pPrestacionColorBlocks.length) setPPrestacionColorBlocks([createEmptyPrestacionColorBlock()]);
                }}
                className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition sm:flex-none ${
                  pEditorMode === "prestacion"
                    ? "bg-[#273166] text-white shadow-[0_12px_30px_rgba(39,49,102,0.22)]"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                Prestaciones
              </button>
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
                              {approvedOferentesGrouped.length ? (
                                approvedOferentesGrouped.map((group) => (
                                  <div key={`provider-group-${group.email}`} className="rounded-xl border border-slate-200 bg-slate-50">
                                    <button
                                      type="button"
                                      onClick={() => setApprovedProviderExpandedEmail((prev) => (prev === group.email ? null : group.email))}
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
                                              onClick={() => { void applyOferenteToPublication(service.id); }}
                                              className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-left hover:bg-slate-100"
                                            >
                                              <div className="font-medium text-slate-900">{identifier}</div>
                                              <div className="mt-1 text-xs text-slate-600">
                                                {[
                                                  providerRequestKindDisplayLabel(extra.requestKind),
                                                  normalizeProviderPlanLabel(extra.requestedPlan ?? extra.publicationPlan),
                                                  service.createdAt ? new Date(service.createdAt).toLocaleDateString("es-AR") : "",
                                                ]
                                                  .filter(Boolean)
                                                  .join(" | ")}
                                              </div>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    ) : null}
                                  </div>
                                ))
                              ) : (
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">
                                  No hay oferentes aprobados para mostrar.
                                </div>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {Boolean(pFieldsBase.sourceServiceId)&&providerSubmissionDetailRows(pFieldsBase).length>0&&<details className="rounded-xl border border-cyan-100 bg-cyan-50/30 p-3"><summary className="cursor-pointer text-sm font-semibold text-[#273166]">Respuestas importadas del oferente</summary><dl className="mt-3 grid gap-2 sm:grid-cols-2">{providerSubmissionDetailRows(pFieldsBase).map((row,index)=><div key={index} className="min-w-0 rounded-lg bg-white p-2"><dt className="text-xs font-semibold text-slate-600">{row.label}</dt><dd className="mt-1 break-words whitespace-pre-wrap text-sm text-slate-900">{row.value}</dd></div>)}</dl></details>}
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
                              onClick={() => { void handleDirectReformulateField("provider_info"); }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 shadow-xs transition hover:border-purple-300 hover:bg-purple-100 disabled:opacity-60"
                              title="Reformular información del oferente con IA"
                            >
                              {directRefiningField === "provider_info" ? (
                                <RotateCw className="h-3.5 w-3.5 animate-spin text-purple-600" />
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
                            className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-slate-100 shadow-sm"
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
                            setPProviderActivities((prev) => (checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value))),
                          "No hay categorías con tipo de filtro actividad.",
                          "Seleccionar actividades",
                        )}
                      </div>
                      <div className="grid gap-2">
                        <label className="text-sm font-medium text-slate-700">Tipo</label>
                        {renderTaxonomyTypeDropdown(
                          "tipo",
                          tipoRoots,
                          pProviderTypes,
                          (value, checked) =>
                            setPProviderTypes((prev) => (checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value))),
                          "No hay categorías con tipo de filtro tipo.",
                          "Seleccionar tipos",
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
                          setPProviderModalities((prev) => (checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value))),
                        "No hay categorías con tipo de filtro modalidad.",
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
                        {pCategorySelections.length || pSubcategorySelections.length ? (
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
                            setPPrestaciones((prev) => (checked ? Array.from(new Set([...prev, value])) : prev.filter((v) => v !== value))),
                          "No hay categorías con tipo de filtro prestación.",
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-100 bg-white/90 p-3">
                        <label htmlFor="featured" className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                          <input
                            id="featured"
                            type="checkbox"
                            checked={pFeatured}
                            onChange={(e) => {
                              const val = e.target.checked;
                              setPFeatured(val);
                              if (val && !pIsPaid) setPIsPaid(true);
                            }}
                            className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
                          />
                          ⭐ Destacado
                        </label>
                        <label htmlFor="partner" className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                          <input
                            id="partner"
                            type="checkbox"
                            checked={pPartner}
                            onChange={(e) => setPPartner(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-cyan-600"
                          />
                          🤝 Partner
                        </label>
                        <label htmlFor="isPaid" className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-2 text-sm font-medium text-violet-700" title="Marcar si esta publicación fue pagada por el oferente/partner">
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
                                  onClick={() => { void handleDirectReformulateField("title"); }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 shadow-xs transition hover:border-purple-300 hover:bg-purple-100 disabled:opacity-60"
                                  title="Reformular título con IA"
                                >
                                  {directRefiningField === "title" ? (
                                    <RotateCw className="h-3.5 w-3.5 animate-spin text-purple-600" />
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
                                onClick={() => { void handleDirectReformulateField("description"); }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 shadow-xs transition hover:border-purple-300 hover:bg-purple-100 disabled:opacity-60"
                                title="Reformular descripción con IA"
                              >
                                {directRefiningField === "description" ? (
                                  <RotateCw className="h-3.5 w-3.5 animate-spin text-purple-600" />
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
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-800 shadow-xs transition hover:border-purple-300 hover:bg-purple-100"
                                title="Crear un bloque adicional con IA"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                                <span>+ Crear bloque con IA</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={handleAddCustomSavedBlocks}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 shadow-xs transition hover:bg-teal-100"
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
                                        onClick={() => { void handleDirectReformulateField({ type: "extra_block", index: idx }); }}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800 shadow-xs transition hover:border-purple-300 hover:bg-purple-100 disabled:opacity-60"
                                        title="Reformular este bloque con IA"
                                      >
                                        {directRefiningField === `extra-${idx}` ? (
                                          <RotateCw className="h-3 w-3 animate-spin text-purple-600" />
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
                                              }).then((res) => res.json()),
                                            );
                                          } else promises.push(Promise.resolve(null));
                                          if (bodyEs) {
                                            promises.push(
                                              fetch("/api/admin/translate-i18n", {
                                                method: "POST",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({ text: bodyEs, targetLangs: ["en", "pt", "it"], sourceLang: "es", isHtml: true }),
                                              }).then((res) => res.json()),
                                            );
                                          } else promises.push(Promise.resolve(null));
                                          const [tRes, bRes] = await Promise.all(promises);
                                          setPExtraDescriptions((prev) =>
                                            prev.map((d, i) => {
                                              if (i !== idx) return d;
                                              const nextTitleI18n = { ...d.titleI18n, es: titleEs };
                                              if (tRes?.translations) {
                                                ["en", "pt", "it"].forEach((l) => {
                                                  if (tRes.translations[l]) (nextTitleI18n as any)[l] = tRes.translations[l];
                                                });
                                              }
                                              const nextBodyI18n = { ...d.bodyI18n, es: bodyEs };
                                              if (bRes?.translations) {
                                                ["en", "pt", "it"].forEach((l) => {
                                                  if (bRes.translations[l]) (nextBodyI18n as any)[l] = bRes.translations[l];
                                                });
                                              }
                                              return { ...d, titleI18n: nextTitleI18n, bodyI18n: nextBodyI18n };
                                            }),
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
                                      onClick={() => setPExtraDescriptions((prev) => prev.filter((_, i) => i !== idx))}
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
                                          ? { ...d, titleI18n: { ...d.titleI18n, [pLang]: e.target.value }, title: pLang === "es" ? e.target.value : d.title }
                                          : d,
                                      ),
                                    )
                                  }
                                  className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                                  placeholder="Título del bloque"
                                />
                                <input
                                  value={desc.prompt ?? ""}
                                  onChange={(e) =>
                                    setPExtraDescriptions((prev) => prev.map((d, i) => (i === idx ? { ...d, prompt: e.target.value } : d)))
                                  }
                                  className="h-8 rounded-lg border border-purple-200 bg-purple-50/40 px-3 text-xs text-purple-900 outline-none placeholder:text-purple-400 focus:ring-1 focus:ring-purple-400"
                                  placeholder="💡 Instrucción / Prompt de IA para este bloque (ej: 4 preguntas frecuentes con respuesta, requisitos clave...)"
                                />
                                <RichTextEditor
                                  value={desc.bodyI18n[pLang] ?? ""}
                                  onChange={(next) =>
                                    setPExtraDescriptions((prev) =>
                                      prev.map((d, i) =>
                                        i === idx
                                          ? { ...d, bodyI18n: { ...d.bodyI18n, [pLang]: next }, body: pLang === "es" ? next : d.body }
                                          : d,
                                      ),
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
                                        prev.map((d, i) => (i === idx ? { ...d, visibleInCard: e.target.checked } : d)),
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
                          <p className="text-xs text-slate-500">Podés agregar más bloques de descripción con un título propio.</p>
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
                                    setPExtraPrices((prev) => prev.map((item, index) => (index === idx ? { ...item, currency: e.target.value } : item)))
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
                                    setPExtraPrices((prev) => prev.map((item, index) => (index === idx ? { ...item, amount: e.target.value } : item)))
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
                                  setPHeadquarterExtras((prev) => prev.map((item, index) => (index === idx ? { ...item, country: nextCountry } : item)))
                                }
                                placeholder="País de la sede"
                              />
                              <input
                                value={loc.city}
                                onChange={(e) =>
                                  setPHeadquarterExtras((prev) => prev.map((item, index) => (index === idx ? { ...item, city: e.target.value } : item)))
                                }
                                className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                                placeholder="Ciudad de la sede"
                              />
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <input
                                  value={loc.mapUrl}
                                  onChange={(e) =>
                                    setPHeadquarterExtras((prev) => prev.map((item, index) => (index === idx ? { ...item, mapUrl: e.target.value } : item)))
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
                        label={pReceivingCountriesMode === "except" ? "Países que NO recibe" : "Países que recibe"}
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
                          const next = checked ? Array.from(new Set([...current, value])) : current.filter((v) => v !== value);
                          setPLanguages(next.join(", "));
                        },
                        "No hay categorías con tipo de filtro idiomas.",
                      )}
                    </div>

                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="grid gap-2 rounded-2xl border border-amber-100 bg-white/90 p-4 md:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-sm font-medium text-slate-700">Fecha y hora de expiración</label>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="mr-1 font-medium text-slate-400">Calcular:</span>
                            {[
                              { days: 60, label: "+60d", cls: "bg-slate-100 hover:bg-[#00A9C6]/10 hover:text-[#00A9C6] text-slate-600 font-medium" },
                              { days: 120, label: "+120d", cls: "bg-slate-100 hover:bg-[#00A9C6]/10 hover:text-[#00A9C6] text-slate-600 font-medium" },
                              { days: 180, label: "+180d", cls: "bg-slate-100 hover:bg-[#00A9C6]/10 hover:text-[#00A9C6] text-slate-600 font-medium" },
                              { days: 365, label: "+365d (Partner)", cls: "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold border border-emerald-200" },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  const d = new Date();
                                  d.setDate(d.getDate() + preset.days);
                                  setPExpirationDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
                                  setPExpirationTime("23:59");
                                }}
                                className={`rounded-lg px-2 py-1 transition-colors ${preset.cls}`}
                              >
                                {preset.label}
                              </button>
                            ))}
                            {(pExpirationDate || pExpirationTime) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPExpirationDate("");
                                  setPExpirationTime("");
                                }}
                                className="rounded-lg bg-rose-50 px-2 py-1 font-medium text-rose-600 transition-colors hover:bg-rose-100"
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
                          <div key={`link-${idx}`} className="grid items-center gap-2 md:grid-cols-[minmax(120px,180px)_1fr_1fr_auto]">
                            <select
                              value={entry.kind}
                              onChange={(e) =>
                                setPSocialLinksDetailed((prev) => prev.map((item, index) => (index === idx ? { ...item, kind: e.target.value } : item)))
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
                                          labelI18n: { ...(item.labelI18n || { es: item.label }), [pLang]: nextVal },
                                        }
                                      : item,
                                  ),
                                );
                              }}
                              className="h-10 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                              placeholder="Renombre del link (opcional)"
                            />
                            <input
                              value={entry.url}
                              onChange={(e) =>
                                setPSocialLinksDetailed((prev) => prev.map((item, index) => (index === idx ? { ...item, url: e.target.value } : item)))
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
                          onClick={() => setPSocialLinksDetailed((prev) => [...prev, { kind: "web", label: "", url: "" }])}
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
                        placeholder={"https://... \nhttps://..."}
                      />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        multiple
                        onChange={(e) => {
                          const files = e.target.files;
                          handleImageUpload(files).catch(() => {});
                          e.currentTarget.value = "";
                        }}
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
                                className={`group relative cursor-grab rounded-xl border bg-white p-2 shadow-sm transition-all active:cursor-grabbing ${
                                  isCover ? "border-[#00A9C6] shadow-md ring-2 ring-[#00A9C6]/25" : "border-slate-200 shadow-slate-200/60 hover:border-slate-300"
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
                                      className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-medium text-slate-700 opacity-90 shadow transition hover:bg-emerald-50 hover:text-emerald-700 group-hover:opacity-100"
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
                                  <img src={img} alt={`preview-${idx}`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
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
                          <option key={`prestation-category-${opt.id}`} value={opt.description}>
                            {pickI18nText(opt.descriptionI18n ?? null, pLang, opt.description)}
                          </option>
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
                    {pCategorySelections.length || pSubcategorySelections.length ? (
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
                      <input
                        value={getLangEditValue(pPrestacionHeroTitleI18n, pLang)}
                        onChange={(e) => {
                          const next = e.target.value;
                          setPPrestacionHeroTitleI18n((prev) => setLangText(prev.es ?? "", prev, pLang, next));
                          setPTitleI18n((prev) => setLangText(prev.es ?? "", prev, pLang, next));
                          if (pLang === "es") setPTitle(next);
                        }}
                        className="h-10 rounded-xl border border-slate-200 px-3"
                        placeholder="Título del hero"
                      />
                      <RichTextEditor
                        value={getLangEditValue(pPrestacionHeroSubtitleI18n, pLang)}
                        onChange={(next) => setPPrestacionHeroSubtitleI18n((prev) => setLangText(prev.es ?? "", prev, pLang, next))}
                        placeholder="Subtítulo del hero"
                        minHeightClassName="min-h-[80px]"
                      />
                      <input
                        value={getLangMediaValue(pPrestacionHeroImageI18n, pLang, pPrestacionHeroImage)}
                        onChange={(e) => setPPrestacionHeroImageI18n((prev) => setLangText(prev.es ?? "", prev, pLang, e.target.value))}
                        className="h-10 rounded-xl border border-slate-200 px-3"
                        placeholder="URL de imagen del hero (opcional)"
                      />
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void uploadPublicationImage(file)
                            .then((asset) => setPPrestacionHeroImageI18n((prev) => setLangText(prev.es ?? "", prev, pLang, asset.url)))
                            .catch(() => null);
                        }}
                        className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="text-sm font-semibold text-slate-900">Bloques informativos bajo hero</div>
                    <p className="mt-1 text-xs text-slate-500">Estos bloques se muestran justo debajo del hero en el detalle y son traducibles.</p>
                    <div className="mt-3 space-y-3">
                      {pPrestacionHeroInfoBlocks.map((block, idx) => (
                        <div key={`hero-info-${idx}`} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>Bloque #{idx + 1}</span>
                            <button
                              type="button"
                              aria-label="Eliminar bloque"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                              onClick={() =>
                                setPPrestacionHeroInfoBlocks((prev) =>
                                  prev.length <= 1 ? [createEmptyPrestacionHeroInfoBlock()] : prev.filter((_, i) => i !== idx),
                                )
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <input
                            value={getLangEditValue(block.titleI18n, pLang)}
                            onChange={(e) =>
                              setPPrestacionHeroInfoBlocks((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title, it.titleI18n, pLang, e.target.value) } : it,
                                ),
                              )
                            }
                            className="h-10 rounded-xl border border-slate-200 px-3"
                            placeholder="Título del bloque"
                          />
                          <RichTextEditor
                            value={getLangEditValue(block.textI18n, pLang)}
                            onChange={(next) =>
                              setPPrestacionHeroInfoBlocks((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, text: pLang === "es" ? next : it.text, textI18n: setLangText(it.text, it.textI18n, pLang, next) } : it,
                                ),
                              )
                            }
                            placeholder="Texto del bloque"
                            minHeightClassName="min-h-[70px]"
                          />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              type="color"
                              value={block.bgColor}
                              onChange={(e) => setPPrestacionHeroInfoBlocks((prev) => prev.map((it, i) => (i === idx ? { ...it, bgColor: e.target.value } : it)))}
                              className="h-9 w-12 rounded border border-slate-200"
                            />
                            <input
                              type="color"
                              value={block.textColor}
                              onChange={(e) => setPPrestacionHeroInfoBlocks((prev) => prev.map((it, i) => (i === idx ? { ...it, textColor: e.target.value } : it)))}
                              className="h-9 w-12 rounded border border-slate-200"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPPrestacionHeroInfoBlocks((prev) => [...prev, createEmptyPrestacionHeroInfoBlock()])}
                      className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700"
                    >
                      + Agregar bloque informativo
                    </button>
                  </div>

                  {/* Tarjetas de recursos */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-500 text-sm font-semibold text-white">1</span>
                      <div>
                        <div className="text-lg font-semibold text-slate-900">Tarjetas de recursos</div>
                        <p className="text-xs text-slate-500">Tarjetas flexibles con título, subtítulo, imagen, ítems con check y botones. Cada tarjeta puede tener además un bloque de texto con color.</p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          Estás editando contenidos en idioma: <span className="font-semibold uppercase">{pLang}</span>. En imágenes, podés cargar una por idioma; si no cargás una, se usa la de ES.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      {pPrestacionResources.map((card, idx) => (
                        <div key={`resource-${idx}`} className="rounded-xl border border-slate-200 p-3">
                          <div className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Tarjeta #{idx + 1}
                            <button
                              type="button"
                              aria-label="Eliminar tarjeta"
                              onClick={() =>
                                setPPrestacionResources((prev) => (prev.length <= 1 ? [createEmptyPrestacionResource()] : prev.filter((_, i) => i !== idx)))
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="grid gap-2 md:grid-cols-2">
                            <div className="grid gap-1">
                              <label className="text-xs font-medium text-slate-500">Título</label>
                              <input
                                value={getLangEditValue(card.titleI18n, pLang)}
                                onChange={(e) =>
                                  setPPrestacionResources((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title, it.titleI18n, pLang, e.target.value) } : it,
                                    ),
                                  )
                                }
                                className="h-10 rounded-xl border border-slate-200 px-3"
                                placeholder="Ej: Lima Immigration"
                              />
                            </div>
                            {card.title || card.subtitle || card.image || (card.checkItemsI18n ?? []).length || (card.buttons ?? []).length || card.colorNoteTitle || card.colorNoteText ? (
                              <div className="rounded-xl border border-slate-200 bg-white p-3">
                                {card.image ? <img src={card.image} alt="preview" className="h-28 w-full rounded-lg object-cover" /> : null}
                                {getLangEditValue(card.titleI18n, pLang) ? <div className="mt-2 text-sm font-semibold text-slate-900">{getLangEditValue(card.titleI18n, pLang)}</div> : null}
                                {getLangEditValue(card.subtitleI18n, pLang) ? <div className="mt-1 text-xs text-slate-600">{getLangEditValue(card.subtitleI18n, pLang)}</div> : null}
                                {(card.checkItemsI18n ?? []).length ? (
                                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                                    {(card.checkItemsI18n ?? []).map((itemI18n, i) => (
                                      <li key={`prev-check-${idx}-${i}`} className="text-emerald-600">✓ {getLangEditValue(itemI18n, pLang)}</li>
                                    ))}
                                  </ul>
                                ) : null}
                                {card.colorNoteTitle || card.colorNoteText ? (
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
                            <label className="text-xs font-medium text-slate-500">Subtítulo</label>
                            <input
                              value={getLangEditValue(card.subtitleI18n, pLang)}
                              onChange={(e) =>
                                setPPrestacionResources((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, subtitle: pLang === "es" ? e.target.value : it.subtitle, subtitleI18n: setLangText(it.subtitle, it.subtitleI18n, pLang, e.target.value) } : it,
                                  ),
                                )
                              }
                              className="h-10 rounded-xl border border-slate-200 px-3"
                              placeholder="Ej: Tu guía de visa personalizada"
                            />
                            <label className="text-xs font-medium text-slate-500">Imagen (URL)</label>
                            <input
                              value={getLangMediaValue(card.imageI18n, pLang, card.image)}
                              onChange={(e) =>
                                setPPrestacionResources((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, image: pLang === "es" ? e.target.value : it.image, imageI18n: setLangText(it.image, it.imageI18n, pLang, e.target.value) } : it,
                                  ),
                                )
                              }
                              className="h-10 rounded-xl border border-slate-200 px-3"
                              placeholder="https://..."
                            />
                            <input
                              type="file"
                              accept={IMAGE_FILE_ACCEPT}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                void uploadPublicationImage(file)
                                  .then((asset) => {
                                    setPPrestacionResources((prev) =>
                                      prev.map((it, i) =>
                                        i === idx ? { ...it, image: pLang === "es" ? asset.url : it.image, imageI18n: setLangText(it.image, it.imageI18n, pLang, asset.url) } : it,
                                      ),
                                    );
                                  })
                                  .catch(() => null);
                              }}
                              className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPPrestacionResources((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, image: "", imageI18n: setLangText("", it.imageI18n, pLang, "") } : it)),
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
                              <input
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                    e.preventDefault();
                                    e.currentTarget.parentElement?.querySelector("button")?.click();
                                  }
                                }}
                                value={resourceItemDrafts[idx] ?? ""}
                                onChange={(e) => setResourceItemDrafts((prev) => ({ ...prev, [idx]: e.target.value }))}
                                className="h-9 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
                                placeholder="Agregar ítem..."
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const value = (resourceItemDrafts[idx] ?? "").trim();
                                  if (!value) return;
                                  setPPrestacionResources((prev) =>
                                    prev.map((it, i) =>
                                      i === idx
                                        ? {
                                            ...it,
                                            checkItems: [...(it.checkItems ?? []), pLang === "es" ? value : ""],
                                            checkItemsI18n: [...(it.checkItemsI18n ?? []), setLangText("", { es: "" }, pLang, value)],
                                          }
                                        : it,
                                    ),
                                  );
                                  setResourceItemDrafts((prev) => ({ ...prev, [idx]: "" }));
                                }}
                                className="h-9 w-9 rounded-lg border border-slate-200"
                              >
                                +
                              </button>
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
                                        }),
                                      )
                                    }
                                    className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                                    placeholder={`Ítem con check (${pLang.toUpperCase()})`}
                                  />
                                  <button
                                    type="button"
                                    aria-label="Eliminar ítem"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-500"
                                    onClick={() =>
                                      setPPrestacionResources((prev) =>
                                        prev.map((it, i) =>
                                          i === idx
                                            ? {
                                                ...it,
                                                checkItems: (it.checkItems ?? []).filter((_, j) => j !== itemIdx),
                                                checkItemsI18n: (it.checkItemsI18n ?? []).filter((_, j) => j !== itemIdx),
                                              }
                                            : it,
                                        ),
                                      )
                                    }
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="mt-3 text-xs font-medium text-slate-500">Botones ({(card.buttons ?? []).length}/2)</div>
                          <div className="mt-2 grid gap-2 md:grid-cols-[1fr_140px]">
                            <input
                              value={getLangEditValue(resourceButtonDrafts[idx]?.labelI18n, pLang)}
                              onChange={(e) =>
                                setResourceButtonDrafts((prev) => ({
                                  ...prev,
                                  [idx]: {
                                    label: pLang === "es" ? e.target.value : prev[idx]?.label ?? "",
                                    labelI18n: setLangText(prev[idx]?.label ?? "", prev[idx]?.labelI18n, pLang, e.target.value),
                                    url: prev[idx]?.url ?? "",
                                    style: prev[idx]?.style ?? "primary",
                                    bgColor: prev[idx]?.bgColor ?? "#2563EB",
                                    textColor: prev[idx]?.textColor ?? "#FFFFFF",
                                  },
                                }))
                              }
                              className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                              placeholder={`Texto del botón (${pLang.toUpperCase()})`}
                            />
                            <select
                              value={resourceButtonDrafts[idx]?.style ?? "primary"}
                              onChange={(e) =>
                                setResourceButtonDrafts((prev) => ({
                                  ...prev,
                                  [idx]: {
                                    label: prev[idx]?.label ?? "",
                                    labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" },
                                    url: prev[idx]?.url ?? "",
                                    style: e.target.value === "secondary" ? "secondary" : "primary",
                                    bgColor: prev[idx]?.bgColor ?? "#2563EB",
                                    textColor: prev[idx]?.textColor ?? "#FFFFFF",
                                  },
                                }))
                              }
                              className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                            >
                              <option value="primary">Primario</option>
                              <option value="secondary">Secundario</option>
                            </select>
                            <input
                              value={resourceButtonDrafts[idx]?.url ?? ""}
                              onChange={(e) =>
                                setResourceButtonDrafts((prev) => ({
                                  ...prev,
                                  [idx]: {
                                    label: prev[idx]?.label ?? "",
                                    labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" },
                                    url: e.target.value,
                                    style: prev[idx]?.style ?? "primary",
                                    bgColor: prev[idx]?.bgColor ?? "#2563EB",
                                    textColor: prev[idx]?.textColor ?? "#FFFFFF",
                                  },
                                }))
                              }
                              className="h-9 rounded-xl border border-slate-200 px-3 text-sm md:col-span-1"
                              placeholder="URL destino (afiliado u otro)"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const draft = resourceButtonDrafts[idx] ?? {
                                  label: "",
                                  labelI18n: { es: "" },
                                  url: "",
                                  style: "primary" as const,
                                  bgColor: "#2563EB",
                                  textColor: "#FFFFFF",
                                };
                                const translatedLabel = firstNonEmptyI18n(draft.labelI18n, draft.label);
                                if (!translatedLabel.trim() || !draft.url.trim()) return;
                                if ((card.buttons ?? []).length >= 2) return;
                                setPPrestacionResources((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          buttons: [
                                            ...(it.buttons ?? []),
                                            {
                                              label: translatedLabel.trim(),
                                              labelI18n: setLangText(draft.label, draft.labelI18n, pLang, translatedLabel.trim()),
                                              url: draft.url.trim(),
                                              style: draft.style,
                                              bgColor: draft.bgColor,
                                              textColor: draft.textColor,
                                            },
                                          ],
                                        }
                                      : it,
                                  ),
                                );
                                setResourceButtonDrafts((prev) => ({
                                  ...prev,
                                  [idx]: { label: "", labelI18n: { es: "" }, url: "", style: "primary", bgColor: "#2563EB", textColor: "#FFFFFF" },
                                }));
                              }}
                              className="h-9 rounded-lg border border-slate-200 text-sm"
                            >
                              +
                            </button>
                          </div>

                          <div className="mt-2 grid gap-2 md:grid-cols-2">
                            <div className="grid gap-1">
                              <label className="text-[11px] text-slate-500">Color botón</label>
                              <input
                                type="color"
                                value={resourceButtonDrafts[idx]?.bgColor ?? "#2563EB"}
                                onChange={(e) =>
                                  setResourceButtonDrafts((prev) => ({
                                    ...prev,
                                    [idx]: {
                                      label: prev[idx]?.label ?? "",
                                      labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" },
                                      url: prev[idx]?.url ?? "",
                                      style: prev[idx]?.style ?? "primary",
                                      bgColor: e.target.value,
                                      textColor: prev[idx]?.textColor ?? "#FFFFFF",
                                    },
                                  }))
                                }
                                className="h-9 w-12 rounded border border-slate-200"
                              />
                            </div>
                            <div className="grid gap-1">
                              <label className="text-[11px] text-slate-500">Color texto</label>
                              <input
                                type="color"
                                value={resourceButtonDrafts[idx]?.textColor ?? "#FFFFFF"}
                                onChange={(e) =>
                                  setResourceButtonDrafts((prev) => ({
                                    ...prev,
                                    [idx]: {
                                      label: prev[idx]?.label ?? "",
                                      labelI18n: prev[idx]?.labelI18n ?? { es: prev[idx]?.label ?? "" },
                                      url: prev[idx]?.url ?? "",
                                      style: prev[idx]?.style ?? "primary",
                                      bgColor: prev[idx]?.bgColor ?? "#2563EB",
                                      textColor: e.target.value,
                                    },
                                  }))
                                }
                                className="h-9 w-12 rounded border border-slate-200"
                              />
                            </div>
                          </div>

                          {(card.buttons ?? []).length ? (
                            <>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {card.buttons.map((btn, btnIdx) => (
                                  <span
                                    key={`${getLangEditValue(btn.labelI18n, pLang)}-${btnIdx}`}
                                    className="rounded-lg px-2 py-1 text-xs shadow-sm"
                                    style={{
                                      backgroundColor: btn.bgColor || (btn.style === "secondary" ? "#FFFFFF" : "#2563EB"),
                                      color: btn.textColor || (btn.style === "secondary" ? "#1D4ED8" : "#FFFFFF"),
                                      border: btn.style === "secondary" ? "1px solid #C7D2FE" : "1px solid transparent",
                                    }}
                                  >
                                    {getLangEditValue(btn.labelI18n, pLang)}
                                    <button
                                      type="button"
                                      aria-label="Quitar botón"
                                      className="ml-2 inline-flex align-middle"
                                      onClick={() =>
                                        setPPrestacionResources((prev) =>
                                          prev.map((it, i) => (i === idx ? { ...it, buttons: (it.buttons ?? []).filter((_, j) => j !== btnIdx) } : it)),
                                        )
                                      }
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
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
                                                ? { ...b, label: pLang === "es" ? e.target.value : b.label, labelI18n: setLangText(b.label, b.labelI18n, pLang, e.target.value) }
                                                : b,
                                            ),
                                          };
                                        }),
                                      )
                                    }
                                    className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                                    placeholder={`Texto del botón #${btnIdx + 1} (${pLang.toUpperCase()})`}
                                  />
                                ))}
                              </div>
                            </>
                          ) : null}

                          {card.colorNoteTitle || card.colorNoteText ? (
                            <div className="mt-3 grid gap-2">
                              <input
                                value={getLangEditValue(card.colorNoteTitleI18n, pLang)}
                                onChange={(e) =>
                                  setPPrestacionResources((prev) =>
                                    prev.map((it, i) =>
                                      i === idx
                                        ? {
                                            ...it,
                                            colorNoteTitle: pLang === "es" ? e.target.value : it.colorNoteTitle,
                                            colorNoteTitleI18n: setLangText(it.colorNoteTitle ?? "", it.colorNoteTitleI18n, pLang, e.target.value),
                                          }
                                        : it,
                                    ),
                                  )
                                }
                                className="h-9 rounded-xl border border-slate-200 px-3 text-sm"
                                placeholder="Título del bloque de color"
                              />
                              <RichTextEditor
                                value={getLangEditValue(card.colorNoteTextI18n, pLang)}
                                onChange={(next) =>
                                  setPPrestacionResources((prev) =>
                                    prev.map((it, i) =>
                                      i === idx
                                        ? {
                                            ...it,
                                            colorNoteText: pLang === "es" ? next : it.colorNoteText,
                                            colorNoteTextI18n: setLangText(it.colorNoteText ?? "", it.colorNoteTextI18n, pLang, next),
                                          }
                                        : it,
                                    ),
                                  )
                                }
                                placeholder="Texto del bloque de color"
                                minHeightClassName="min-h-[70px]"
                              />
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <input
                                  type="color"
                                  value={card.colorNoteBgColor ?? "#EEF2FF"}
                                  onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => (i === idx ? { ...it, colorNoteBgColor: e.target.value } : it)))}
                                  className="h-9 w-12 rounded border border-slate-200"
                                />
                                <input
                                  type="color"
                                  value={card.colorNoteTextColor ?? "#1E3A8A"}
                                  onChange={(e) => setPPrestacionResources((prev) => prev.map((it, i) => (i === idx ? { ...it, colorNoteTextColor: e.target.value } : it)))}
                                  className="h-9 w-12 rounded border border-slate-200"
                                />
                              </div>
                            </div>
                          ) : null}
                          <button
                            type="button"
                            onClick={() =>
                              setPPrestacionResources((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        colorNoteTitle: it.colorNoteTitle || "Título",
                                        colorNoteText: it.colorNoteText || "Texto destacado",
                                        colorNoteBgColor: it.colorNoteBgColor || "#EEF2FF",
                                        colorNoteTextColor: it.colorNoteTextColor || "#1E3A8A",
                                      }
                                    : it,
                                ),
                              )
                            }
                            className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
                          >
                            Agregar bloque de texto con color a esta tarjeta
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPPrestacionResources((prev) => [...prev, createEmptyPrestacionResource()])}
                      className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700"
                    >
                      + Agregar tarjeta de recurso
                    </button>
                  </div>

                  {/* Pasos de uso */}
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
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>Paso {idx + 1}</span>
                            <button
                              type="button"
                              aria-label="Eliminar paso"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                              onClick={() =>
                                setPPrestacionSteps((prev) => (prev.length <= 1 ? [createEmptyPrestacionStep()] : prev.filter((_, i) => i !== idx)))
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <input
                            value={getLangEditValue(step.titleI18n, pLang)}
                            onChange={(e) =>
                              setPPrestacionSteps((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, title: pLang === "es" ? e.target.value : it.title, titleI18n: setLangText(it.title, it.titleI18n, pLang, e.target.value) } : it,
                                ),
                              )
                            }
                            className="h-10 rounded-xl border border-slate-200 px-3"
                            placeholder="Título del paso"
                          />
                          <RichTextEditor
                            value={getLangEditValue(step.subtitleI18n, pLang)}
                            onChange={(next) =>
                              setPPrestacionSteps((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, subtitle: pLang === "es" ? next : it.subtitle, subtitleI18n: setLangText(it.subtitle, it.subtitleI18n, pLang, next) } : it,
                                ),
                              )
                            }
                            placeholder="Descripción del paso..."
                            minHeightClassName="min-h-[70px]"
                          />
                          <input
                            value={getLangMediaValue(step.imageI18n, pLang, step.image ?? "")}
                            onChange={(e) =>
                              setPPrestacionSteps((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, image: pLang === "es" ? e.target.value : it.image, imageI18n: setLangText(it.image ?? "", it.imageI18n, pLang, e.target.value) } : it,
                                ),
                              )
                            }
                            className="h-10 rounded-xl border border-slate-200 px-3"
                            placeholder="Imagen URL (opcional)"
                          />
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              void uploadPublicationImage(file)
                                .then((asset) => {
                                  setPPrestacionSteps((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, image: pLang === "es" ? asset.url : it.image, imageI18n: setLangText(it.image ?? "", it.imageI18n, pLang, asset.url) } : it,
                                    ),
                                  );
                                })
                                .catch(() => null);
                            }}
                            className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPPrestacionSteps((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, image: "", imageI18n: setLangText("", it.imageI18n, pLang, "") } : it)),
                              )
                            }
                            className="h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600"
                          >
                            Quitar imagen
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPPrestacionSteps((prev) => [...prev, createEmptyPrestacionStep()])}
                      className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700"
                    >
                      + Agregar paso
                    </button>
                  </div>

                  {/* FAQs */}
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
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>Q{idx + 1}</span>
                            <button
                              type="button"
                              aria-label="Eliminar pregunta"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                              onClick={() =>
                                setPPrestacionFaqs((prev) => (prev.length <= 1 ? [createEmptyPrestacionFaq()] : prev.filter((_, i) => i !== idx)))
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <input
                            value={getLangEditValue(faq.questionI18n, pLang)}
                            onChange={(e) =>
                              setPPrestacionFaqs((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, question: pLang === "es" ? e.target.value : it.question, questionI18n: setLangText(it.question, it.questionI18n, pLang, e.target.value) } : it,
                                ),
                              )
                            }
                            className="h-10 rounded-xl border border-slate-200 px-3"
                            placeholder="Pregunta frecuente..."
                          />
                          <RichTextEditor
                            value={getLangEditValue(faq.answerI18n, pLang)}
                            onChange={(next) =>
                              setPPrestacionFaqs((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, answer: pLang === "es" ? next : it.answer, answerI18n: setLangText(it.answer, it.answerI18n, pLang, next) } : it,
                                ),
                              )
                            }
                            placeholder="Respuesta..."
                            minHeightClassName="min-h-[80px]"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPPrestacionFaqs((prev) => [...prev, createEmptyPrestacionFaq()])}
                      className="mt-3 w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-700"
                    >
                      + Agregar pregunta frecuente
                    </button>
                  </div>

                  {/* También te puede interesar */}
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
                          .filter((pub) => String(pub.title ?? "").toLowerCase().includes(pPrestacionRelatedSearch.toLowerCase().trim()))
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
                              <button
                                type="button"
                                aria-label="Quitar publicación relacionada"
                                className="ml-2 inline-flex align-middle text-red-500"
                                onClick={() => setPPrestacionRelatedIds((prev) => prev.filter((entry) => entry !== id))}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              <div
                className={
                  embeddedInModal
                    ? "sticky bottom-0 z-20 -mx-4 mt-2 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 px-4 py-3.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur sm:-mx-6 sm:px-6"
                    : "flex flex-wrap items-center gap-3"
                }
              >
                {activeDraftQueueIndex !== null ? (
                  <>
                    <button
                      type="button"
                      onClick={() => { void handleSaveCurrentDraftBackToQueue(); }}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-amber-400 bg-amber-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-700"
                      title="Guardar las ediciones en este borrador de la lista escrapeada"
                    >
                      <span>💾 Guardar publicación en lista</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDraftQueueIndex(null);
                        setEditingId(null);
                        onCloseEditorForm();
                        onSetAiModalOpen(true);
                      }}
                      className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                    >
                      <span>← Volver a la lista</span>
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => { void createPublication(); }}
                  className="h-11 cursor-pointer rounded-xl bg-[#00A9C6] px-6 text-sm font-semibold text-white hover:bg-[#0095AE] disabled:cursor-not-allowed disabled:opacity-70"
                  disabled={savingPublication}
                >
                  {savingPublication
                    ? translatingAll
                      ? "Traduciendo y guardando..."
                      : "Guardando..."
                    : editingId
                      ? "Guardar cambios"
                      : activeDraftQueueIndex !== null
                        ? "Publicar directamente en la web"
                        : "Crear publicación"}
                </button>
                <button
                  type="button"
                  disabled={translatingAll || translatingField === "all" || savingPublication}
                  onClick={() => { void handleTranslateAllFields(); }}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-cyan-300 bg-cyan-50 px-5 text-sm font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50"
                >
                  {translatingAll || translatingField === "all" ? (
                    <RotateCw className="h-4 w-4 animate-spin text-cyan-600" />
                  ) : (
                    <Languages className="h-4 w-4 text-cyan-600" />
                  )}
                  {translatingAll || translatingField === "all" ? "Traduciendo todo..." : "🌐 Traducir todo a multilenguaje (EN, PT, IT)"}
                </button>
                {editingId ? (
                  <button
                    type="button"
                    disabled={savingPublication}
                    onClick={cancelEdit}
                    className="h-11 cursor-pointer rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {embeddedInModal ? "Volver a la ficha" : "Cancelar edición"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingPublication}
                    onClick={() => {
                      setActiveDraftQueueIndex(null);
                      setEditingId(null);
                      onCloseEditorForm();
                      if (isNewPublicationPage) {
                        router.push(`${basePath}?section=publicaciones`);
                      }
                      scrollToTop();
                    }}
                    className="h-11 cursor-pointer rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cerrar
                  </button>
                )}
                {saveMessage ? <span className="text-sm font-medium text-emerald-600">{saveMessage}</span> : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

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
          previousBlocks:
            typeof aiRefineState.blockIndex === "number"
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

      {!embeddedInModal ? (
        <AiScraperModal
          isOpen={aiModalOpen}
          onClose={() => onSetAiModalOpen(false)}
          onSelectDraftToEdit={applyAiDraftToForm}
          onApproveDirectly={handleApproveAiDraftDirectly}
          categories={categories}
          filterGroups={filterGroups}
          existingPublications={publications}
        />
      ) : null}
    </>
  );
}

