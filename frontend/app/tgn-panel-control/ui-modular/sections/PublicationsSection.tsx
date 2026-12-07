"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ChevronDown, Languages, RotateCw, Sparkles } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText } from "@/app/lib/i18nContent";
import { formatPublicationCode } from "@/app/lib/publicationCode";
import {
  ensurePublicationTranslations,
  isPublicationMissingTranslations,
  type TranslatablePublicationFields,
} from "@/app/lib/publicationTranslationHelper";
import { api, fetchFullPublication } from "../shared/api";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import { CountryFlagIcon, StatsChartCard } from "../shared/StatsChartCard";
import {
  isActivePublicationLifecycle,
  isFeaturedPublication,
  isFeedbackReport,
  isHomeHowPublication,
  isItemExpiredNow,
  isOfferPublication,
  isPaidPublication,
  isPartnerPublication,
  isPrestacionRecord,
  isPublicationLinkedReviewRequest,
  isReviewableTravelService,
  normalizeVisibleText,
  parseTravelServiceExtra,
  providerRequestKindDisplayLabel,
  publicationLanguages,
  publicationTypeColors,
  publicationTypeLabel,
  readPublicationAnalytics,
  seriesFromDates,
  statusLabel,
  toDates,
  travelServiceActivityTime,
} from "../shared/helpers";
import { PUBLICATIONS_PER_PAGE, type Publication, type TravelService } from "../shared/types";

const PublicationEditor = dynamic(() => import("./PublicationEditor"), {
  ssr: false,
  loading: () => (
    <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
      Cargando editor de publicación...
    </div>
  ),
});

const PublicationInspectEditModal = dynamic(() => import("./PublicationInspectEditModal"), {
  ssr: false,
});

export type PublicationsSectionProps = {
  isNewPublicationPage?: boolean;
};

