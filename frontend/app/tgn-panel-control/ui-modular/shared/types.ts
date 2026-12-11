import { type I18nRecord } from "@/app/lib/i18nContent";

export type AdminSection =
  | "panel"
  | "usuarios"
  | "categorias"
  | "publicaciones"
  | "feedback"
  | "como-funciona"
  | "configuracion"
  | "contacto";

export const LANGS = ["es", "en", "pt", "it"] as const;
export const IMAGE_FILE_ACCEPT =
  "image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif,image/avif,image/bmp,image/tiff,image/heic,image/heif";
export const PUBLICATIONS_PER_PAGE = 15;
export const HOME_HOW_TAG = "home-how-it-works";
export const MONTHS_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export type Lang = (typeof LANGS)[number];

export type Category = {
  id: string;
  updatedAt?: string;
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

export type FilterOption = {
  id: string;
  groupId: string;
  value: string;
  label: string;
  labelI18n?: I18nRecord | null;
  parentId?: string | null;
  order?: number | null;
};

export type FilterGroup = {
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

export type PublicationFilterOption = {
  filterOptionId: string;
  filterOption: FilterOption;
};

export type ReportItem = {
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

export type PromoCodeItem = {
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

export type FeaturedPlanPriceItem = {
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

export type DlocalSubscriptionPlanItem = {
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

export type TravelServicePaymentItem = {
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

export type DashboardServiceHistory = {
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

export type DashboardPublicationHistory = {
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

export type DashboardPassportSelection = {
  id: string;
  country: string;
  source?: string;
  createdAt?: string;
};

export type DashboardDestinationSearch = {
  id: string;
  passportCountry?: string;
  destinationCountry: string;
  category?: string;
  source?: string;
  createdAt?: string;
};

export type Publication = {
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
  updatedAt?: string;
  adminListSummary?: boolean;
  availableLanguages?: string[];
  missingTranslations?: boolean;
};

export type LocationInput = { country: string; city: string; mapUrl: string };
export type SocialLinkDetail = { kind: string; label: string; labelI18n?: I18nRecord; url: string };
export type ExtraPrice = { currency: string; amount: string };
export type ExtraDescription = {
  title: string;
  body: string;
  titleI18n: I18nRecord;
  bodyI18n: I18nRecord;
  lang: Lang;
  visibleInCard?: boolean;
  prompt?: string;
};

export type PrestacionButton = {
  label: string;
  labelI18n?: I18nRecord;
  url: string;
  style: "primary" | "secondary";
  bgColor?: string;
  textColor?: string;
};

export type PrestacionResource = {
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

export type PrestacionStep = {
  title: string;
  titleI18n?: I18nRecord;
  subtitle: string;
  subtitleI18n?: I18nRecord;
  image?: string;
  imageI18n?: I18nRecord;
  prestationRef: string;
};

export type PrestacionFaq = {
  question: string;
  questionI18n?: I18nRecord;
  answer: string;
  answerI18n?: I18nRecord;
  prestationRef: string;
};

export type PrestacionColorBlock = {
  title: string;
  text: string;
  bgColor: string;
  textColor: string;
  prestationRef: string;
};

export type PrestacionHeroInfoBlock = {
  title: string;
  titleI18n?: I18nRecord;
  text: string;
  textI18n?: I18nRecord;
  bgColor: string;
  textColor: string;
};

export type TravelService = {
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

export type BlockCategoryDraft = {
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

export type FilterOptionDraft = {
  lang: Lang;
  labelI18n: I18nRecord;
  value: string;
  parentId: string;
  order: string;
};

export const defaultFilterOptionDraft: FilterOptionDraft = {
  lang: "es",
  labelI18n: { es: "" },
  value: "",
  parentId: "",
  order: "10",
};

export type ChartPeriod = "days" | "weeks" | "months" | "years";
export type ChartMode = "bar" | "line";
export type ChartPoint = { label: string; a: number; b?: number };
export type EditorSectionTone = "sky" | "indigo" | "emerald" | "amber" | "slate";
export type OferenteDestinationMode = "all" | "some";

export type ConfirmDeleteModalState = {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => Promise<void> | void;
  isLoading?: boolean;
};

export type AdminResourceKey =
  | "categories"
  | "filters"
  | "publications"
  | "travelServices"
  | "reports"
  | "oferenteDestinations"
  | "dashboardHistory"
  | "promoCodes"
  | "featuredPlanPrices"
  | "dlocalSubscriptionPlans"
  | "travelServicePayments"
  | "countries";

export const createEmptyPrestacionResource = (): PrestacionResource => ({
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

export const createEmptyPrestacionStep = (): PrestacionStep => ({
  title: "",
  titleI18n: { es: "" },
  subtitle: "",
  subtitleI18n: { es: "" },
  image: "",
  imageI18n: { es: "" },
  prestationRef: "",
});

export const createEmptyPrestacionFaq = (): PrestacionFaq => ({
  question: "",
  questionI18n: { es: "" },
  answer: "",
  answerI18n: { es: "" },
  prestationRef: "",
});

export const createEmptyPrestacionColorBlock = (): PrestacionColorBlock => ({
  title: "",
  text: "",
  bgColor: "#EEF2FF",
  textColor: "#312E81",
  prestationRef: "",
});

export const createEmptyPrestacionHeroInfoBlock = (): PrestacionHeroInfoBlock => ({
  title: "",
  titleI18n: { es: "" },
  text: "",
  textI18n: { es: "" },
  bgColor: "#DBEAFE",
  textColor: "#1E3A8A",
});
