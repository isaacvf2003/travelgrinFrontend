"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, loadAdminPublicationsList, loadCountryCatalog } from "./api";
import ConfirmDeleteModal from "./ConfirmDeleteModal";
import {
  type AdminResourceKey,
  type Category,
  type ConfirmDeleteModalState,
  type DashboardDestinationSearch,
  type DashboardPassportSelection,
  type DashboardPublicationHistory,
  type DashboardServiceHistory,
  type DlocalSubscriptionPlanItem,
  type FeaturedPlanPriceItem,
  type FilterGroup,
  type OferenteDestinationMode,
  type PromoCodeItem,
  type Publication,
  type ReportItem,
  type TravelService,
  type TravelServicePaymentItem,
} from "./types";

const RESOURCE_ROUTE_LABEL: Record<AdminResourceKey, string> = {
  categories: "/api/categories",
  filters: "/api/admin/filters",
  publications: "/api/admin/publications",
  travelServices: "/api/travel-services",
  reports: "/api/reports",
  oferenteDestinations: "/api/admin/oferente-destinations",
  dashboardHistory: "/api/admin/dashboard-history",
  promoCodes: "/api/admin/promo-codes",
  featuredPlanPrices: "/api/admin/featured-plan-prices",
  dlocalSubscriptionPlans: "/api/admin/dlocal-subscription-plans",
  travelServicePayments: "/api/admin/travel-service-payments",
  countries: "/api/countries",
};

export type AdminDataContextValue = {
  basePath: string;
  loading: boolean;
  failedPanelRoutes: string[];
  isResourceFailed: (key: AdminResourceKey) => boolean;
  ensureResources: (keys: AdminResourceKey[]) => Promise<void>;
  refreshResources: (keys?: AdminResourceKey[]) => Promise<void>;

  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  filterGroups: FilterGroup[];
  setFilterGroups: React.Dispatch<React.SetStateAction<FilterGroup[]>>;
  publications: Publication[];
  setPublications: React.Dispatch<React.SetStateAction<Publication[]>>;
  travelServices: TravelService[];
  setTravelServices: React.Dispatch<React.SetStateAction<TravelService[]>>;
  reports: ReportItem[];
  setReports: React.Dispatch<React.SetStateAction<ReportItem[]>>;
  promoCodes: PromoCodeItem[];
  setPromoCodes: React.Dispatch<React.SetStateAction<PromoCodeItem[]>>;
  featuredPlanPrices: FeaturedPlanPriceItem[];
  setFeaturedPlanPrices: React.Dispatch<React.SetStateAction<FeaturedPlanPriceItem[]>>;
  dlocalSubscriptionPlans: DlocalSubscriptionPlanItem[];
  setDlocalSubscriptionPlans: React.Dispatch<React.SetStateAction<DlocalSubscriptionPlanItem[]>>;
  travelServicePayments: TravelServicePaymentItem[];
  setTravelServicePayments: React.Dispatch<React.SetStateAction<TravelServicePaymentItem[]>>;
  dashboardServiceHistory: DashboardServiceHistory[];
  dashboardPublicationHistory: DashboardPublicationHistory[];
  dashboardPassportSelections: DashboardPassportSelection[];
  dashboardDestinationSearches: DashboardDestinationSearch[];
  countryCatalog: string[];
  oferenteDestinationMode: OferenteDestinationMode;
  setOferenteDestinationMode: React.Dispatch<React.SetStateAction<OferenteDestinationMode>>;
  oferenteDestinationCountries: string[];
  setOferenteDestinationCountries: React.Dispatch<React.SetStateAction<string[]>>;

  confirmDeleteModal: ConfirmDeleteModalState;
  setConfirmDeleteModal: React.Dispatch<React.SetStateAction<ConfirmDeleteModalState>>;
};

const AdminDataContext = createContext<AdminDataContextValue | null>(null);