export default function PublicationsSection({ isNewPublicationPage = false }: PublicationsSectionProps) {
  const router = useRouter();
  const { locale } = useTranslation();
  const {
    basePath,
    categories,
    publications,
    setPublications,
    travelServices,
    reports,
    isResourceFailed,
    setConfirmDeleteModal,
    refreshResources,
  } = useAdminData();

  useRequireAdminResources(["categories", "filters", "publications", "travelServices", "reports"]);

  const [showPublicationEditor, setShowPublicationEditor] = useState(isNewPublicationPage);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"new" | "edit" | "copy">("new");
  const [editorInitialPub, setEditorInitialPub] = useState<Publication | null>(null);
  const [editorSessionKey, setEditorSessionKey] = useState(0);
  const [inspectModalPub, setInspectModalPub] = useState<Publication | null>(null);
  const [inspectModalMode, setInspectModalMode] = useState<"view" | "edit">("view");
  const [inspectModalSessionKey, setInspectModalSessionKey] = useState(0);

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
  const [loadingPublicationId, setLoadingPublicationId] = useState<string | null>(null);
  const [publicationCurrentPage, setPublicationCurrentPage] = useState<number>(1);
  const [updatingStatusPubId, setUpdatingStatusPubId] = useState<string | null>(null);
  const [expandedReports, setExpandedReports] = useState<Record<string, boolean>>({});
  const [saveMessage, setSaveMessage] = useState("");
  const publicationsTopRef = useRef<HTMLElement | null>(null);
  const publicationsListContainerRef = useRef<HTMLDivElement | null>(null);

  // Sync persisted filters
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
            setPublicationStatusFilter(parsed.status as any);
          }
          if (typeof parsed.type === "string" && validType.includes(parsed.type)) {
            setPublicationTypeFilter(parsed.type as any);
          }
          if (typeof parsed.feature === "string" && validFeature.includes(parsed.feature)) {
            setPublicationFeatureFilter(parsed.feature as any);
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
    } catch { }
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
        }),
      );
    } catch { }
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
    if (isNewPublicationPage) return;
    const message = sessionStorage.getItem("publicationSaved");
    if (message) {
      setSaveMessage(message);
      sessionStorage.removeItem("publicationSaved");
    }
  }, [isNewPublicationPage]);

  // --- Derived metrics & charts ---
  const offerPublications = useMemo(() => publications.filter((item) => isOfferPublication(item)), [publications]);
  const prestacionPublications = useMemo(() => publications.filter((item) => isPrestacionRecord(item)), [publications]);
  const activePublications = useMemo(
    () => offerPublications.filter((item) => isActivePublicationLifecycle(item.status) && !isItemExpiredNow(item)),
    [offerPublications],
  );
  const paidPublications = useMemo(() => offerPublications.filter((item) => isPaidPublication(item)), [offerPublications]);
  const freePublications = offerPublications.length - paidPublications.length;

  const publicationsData = useMemo(
    () =>
      seriesFromDates(
        toDates(offerPublications.filter((item) => isPaidPublication(item)).map((item) => item.createdAt)),
        toDates(offerPublications.filter((item) => !isPaidPublication(item)).map((item) => item.createdAt)),
      ),
    [offerPublications],
  );

  const complaintReports = useMemo(() => reports.filter((item) => !isFeedbackReport(item)), [reports]);
  const reportsData = useMemo(() => seriesFromDates(toDates(complaintReports.map((item) => item.createdAt))), [complaintReports]);

  const categoryTaxonomyTypeByLabel = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => {
      if (c.description) map.set(c.description, c.taxonomyType);
    });
    return map;
  }, [categories]);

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

  const availablePublicationCountries = useMemo(() => {
    const counts = new Map<string, number>();
    offerPublications.forEach((p) => {
      const c = String(p.country ?? "").trim();
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => a.country.localeCompare(b.country, "es", { sensitivity: "base" }));
  }, [offerPublications]);

  const primaryCategories = useMemo(() => {
    const seen = new Set<string>();
    return categories.filter((c) => {
      const desc = String(c.description || "").trim();
      if (!desc || seen.has(desc.toLowerCase())) return false;
      if (Boolean(c.isPrimaryCategory || c.visibleInCard)) {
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

  const getCategoryPubCount = useCallback(
    (catName: string) => {
      const target = catName.toLowerCase().trim();
      return offerPublications.filter((p) => {
        if (String(p.category ?? "").trim().toLowerCase() === target) return true;
        if (String(p.subcategory ?? "").trim().toLowerCase() === target) return true;
        if (Array.isArray(p.filterOptions)) {
          if (
            p.filterOptions.some(
              (fo: any) =>
                String(fo?.filterOption?.label ?? "").trim().toLowerCase() === target ||
                String(fo?.filterOption?.value ?? "").trim().toLowerCase() === target,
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
    },
    [offerPublications],
  );

  const baseFilteredByCountry = useMemo(() => {
    return offerPublications.filter((p) => {
      if (publicationCountryFilter === "todos") return true;
      const itemCountry = String(p.country ?? "").trim().toLowerCase();
      const targetCountry = publicationCountryFilter.toLowerCase().trim();
      if (itemCountry === targetCountry) return true;
      const hqs = Array.isArray((p.fields as any)?.headquarterLocations) ? (p.fields as any).headquarterLocations : [];
      return hqs.some((hq: any) => String(hq.country ?? "").trim().toLowerCase() === targetCountry);
    });
  }, [offerPublications, publicationCountryFilter]);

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
          itemCountry === targetCountry || hqs.some((hq: any) => String(hq.country ?? "").trim().toLowerCase() === targetCountry);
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
                String(fo?.filterOption?.value ?? "").trim().toLowerCase() === targetCat,
            )) ||
          (item.fields &&
            typeof item.fields === "object" &&
            (String((item.fields as any).category ?? "").trim().toLowerCase() === targetCat ||
              String((item.fields as any).subcategory ?? "").trim().toLowerCase() === targetCat));
        if (!matchesCategory) return;
      }
      if (isPrestacionRecord(item)) prest++;
      else pub++;
    });
    return { all: pub, pub, prest };
  }, [publications, publicationCountryFilter, publicationCategoryFilter]);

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
      const expired = isItemExpiredNow(item);
      if (expired) counts.expired += 1;
      if (st === "active" && !expired) counts.active += 1;
      else if (st === "draft") counts.draft += 1;
      else if (st === "paused") counts.paused += 1;
      else if (st === "hidden") counts.hidden += 1;
    });
    return counts;
  }, [publications, publicationTypeFilter]);

  const filteredPublications = useMemo(() => {
    return publications
      .filter((item) => {
        if (isHomeHowPublication(item)) return false;
        const itemStatus = String(item.status ?? "").toLowerCase().trim();
        const itemExpired = isItemExpiredNow(item);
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
        const matchesSearch =
          !query ||
          [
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

        const matchesType = publicationTypeFilter === "prestacion" ? isPrestacionRecord(item) : !isPrestacionRecord(item);

        const isFeatured = isFeaturedPublication(item);
        const isPartner = isPartnerPublication(item);
        const matchesFeature =
          publicationFeatureFilter === "todas" ||
          (publicationFeatureFilter === "destacadas" && isFeatured) ||
          (publicationFeatureFilter === "partner" && isPartner);

        const itemCountry = String(item.country ?? "").trim().toLowerCase();
        const targetCountry = publicationCountryFilter.toLowerCase().trim();
        const matchesCountry =
          publicationCountryFilter === "todos" ||
          itemCountry === targetCountry ||
          (Array.isArray((item.fields as any)?.headquarterLocations) &&
            (item.fields as any).headquarterLocations.some((hq: any) => String(hq.country ?? "").trim().toLowerCase() === targetCountry));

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
                  String(fo?.filterOption?.value ?? "").trim().toLowerCase() === targetCat,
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
  }, [
    publications,
    publicationStatusFilter,
    publicationSearch,
    publicationTypeFilter,
    publicationFeatureFilter,
    publicationCountryFilter,
    publicationCategoryFilter,
  ]);

  const totalPublicationPages = Math.max(1, Math.ceil(filteredPublications.length / PUBLICATIONS_PER_PAGE));
  const safePublicationPage = Math.min(Math.max(1, publicationCurrentPage), totalPublicationPages);
  const paginatedPublications = filteredPublications.slice(
    (safePublicationPage - 1) * PUBLICATIONS_PER_PAGE,
    safePublicationPage * PUBLICATIONS_PER_PAGE,
  );

  const filteredReports = useMemo(() => {
    const query = publicationSearch.toLowerCase().trim();
    if (!query) return complaintReports;
    return complaintReports.filter((item) => {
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
  }, [complaintReports, publicationSearch, publicationsById]);

  // --- Actions ---
  const openNewPublicationEditor = () => {
    router.push(`${basePath}/publicaciones/nueva`);
  };

  async function openEditPublication(pub: Publication) {
    if (loadingPublicationId === pub.id) return;
    try {
      let fullPub = pub;
      if (pub.adminListSummary) {
        setLoadingPublicationId(pub.id);
        fullPub = await fetchFullPublication(pub);
      }
      setInspectModalPub(fullPub);
      setInspectModalMode("view");
      setInspectModalSessionKey((k) => k + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo abrir la publicación para editar.");
    } finally {
      setLoadingPublicationId((current) => (current === pub.id ? null : current));
    }
  }

  async function openCopyPublication(pub: Publication) {
    if (loadingPublicationId === pub.id) return;
    try {
      let fullPub = pub;
      if (pub.adminListSummary) {
        setLoadingPublicationId(pub.id);
        fullPub = await fetchFullPublication(pub);
      }
      setEditorInitialPub(fullPub);
      setEditorMode("copy");
      setEditorSessionKey((k) => k + 1);
      setShowPublicationEditor(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo copiar la publicación.");
    } finally {
      setLoadingPublicationId((current) => (current === pub.id ? null : current));
    }
  }

  async function deletePublication(id: string) {
    const publication = publications.find((item) => item.id === id);
    const label = publication?.primaryGroupKey === "prestacion" ? "prestación" : "publicación";
    const title = publication?.title ? `"${publication.title}"` : `esta ${label}`;
    setConfirmDeleteModal({
      isOpen: true,
      title: `Eliminar ${label}`,
      message: `¿Seguro que querés eliminar la ${label} ${title}? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        await api(`/api/admin/publications?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        setPublications((prev) => prev.filter((p) => p.id !== id));
        await refreshResources(["publications", "dashboardHistory"]);
      },
    });
  }

  async function updatePublicationStatus(
    id: string,
    status: "active" | "draft" | "paused" | "hidden" | "rejected" | "needs_info",
  ) {
    if (updatingStatusPubId === id) return;
    setUpdatingStatusPubId(id);
    const previousStatus = publications.find((item) => item.id === id)?.status;
    setPublications((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
    try {
      const res = await api<{ ok?: boolean; error?: string }>("/api/admin/publications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, expectedUpdatedAt: publications.find(item=>item.id===id)?.updatedAt }),
      });
      if (res && res.ok === false) {
        throw new Error(res.error || "No se pudo actualizar el estado.");
      }
      await refreshResources(["publications", "dashboardHistory"]);
      toast.success(`Estado actualizado a ${statusLabel(status)}.`);
    } catch (error) {
      if (previousStatus) {
        setPublications((prev) => prev.map((item) => (item.id === id ? { ...item, status: previousStatus } : item)));
      }
      const errMsg = error instanceof Error ? error.message : "No se pudo actualizar el estado.";
      setSaveMessage(errMsg);
      toast.error(errMsg);
    } finally {
      setUpdatingStatusPubId(null);
    }
  }

  const updateTravelServiceStatus = async (id: string, status: "aprobado" | "rechazado" | "falta info" | "pendiente") => {
    const currentService = travelServices.find((service) => service.id === id);
    const currentExtra = currentService ? parseTravelServiceExtra(currentService) : {};
    const isLinkedPublicationReview = isPublicationLinkedReviewRequest(currentExtra);
    const needsReason = status === "rechazado" || status === "falta info";
    const reason = needsReason ? window.prompt(`Ingresá el motivo visible para "${status}":`, "") ?? "" : "";
    if (needsReason && !reason.trim()) {
      window.alert("El motivo es obligatorio para marcar la solicitud como Rechazado o Falta info.");
      return;
    }

    const statusPayload = status === "rechazado" ? "rejected" : status === "falta info" ? "needs_info" : status;
    await api<{ ok: boolean }>("/api/travel-services", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status: statusPayload, reason: reason.trim() }),
    });
    await refreshResources(["travelServices", "publications", "dashboardHistory"]);
    if (status === "aprobado" && isLinkedPublicationReview) {
      const requestKind = String(currentExtra.requestKind ?? "").trim().toLowerCase();
      const isRenewal = requestKind === "renew_free" || requestKind === "renew_featured_120d" || requestKind === "renew_featured_monthly";
      window.alert(
        isRenewal
          ? "Solicitud aprobada. La publicacion vinculada fue renovada y ya tiene nueva fecha de vencimiento."
          : "Solicitud aprobada. La publicacion vinculada quedo en Borrador para que la revises, ajustes y la guardes como Activo cuando este lista.",
      );
    }
  };

  const handleTranslateSinglePublication = useCallback(
    async (pub: Publication) => {
      if (translatingPubId) return;
      setTranslatingPubId(pub.id);
      try {
        const fullPub = await fetchFullPublication(pub);
        const fieldsToTranslate: TranslatablePublicationFields = {
          title: fullPub.title,
          titleI18n: fullPub.titleI18n as any,
          description: fullPub.description,
          descriptionI18n: fullPub.descriptionI18n as any,
          category: fullPub.category,
          categoryI18n: fullPub.categoryI18n as any,
          subcategory: fullPub.subcategory,
          subcategoryI18n: fullPub.subcategoryI18n as any,
          publisherName: fullPub.publisherName,
          providerInfoI18n: (fullPub.fields as any)?.providerInfoI18n,
          extraDescriptions: (fullPub.fields as any)?.extraDescriptions,
          socialLinksDetailed: (fullPub.fields as any)?.socialLinksDetailed,
        };

        const translated = await ensurePublicationTranslations(fieldsToTranslate, { force: true });

        const res = await api<{ ok?: boolean; error?: string }>("/api/admin/publications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: fullPub.id,
            expectedUpdatedAt: fullPub.updatedAt,
            titleI18n: translated.titleI18n,
            descriptionI18n: translated.descriptionI18n,
            categoryI18n: translated.categoryI18n,
            subcategoryI18n: translated.subcategoryI18n,
            fields: {
              providerInfoI18n: translated.providerInfoI18n,
              extraDescriptions: translated.extraDescriptions,
              socialLinksDetailed: translated.socialLinksDetailed,
            },
            languages: ["es", "en", "pt", "it"],
          }),
        });

        if (res?.ok) {
          const nextMissing = isPublicationMissingTranslations({ ...fieldsToTranslate, ...translated });
          const nextAvailableLangs = Array.from(
            new Set([
              ...Object.entries((translated.titleI18n ?? {}) as Record<string, string>)
                .filter(([, v]) => String(v ?? "").trim())
                .map(([k]) => k.toUpperCase()),
              ...Object.entries((translated.descriptionI18n ?? {}) as Record<string, string>)
                .filter(([, v]) => String(v ?? "").trim())
                .map(([k]) => k.toUpperCase()),
              ...(fullPub.contentLanguage ? [String(fullPub.contentLanguage).toUpperCase()] : []),
            ]),
          );
          setPublications((prev) =>
            prev.map((item) => {
              if (item.id !== fullPub.id) return item;
              if (item.adminListSummary) {
                return {
                  ...item,
                  titleI18n: translated.titleI18n as Record<string, string>,
                  categoryI18n: translated.categoryI18n as Record<string, string>,
                  subcategoryI18n: translated.subcategoryI18n as Record<string, string>,
                  languages: ["es", "en", "pt", "it"] as any,
                  availableLanguages: nextAvailableLangs.length ? nextAvailableLangs : ["ES", "EN", "PT", "IT"],
                  missingTranslations: nextMissing || !["EN", "PT", "IT"].every((l) => nextAvailableLangs.includes(l)),
                };
              }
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
            }),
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
    },
    [translatingPubId, setPublications],
  );

  if (isResourceFailed("publications") || isResourceFailed("categories")) {
    return null;
  }

  const shouldMountEditor = showPublicationEditor || isNewPublicationPage || aiModalOpen;

  return (
    <section ref={publicationsTopRef} className="overflow-x-hidden rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
      {inspectModalPub ? (
        <PublicationInspectEditModal
          publication={inspectModalPub}
          mode={inspectModalMode}
          sessionKey={inspectModalSessionKey}
          onChangeMode={setInspectModalMode}
          onPublicationUpdated={(updatedPub) => setInspectModalPub(updatedPub)}
          onClose={() => setInspectModalPub(null)}
          onSaved={(msg) => {
            setSaveMessage(msg);
            window.setTimeout(() => setSaveMessage(""), 5500);
          }}
        />
      ) : null}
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

        {shouldMountEditor ? (
          <PublicationEditor
            isNewPublicationPage={isNewPublicationPage}
            showEditorForm={showPublicationEditor}
            aiModalOpen={aiModalOpen}
            initialPublication={editorInitialPub}
            initialMode={editorMode}
            sessionKey={editorSessionKey}
            scrollTargetRef={publicationsTopRef}
            onOpenEditorForm={() => setShowPublicationEditor(true)}
            onCloseEditorForm={() => setShowPublicationEditor(false)}
            onSetAiModalOpen={setAiModalOpen}
            onSaved={(msg) => {
              setSaveMessage(msg);
              setPublicationTab("publicaciones");
              setPublicationSearch("");
              window.setTimeout(() => setSaveMessage(""), 5500);
            }}
          />
        ) : null}

        {!isNewPublicationPage ? (
          <>
            {!showPublicationEditor && saveMessage && <p role="status" className="mt-3 text-emerald-700">{saveMessage}</p>}
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Total</p>
                <p className="mt-2 text-3xl font-bold text-slate-800">{offerPublications.length}</p>
                <p className="text-xs text-slate-500">
                  {activePublications.length} activas · {Math.max(offerPublications.length - activePublications.length, 0)} no activas
                  {prestacionPublications.length > 0 ? ` · +${prestacionPublications.length} prestaciones` : ""}
                </p>
              </div>
              <div className="rounded-2xl border border-violet-100 bg-violet-50 p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-widest text-violet-500">Pagas</p>
                <p className="mt-2 text-3xl font-bold text-violet-700">{paidPublications.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">Gratis</p>
                <p className="mt-2 text-3xl font-bold text-emerald-700">{freePublications}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
              <StatsChartCard title="Publicaciones: pagas vs gratis" labelA="Pagas" labelB="Gratis" colorA="#10b981" colorB="#a7f3d0" getData={publicationsData} />
              <StatsChartCard title="Denuncias por período" labelA="Denuncias" colorA="#f43f5e" getData={reportsData} single />
            </div>

            <div ref={publicationsListContainerRef} className="mt-8 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              {/* Tabs superiores */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
                  <button
                    type="button"
                    onClick={() => { setPublicationTab("publicaciones"); setPublicationCurrentPage(1); }}
                    className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition ${publicationTab === "publicaciones" ? "bg-white text-slate-800 shadow" : "text-slate-500 hover:text-slate-800"}`}
                  >
                    Publicaciones
                  </button>
                  <button
                    type="button"
                    onClick={() => setPublicationTab("denuncias")}
                    className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition ${publicationTab === "denuncias" ? "bg-white text-slate-800 shadow" : "text-slate-500 hover:text-slate-800"}`}
                  >
                    Denuncias
                  </button>
                </div>

                {publicationTab === "publicaciones" && (
                  <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => { setPublicationFeatureFilter("todas"); setPublicationCurrentPage(1); }}
                      className={`cursor-pointer rounded-md px-2.5 py-1.5 font-semibold transition ${publicationFeatureFilter === "todas" ? "bg-white text-slate-800 shadow-xs" : "text-slate-500 hover:text-slate-700"
                        }`}
                    >
                      Todas ({baseFilteredByCountry.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setPublicationFeatureFilter("partner"); setPublicationCurrentPage(1); }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold transition ${publicationFeatureFilter === "partner" ? "bg-cyan-600 text-white shadow-xs" : "text-slate-500 hover:text-slate-700"
                        }`}
                    >
                      <span>Solo Partner ({baseFilteredByCountry.filter(isPartnerPublication).length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setPublicationFeatureFilter("destacadas"); setPublicationCurrentPage(1); }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold transition ${publicationFeatureFilter === "destacadas" ? "bg-amber-500 text-white shadow-xs" : "text-slate-500 hover:text-slate-700"
                        }`}
                    >
                      <span>Solo Destacadas ({baseFilteredByCountry.filter(isFeaturedPublication).length})</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Grid de Filtros y Botones de Acción */}
              <div className="mb-6 grid grid-cols-1 items-center gap-2.5 lg:grid-cols-[1fr_260px]">
                {/* FILA 1: Países + Botón + Nueva */}
                <div className="relative z-30 w-full" ref={countryDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setCountryDropdownOpen((prev) => !prev)}
                    className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  >
                    <span className="flex items-center gap-2 truncate">
                      {publicationCountryFilter === "todos" ? (
                        <>
                          <span className="shrink-0 text-sm">🌍</span>
                          <span className="truncate">Todos los países ({offerPublications.length})</span>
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
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${countryDropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  {countryDropdownOpen && (
                    <div className="absolute left-0 top-full z-50 mt-1.5 flex max-h-[380px] w-full flex-col gap-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setPublicationCountryFilter("todos");
                          setPublicationCurrentPage(1);
                          setCountryDropdownOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-2.5 text-left text-xs font-semibold transition ${publicationCountryFilter === "todos"
                            ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/50 hover:bg-slate-50"
                          }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="shrink-0 text-sm">🌍</span>
                          <span>Todos los países</span>
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {offerPublications.length}
                        </span>
                      </button>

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
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition ${isSelected
                                ? "border-[#00A9C6] bg-[#00A9C6]/10 font-semibold text-[#007D92]"
                                : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                              }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <CountryFlagIcon country={country} />
                              <span className="truncate">{country}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openNewPublicationEditor}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  + Nueva
                </button>

                {/* FILA 2: Categorías + Generar con IA */}
                <div className="relative z-20 w-full" ref={categoryDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                    className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                  >
                    <span className="truncate">
                      {publicationCategoryFilter === "todas"
                        ? `Todas las categorías (${offerPublications.length})`
                        : `${publicationCategoryFilter} (${getCategoryPubCount(publicationCategoryFilter)})`}
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${categoryDropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  {categoryDropdownOpen && (
                    <div className="absolute left-0 top-full z-50 mt-1.5 max-h-[380px] w-full space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setPublicationCategoryFilter("todas");
                          setPublicationCurrentPage(1);
                          setCategoryDropdownOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-2.5 text-left text-xs font-semibold transition ${publicationCategoryFilter === "todas"
                            ? "border-[#00A9C6] bg-[#00A9C6]/10 text-[#007D92]"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/50 hover:bg-slate-50"
                          }`}
                      >
                        <span>Todas las categorías</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{offerPublications.length}</span>
                      </button>

                      {primaryCategories.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Categorías principales</div>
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
                                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition ${isSelected
                                      ? "border-[#00A9C6] bg-[#00A9C6]/10 font-semibold text-[#007D92]"
                                      : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                                    }`}
                                >
                                  <span className="truncate">{c.description}</span>
                                  <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{count}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {otherCategories.length > 0 && (
                        <div className="border-t border-slate-100 pt-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOtherCategoriesExpanded((prev) => !prev);
                            }}
                            className="flex w-full cursor-pointer items-center justify-between rounded-xl p-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                          >
                            <span>Otras categorías ({otherCategories.length})</span>
                            <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${otherCategoriesExpanded ? "rotate-180" : ""}`} />
                          </button>

                          {otherCategoriesExpanded && (
                            <div className="mt-2 flex flex-col gap-1.5 animate-in fade-in duration-200">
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
                                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition ${isSelected
                                        ? "border-[#00A9C6] bg-[#00A9C6]/10 font-semibold text-[#007D92]"
                                        : "border-slate-200 bg-white text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                                      }`}
                                  >
                                    <span className="truncate">{c.description}</span>
                                    <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{count}</span>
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
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#00A9C6] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#0095AE]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Generar con IA / Web Scraper</span>
                </button>

                {/* FILA 3: Estado + Tipos + Buscar */}
                <div className="relative z-10 flex w-full flex-wrap items-center gap-2.5 sm:flex-nowrap lg:col-span-2">
                  <div className="relative w-full shrink-0 sm:w-48" ref={statusDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setStatusDropdownOpen((prev) => !prev)}
                      className={`flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3 text-sm font-medium outline-none focus:ring-2 focus:ring-[#00A9C6]/30 ${publicationStatusFilter !== "todos" ? "border-[#00A9C6] text-[#007D92]" : "border-slate-200 text-slate-700"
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
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${statusDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {statusDropdownOpen && (
                      <div className="absolute left-0 top-full z-50 mt-1.5 w-full min-w-[210px] space-y-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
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
                              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left text-xs transition ${isSelected
                                  ? "border-[#00A9C6] bg-[#00A9C6]/10 font-semibold text-[#007D92]"
                                  : "border-slate-200 bg-white font-medium text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                                }`}
                            >
                              <span className="flex items-center gap-2">
                                <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                                <span>{opt.label}</span>
                              </span>
                              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{opt.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="relative w-full shrink-0 sm:w-44" ref={typeDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setTypeDropdownOpen((prev) => !prev)}
                      className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[#00A9C6]/30"
                    >
                      <span className="truncate">
                        {publicationTypeFilter === "todas"
                          ? `Todos los tipos (${typeFilterCounts.all})`
                          : publicationTypeFilter === "publicacion"
                            ? `Publicaciones (${typeFilterCounts.pub})`
                            : `Prestaciones (${typeFilterCounts.prest})`}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${typeDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {typeDropdownOpen && (
                      <div className="absolute left-0 top-full z-50 mt-1.5 flex w-56 flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl animate-in fade-in duration-150 sm:w-64">
                        {(
                          [
                            { value: "todas", label: "Todos los tipos", count: typeFilterCounts.all },
                            { value: "publicacion", label: "Publicaciones", count: typeFilterCounts.pub },
                            { value: "prestacion", label: "Prestaciones", count: typeFilterCounts.prest },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={`type-opt-${opt.value}`}
                            type="button"
                            onClick={() => {
                              setPublicationTypeFilter(opt.value);
                              setPublicationCurrentPage(1);
                              setTypeDropdownOpen(false);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-2.5 text-left text-xs transition ${publicationTypeFilter === opt.value
                                ? "border-[#00A9C6] bg-[#00A9C6]/10 font-semibold text-[#007D92]"
                                : "border-slate-200 bg-white font-medium text-slate-700 hover:border-[#00A9C6]/60 hover:bg-[#00A9C6]/5"
                              }`}
                          >
                            <span>{opt.label}</span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{opt.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="relative min-w-0 flex-1">
                    <input
                      value={publicationSearch}
                      onChange={(event) => {
                        setPublicationSearch(event.target.value);
                        setPublicationCurrentPage(1);
                      }}
                      placeholder="Buscar por título, código (ej: PU-1-arg, PR-2-esp), país..."
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-medium text-slate-700 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#00A9C6]/30"
                    />
                    {publicationSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setPublicationSearch("");
                          setPublicationCurrentPage(1);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-xs text-slate-400 hover:text-slate-600"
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
                  <div className="text-xs font-medium text-slate-500">
                    Mostrando {(safePublicationPage - 1) * PUBLICATIONS_PER_PAGE + 1} -{" "}
                    {Math.min(safePublicationPage * PUBLICATIONS_PER_PAGE, filteredPublications.length)} de {filteredPublications.length} publicaciones
                  </div>
                )}
              </div>

              <div className="mt-3 space-y-3">
                {publicationTab === "denuncias" ? (
                  filteredReports.map((report) => {
                    const isOpen = Boolean(expandedReports[report.id]);
                    const isFeedback = isFeedbackReport(report);
                    const reportedPublication = publicationsById.get(String(report.publicationId ?? ""));
                    const reportedPath =
                      reportedPublication?.primaryGroupKey === "prestacion"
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
                                {normalizeVisibleText(isFeedback ? "Feedback general" : report.publicationTitle || "Publicación sin título")}
                              </div>
                              <div className="mt-1 text-xs text-slate-500">
                                Publicación ID:{" "}
                                <strong className="font-mono font-bold text-slate-900">
                                  {reportedPublication ? formatPublicationCode(reportedPublication) : normalizeVisibleText(report.publicationId || "-")}
                                </strong>
                              </div>
                              <div className="mt-1 text-xs text-slate-500">
                                Denunciante: {normalizeVisibleText(report.fullName || "-")} · {normalizeVisibleText(report.email || "-")} · {normalizeVisibleText(report.contact || "-")}
                              </div>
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
                            <div className="mt-2 text-xs text-rose-600">
                              {normalizeVisibleText(report.reason || "Denuncia")} · {report.createdAt ? new Date(report.createdAt).toLocaleString("es-AR") : ""}
                            </div>
                          </>
                        ) : null}
                      </div>
                    );
                  })
                ) : paginatedPublications.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                    No se encontraron publicaciones con los filtros seleccionados.
                  </div>
                ) : (
                  paginatedPublications.map((p) => {
                    const publicationEditRequest = reviewableEditRequestByPublicationId.get(p.id);
                    const isPublicationCurrentlyActive = String(p.status ?? "").toLowerCase().trim() === "active";
                    const publicationNeedsAdminReview =
                      !isPublicationCurrentlyActive &&
                      (Boolean((p.fields as any)?.needsAdminReview) || Boolean(String((p.fields as any)?.adminReviewReason ?? "").trim()));
                    const analytics = readPublicationAnalytics(p);
                    const langs = publicationLanguages(p);

                    return (
                      <div
                        key={p.id}
                        className={`rounded-2xl border bg-white p-4 ${publicationEditRequest || publicationNeedsAdminReview
                            ? "border-amber-300 bg-amber-50/40 shadow-[0_0_0_1px_rgba(245,158,11,0.18)]"
                            : p.primaryGroupKey === "prestacion"
                              ? "border-teal-200"
                              : "border-indigo-200"
                          }`}
                      >
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="inline-flex flex-wrap items-center gap-2">
                              <span
                                title={`ID interno: ${p.id}`}
                                className="rounded-md border border-slate-300 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-white"
                              >
                                {formatPublicationCode(p)}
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
                                  : p.title,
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
                              Bloque: Categorías
                              {p.category
                                ? ` · ${normalizeVisibleText(pickI18nText(p.categoryI18n ?? null, locale, p.category))}${p.subcategory ? ` · ${normalizeVisibleText(pickI18nText(p.subcategoryI18n ?? null, locale, p.subcategory))}` : ""
                                }`
                                : " · Sin categoría"}
                              {p.city ? ` · ${normalizeVisibleText(p.city)}` : ""}
                              {p.country ? `, ${normalizeVisibleText(p.country)}` : ""}
                              {p.headquarterCountry ? ` · Sede: ${normalizeVisibleText(p.headquarterCountry)}` : ""}
                            </div>
                            {(() => {
                              const warnings: string[] = [];
                              if (p.status !== "active") warnings.push(`No visible porque: ${statusLabel(p.status)}`);
                              if (p.expiration) {
                                const exp = new Date(p.expiration);
                                if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) warnings.push("No visible porque: Expirada");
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
                              <span className="rounded-full bg-slate-100 px-2 py-0.5">Visitas: {analytics.views}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5">Leads: {analytics.leads}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5">Favoritos: {analytics.favorites}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5">Compartidos: {analytics.shares}</span>
                              {langs.length ? (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-700">Idiomas: {langs.join(", ")}</span>
                              ) : null}
                            </div>

                            <div className="mt-2 flex flex-wrap gap-2">
                              {(p.filterOptions ?? []).slice(0, 12).map((entry) => (
                                <span key={entry.filterOptionId} className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700">
                                  {pickI18nText(entry.filterOption.labelI18n ?? null, locale, entry.filterOption.label)}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 lg:max-w-[48%] lg:justify-end">
                            <div className="relative w-28 shrink-0">
                              <select
                                aria-label={`Cambiar estado de ${p.title || p.id}`}
                                title="Cambiar estado rápidamente"
                                value={p.status}
                                disabled={updatingStatusPubId === p.id}
                                onChange={(e) => {
                                  void updatePublicationStatus(
                                    p.id,
                                    e.target.value as "active" | "draft" | "paused" | "hidden" | "rejected" | "needs_info",
                                  );
                                }}
                                className={`h-8 w-full cursor-pointer appearance-none rounded-full border pl-3 pr-7 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-wait disabled:opacity-60 ${p.status === "active"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : p.status === "draft"
                                      ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                      : p.status === "paused"
                                        ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                                        : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                  }`}
                              >
                                <option value="active">Activo</option>
                                <option value="draft">Borrador</option>
                                <option value="paused">Pausado</option>
                                <option value="hidden">Oculto</option>
                                {!["active", "draft", "paused", "hidden"].includes(p.status) ? (
                                  <option value={p.status}>{statusLabel(p.status)}</option>
                                ) : null}
                              </select>
                              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
                            </div>
                            <a
                              href={`/${p.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion"}/${encodeURIComponent(p.id)}?preview=admin`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg border border-cyan-200 px-3 py-1.5 text-xs text-cyan-700 hover:bg-cyan-50"
                            >
                              Ver detalle
                            </a>
                            {(() => {
                              const isMissing =
                                typeof p.missingTranslations === "boolean"
                                  ? p.missingTranslations
                                  : (() => {
                                    const missingLanguages = !["EN", "PT", "IT"].every((l) => langs.includes(l));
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
                                    return missingLanguages || isPublicationMissingTranslations(pubTranslatableFields);
                                  })();
                              if (!isMissing) return null;

                              return (
                                <button
                                  type="button"
                                  disabled={translatingPubId === p.id}
                                  onClick={() => { void handleTranslateSinglePublication(p); }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 disabled:opacity-50"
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
                                  onClick={() => { void updateTravelServiceStatus(publicationEditRequest.id, "aprobado"); }}
                                  className="rounded-lg border border-emerald-200 px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50"
                                >
                                  Aceptar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { void updateTravelServiceStatus(publicationEditRequest.id, "rechazado"); }}
                                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50"
                                >
                                  Rechazar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { void updateTravelServiceStatus(publicationEditRequest.id, "falta info"); }}
                                  className="rounded-lg border border-amber-200 px-3 py-1.5 text-xs text-amber-700 hover:bg-amber-50"
                                >
                                  Falta info
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => { void openEditPublication(p); }}
                              disabled={loadingPublicationId === p.id}
                              className="rounded-lg border border-[#00A9C6]/40 px-3 py-1.5 text-xs text-[#007D92] hover:bg-[#00A9C6]/10 disabled:opacity-50"
                            >
                              {loadingPublicationId === p.id ? "Cargando..." : "Editar"}
                            </button>
                            <button
                              type="button"
                              onClick={() => { void openCopyPublication(p); }}
                              disabled={loadingPublicationId === p.id}
                              className="rounded-lg border border-indigo-200 px-3 py-1.5 text-xs text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                            >
                              Copiar del seleccionado
                            </button>
                            <button
                              type="button"
                              onClick={() => { void deletePublication(p.id); }}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {publicationTab === "publicaciones" && totalPublicationPages > 1 ? (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="text-xs font-medium text-slate-500">
                    Página <span className="font-bold text-slate-800">{safePublicationPage}</span> de{" "}
                    <span className="font-bold text-slate-800">{totalPublicationPages}</span> · Mostrando{" "}
                    {(safePublicationPage - 1) * PUBLICATIONS_PER_PAGE + 1} -{" "}
                    {Math.min(safePublicationPage * PUBLICATIONS_PER_PAGE, filteredPublications.length)} de {filteredPublications.length} publicaciones
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePublicationPage <= 1}
                      onClick={() => {
                        setPublicationCurrentPage((p) => Math.max(1, p - 1));
                        publicationsListContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      ← Anterior
                    </button>

                    {Array.from({ length: totalPublicationPages }, (_, i) => i + 1)
                      .filter((pageNum) => pageNum === 1 || pageNum === totalPublicationPages || Math.abs(pageNum - safePublicationPage) <= 2)
                      .reduce<Array<number | string>>((acc, pageNum, idx, arr) => {
                        if (idx > 0 && pageNum - (arr[idx - 1] as number) > 1) acc.push(`ellipsis-${pageNum}`);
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
                            className={`h-9 min-w-[36px] rounded-xl px-2 text-xs font-bold transition ${isCurrent ? "bg-[#00A9C6] text-white shadow-xs" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
                      className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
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
  );
}