export function AdminDataProvider({ basePath, children }: { basePath: string; children: ReactNode }) {
  const [loadingCount, setLoadingCount] = useState(0);
  const [failedResources, setFailedResources] = useState<Set<AdminResourceKey>>(new Set());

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
  const [oferenteDestinationMode, setOferenteDestinationMode] = useState<OferenteDestinationMode>("all");
  const [oferenteDestinationCountries, setOferenteDestinationCountries] = useState<string[]>([]);

  const [confirmDeleteModal, setConfirmDeleteModal] = useState<ConfirmDeleteModalState>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  const loadedSetRef = useRef<Set<AdminResourceKey>>(new Set());
  const inFlightRef = useRef<Map<AdminResourceKey, Promise<void>>>(new Map());
  const versionRef = useRef<Map<AdminResourceKey, number>>(new Map());

  const fetchSingleResource = useCallback(async (key: AdminResourceKey, force: boolean) => {
    if (!force && loadedSetRef.current.has(key)) return;
    if (!force && inFlightRef.current.has(key)) {
      await inFlightRef.current.get(key);
      return;
    }

    const nextVersion = (versionRef.current.get(key) ?? 0) + 1;
    versionRef.current.set(key, nextVersion);

    const run = (async () => {
      setLoadingCount((c) => c + 1);
      try {
        switch (key) {
          case "categories": {
            const data = await api<{ items: Category[] }>(`/api/categories?t=${Date.now()}`);
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setCategories(data.items);
            }
            break;
          }
          case "filters": {
            const data = await api<{ groups: FilterGroup[] }>("/api/admin/filters");
            if (!Array.isArray(data?.groups)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setFilterGroups(
                data.groups
                  .filter((group) => group.key !== "oferente_destination_availability")
                  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
              );
            }
            break;
          }
          case "publications": {
            const items = await loadAdminPublicationsList();
            if (versionRef.current.get(key) === nextVersion) {
              setPublications(items);
            }
            break;
          }
          case "travelServices": {
            const data = await api<{ items: TravelService[] }>("/api/travel-services");
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setTravelServices(data.items);
            }
            break;
          }
          case "reports": {
            const data = await api<{ items: ReportItem[] }>("/api/reports");
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setReports(data.items);
            }
            break;
          }
          case "oferenteDestinations": {
            const data = await api<{ mode?: OferenteDestinationMode; countries: string[] }>("/api/admin/oferente-destinations");
            if (!Array.isArray(data?.countries)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setOferenteDestinationMode(data.mode === "some" ? "some" : "all");
              setOferenteDestinationCountries(data.countries.map((entry) => String(entry ?? "").trim()).filter(Boolean));
            }
            break;
          }
          case "dashboardHistory": {
            const data = await api<{
              ok: true;
              serviceHistory?: DashboardServiceHistory[];
              publicationHistory?: DashboardPublicationHistory[];
              passportSelections?: DashboardPassportSelection[];
              destinationSearches?: DashboardDestinationSearch[];
            }>("/api/admin/dashboard-history");
            if (!Array.isArray(data?.serviceHistory)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setDashboardServiceHistory(data.serviceHistory ?? []);
              setDashboardPublicationHistory(Array.isArray(data.publicationHistory) ? data.publicationHistory : []);
              setDashboardPassportSelections(Array.isArray(data.passportSelections) ? data.passportSelections : []);
              setDashboardDestinationSearches(Array.isArray(data.destinationSearches) ? data.destinationSearches : []);
            }
            break;
          }
          case "promoCodes": {
            const data = await api<{ items: PromoCodeItem[] }>("/api/admin/promo-codes");
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setPromoCodes(data.items);
            }
            break;
          }
          case "featuredPlanPrices": {
            const data = await api<{ items: FeaturedPlanPriceItem[] }>("/api/admin/featured-plan-prices");
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setFeaturedPlanPrices(data.items);
            }
            break;
          }
          case "dlocalSubscriptionPlans": {
            const data = await api<{ items: DlocalSubscriptionPlanItem[] }>("/api/admin/dlocal-subscription-plans");
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setDlocalSubscriptionPlans(data.items);
            }
            break;
          }
          case "travelServicePayments": {
            const data = await api<{ items: TravelServicePaymentItem[] }>("/api/admin/travel-service-payments");
            if (!Array.isArray(data?.items)) throw new Error("Respuesta inesperada");
            if (versionRef.current.get(key) === nextVersion) {
              setTravelServicePayments(data.items);
            }
            break;
          }
          case "countries": {
            const unique = await loadCountryCatalog();
            if (versionRef.current.get(key) === nextVersion) {
              setCountryCatalog(unique);
            }
            break;
          }
        }
        loadedSetRef.current.add(key);
        setFailedResources((prev) => {
          if (!prev.has(key)) return prev;
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      } catch (error) {
        console.error(`No se pudo cargar ${RESOURCE_ROUTE_LABEL[key]}`, error);
        if (key !== "countries") {
          setFailedResources((prev) => {
            const next = new Set(prev);
            next.add(key);
            return next;
          });
        }
      } finally {
        setLoadingCount((c) => Math.max(0, c - 1));
        if (versionRef.current.get(key) === nextVersion) {
          inFlightRef.current.delete(key);
        }
      }
    })();

    inFlightRef.current.set(key, run);
    await run;
  }, []);

  const ensureResources = useCallback(
    async (keys: AdminResourceKey[]) => {
      const unique = Array.from(new Set(keys));
      await Promise.all(unique.map((key) => fetchSingleResource(key, false)));
    },
    [fetchSingleResource],
  );

  const refreshResources = useCallback(
    async (keys?: AdminResourceKey[]) => {
      const target =
        keys && keys.length
          ? Array.from(new Set(keys))
          : Array.from(new Set([...Array.from(loadedSetRef.current), ...Array.from(failedResources)]));
      if (!target.length) return;
      await Promise.all(target.map((key) => fetchSingleResource(key, true)));
    },
    [fetchSingleResource, failedResources],
  );

  const failedPanelRoutes = useMemo(
    () => Array.from(failedResources).map((k) => RESOURCE_ROUTE_LABEL[k]).sort(),
    [failedResources],
  );

  const isResourceFailed = useCallback((key: AdminResourceKey) => failedResources.has(key), [failedResources]);

  const value = useMemo<AdminDataContextValue>(
    () => ({
      basePath,
      loading: loadingCount > 0,
      failedPanelRoutes,
      isResourceFailed,
      ensureResources,
      refreshResources,
      categories,
      setCategories,
      filterGroups,
      setFilterGroups,
      publications,
      setPublications,
      travelServices,
      setTravelServices,
      reports,
      setReports,
      promoCodes,
      setPromoCodes,
      featuredPlanPrices,
      setFeaturedPlanPrices,
      dlocalSubscriptionPlans,
      setDlocalSubscriptionPlans,
      travelServicePayments,
      setTravelServicePayments,
      dashboardServiceHistory,
      dashboardPublicationHistory,
      dashboardPassportSelections,
      dashboardDestinationSearches,
      countryCatalog,
      oferenteDestinationMode,
      setOferenteDestinationMode,
      oferenteDestinationCountries,
      setOferenteDestinationCountries,
      confirmDeleteModal,
      setConfirmDeleteModal,
    }),
    [
      basePath,
      loadingCount,
      failedPanelRoutes,
      isResourceFailed,
      ensureResources,
      refreshResources,
      categories,
      filterGroups,
      publications,
      travelServices,
      reports,
      promoCodes,
      featuredPlanPrices,
      dlocalSubscriptionPlans,
      travelServicePayments,
      dashboardServiceHistory,
      dashboardPublicationHistory,
      dashboardPassportSelections,
      dashboardDestinationSearches,
      countryCatalog,
      oferenteDestinationMode,
      oferenteDestinationCountries,
      confirmDeleteModal,
    ],
  );

  return (
    <AdminDataContext.Provider value={value}>
      {children}
      <ConfirmDeleteModal modal={confirmDeleteModal} setModal={setConfirmDeleteModal} />
    </AdminDataContext.Provider>
  );
}

export function useAdminData() {
  const ctx = useContext(AdminDataContext);
  if (!ctx) throw new Error("useAdminData must be used inside AdminDataProvider");
  return ctx;
}

export function useRequireAdminResources(keys: AdminResourceKey[]) {
  const { ensureResources } = useAdminData();
  const signature = keys.join(",");
  useEffect(() => {
    void ensureResources(keys);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, ensureResources]);
}
