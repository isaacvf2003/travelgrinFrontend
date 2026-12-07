"use client";

import { Fragment, useMemo, useState } from "react";
import { AlertTriangle, MapPinned } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText } from "@/app/lib/i18nContent";
import CountryMultiSelect from "@/components/CountryMultiSelect";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import { api } from "../shared/api";
import {
  firstNonEmpty,
  isActiveServiceLifecycle,
  isCurrentMonthDate,
  isFeedbackReport,
  isItemExpiredNow,
  isOfferPublication,
  isPaidPublication,
  isPrestacionRecord,
  levenshteinDistance,
  normalizeCountryText,
  normalizeLifecycleStatus,
  providerRootEmail,
  seriesFromDates,
  serviceEffectiveStatus,
  toDates,
  travelServiceActivityTime,
} from "../shared/helpers";
import { DashboardStatCard, StatsChartCard } from "../shared/StatsChartCard";
import { type Category, type OferenteDestinationMode, type TravelService } from "../shared/types";

export default function PanelSection() {
  const { locale } = useTranslation();
  const {
    categories,
    filterGroups,
    publications,
    travelServices,
    reports,
    dashboardServiceHistory,
    dashboardPassportSelections,
    dashboardDestinationSearches,
    countryCatalog,
    oferenteDestinationMode,
    setOferenteDestinationMode,
    oferenteDestinationCountries,
    setOferenteDestinationCountries,
    isResourceFailed,
  } = useAdminData();

  useRequireAdminResources([
    "categories",
    "filters",
    "publications",
    "travelServices",
    "reports",
    "oferenteDestinations",
    "dashboardHistory",
    "countries",
  ]);

  const [expandedPanelBlocks, setExpandedPanelBlocks] = useState<Record<string, boolean>>({});
  const [destinationCountrySearch, setDestinationCountrySearch] = useState("");
  const [originCountrySearch, setOriginCountrySearch] = useState("");
  const [passportCountrySearch, setPassportCountrySearch] = useState("");
  const [oferenteDestinationSaving, setOferenteDestinationSaving] = useState(false);
  const [oferenteDestinationSaved, setOferenteDestinationSaved] = useState(false);
  const [oferenteDestinationError, setOferenteDestinationError] = useState("");

  const categoryBlocks = useMemo(
    () => [...filterGroups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [filterGroups],
  );

  const offerPublications = useMemo(() => publications.filter((item) => isOfferPublication(item)), [publications]);
  const prestacionPublications = useMemo(() => publications.filter((item) => isPrestacionRecord(item)), [publications]);
  const activePublications = useMemo(
    () =>
      offerPublications.filter(
        (item) => String(item.status ?? "").toLowerCase().trim() === "active" && !isItemExpiredNow(item),
      ),
    [offerPublications],
  );
  const monthlyActivePublications = useMemo(
    () => activePublications.filter((item) => isCurrentMonthDate(item.createdAt)).length,
    [activePublications],
  );
  const paidPublications = useMemo(
    () => offerPublications.filter((item) => isPaidPublication(item)),
    [offerPublications],
  );
  const freePublications = useMemo(
    () => offerPublications.filter((item) => !isPaidPublication(item)).length,
    [offerPublications],
  );

  const userOferentes = useMemo(
    () => travelServices.filter((item) => String(item.taxonomyType ?? "").toLowerCase() === "oferente"),
    [travelServices],
  );
  const userDemandantes = useMemo(
    () => travelServices.filter((item) => String(item.taxonomyType ?? "").toLowerCase() !== "oferente"),
    [travelServices],
  );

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

  const activeUserOferentes = useMemo(
    () => uniqueUserOferentes.filter((item) => isActiveServiceLifecycle(serviceEffectiveStatus(item))).length,
    [uniqueUserOferentes],
  );
  const activeUserDemandantes = useMemo(
    () => userDemandantes.filter((item) => isActiveServiceLifecycle(serviceEffectiveStatus(item))).length,
    [userDemandantes],
  );

  const oferenteHistoryRows = useMemo(
    () => dashboardServiceHistory.filter((item) => normalizeLifecycleStatus(item.taxonomyType) === "oferente"),
    [dashboardServiceHistory],
  );
  const demandanteHistoryRows = useMemo(
    () => dashboardServiceHistory.filter((item) => normalizeLifecycleStatus(item.taxonomyType) !== "oferente"),
    [dashboardServiceHistory],
  );

  const monthlyUserOferentes = useMemo(
    () => uniqueUserOferentes.filter((item) => isCurrentMonthDate(item.createdAt)).length,
    [uniqueUserOferentes],
  );
  const monthlyActiveUserOferentes = useMemo(
    () =>
      uniqueUserOferentes.filter(
        (item) => isActiveServiceLifecycle(serviceEffectiveStatus(item)) && isCurrentMonthDate(item.createdAt),
      ).length,
    [uniqueUserOferentes],
  );
  const monthlyUserDemandantes = useMemo(
    () => demandanteHistoryRows.filter((item) => isCurrentMonthDate(item.createdAt)).length,
    [demandanteHistoryRows],
  );
  const monthlyActiveUserDemandantes = useMemo(
    () =>
      demandanteHistoryRows.filter(
        (item) =>
          !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus) && isCurrentMonthDate(item.createdAt),
      ).length,
    [demandanteHistoryRows],
  );

  const oferentesData = useMemo(
    () =>
      seriesFromDates(
        toDates(
          oferenteHistoryRows
            .filter((item) => !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus))
            .map((item) => item.createdAt),
        ),
        toDates(
          oferenteHistoryRows
            .filter((item) => item.isDeleted || !isActiveServiceLifecycle(item.lifecycleStatus))
            .map((item) => item.createdAt),
        ),
      ),
    [oferenteHistoryRows],
  );

  const demandantesData = useMemo(
    () =>
      seriesFromDates(
        toDates(
          demandanteHistoryRows
            .filter((item) => !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus))
            .map((item) => item.createdAt),
        ),
        toDates(
          demandanteHistoryRows
            .filter((item) => item.isDeleted || !isActiveServiceLifecycle(item.lifecycleStatus))
            .map((item) => item.createdAt),
        ),
      ),
    [demandanteHistoryRows],
  );

  const publicationsData = useMemo(
    () =>
      seriesFromDates(
        toDates(offerPublications.filter((item) => isPaidPublication(item)).map((item) => item.createdAt)),
        toDates(offerPublications.filter((item) => !isPaidPublication(item)).map((item) => item.createdAt)),
      ),
    [offerPublications],
  );

  const complaintReports = useMemo(() => reports.filter((item) => !isFeedbackReport(item)), [reports]);
  const reportsData = useMemo(
    () => seriesFromDates(toDates(complaintReports.map((item) => item.createdAt))),
    [complaintReports],
  );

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
      destination: firstNonEmpty(publication.country, publication.headquarterCountry),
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
      [category.description, ...Object.values((category.descriptionI18n ?? {}) as Record<string, string>)].filter(
        Boolean,
      );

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
      const partial = normalizedCatalog.find(
        (entry) => entry.norm.includes(normalizedInput) || normalizedInput.includes(entry.norm),
      );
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
        ...(Array.isArray(fields.travelDestinations)
          ? fields.travelDestinations.map((entry: any) => entry?.country)
          : []),
      ];
      const keys = Array.from(
        new Set(rawCountries.map((country) => resolveCountryName(String(country ?? ""))).filter(Boolean)),
      ) as string[];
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
    const map = new Map<
      string,
      {
        publications: number;
        paid: number;
        free: number;
        categories: number;
        destinations: number;
        categorySet: Set<string>;
        destinationSet: Set<string>;
      }
    >();
    const countriesBase = countryCatalog.length ? countryCatalog : [];
    countriesBase.forEach((country) =>
      map.set(country, {
        publications: 0,
        paid: 0,
        free: 0,
        categories: 0,
        destinations: 0,
        categorySet: new Set(),
        destinationSet: new Set(),
      }),
    );

    dashboardServiceHistory
      .filter((entry) => normalizeLifecycleStatus(entry.taxonomyType) === "oferente")
      .forEach((entry) => {
        const key = resolveCountryName(firstNonEmpty(entry.country, entry.headquarterCountry));
        if (!key) return;
        const current = map.get(key) ?? {
          publications: 0,
          paid: 0,
          free: 0,
          categories: 0,
          destinations: 0,
          categorySet: new Set(),
          destinationSet: new Set(),
        };
        current.publications += 1;
        if (
          ["featured", "monthly", "featured_120d", "featured_monthly"].includes(
            normalizeLifecycleStatus(entry.publicationPlan),
          )
        )
          current.paid += 1;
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

  async function applyOferenteDestinationConfig() {
    try {
      setOferenteDestinationSaving(true);
      setOferenteDestinationSaved(false);
      setOferenteDestinationError("");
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
        },
      );
      setOferenteDestinationMode(response?.mode === "some" ? "some" : "all");
      setOferenteDestinationCountries(
        Array.isArray(response?.countries)
          ? response.countries.map((entry) => String(entry ?? "").trim()).filter(Boolean)
          : [],
      );
      setOferenteDestinationSaved(true);
      window.setTimeout(() => setOferenteDestinationSaved(false), 3500);
    } catch (error) {
      setOferenteDestinationError(error instanceof Error ? error.message : "No se pudo aplicar la configuración.");
      window.setTimeout(() => setOferenteDestinationError(""), 3500);
    } finally {
      setOferenteDestinationSaving(false);
    }
  }

  if (isResourceFailed("travelServices") || isResourceFailed("publications")) {
    return null;
  }

  return (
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
              <p className="text-xl font-semibold">
                {new Set(complaintReports.map((report) => report.publicationId).filter(Boolean)).size.toLocaleString()}
              </p>
              <p className="text-xs opacity-70">usuarios afectados</p>
            </div>
          </div>
          <div className="mt-3 border-t border-rose-200 pt-2 text-xs">
            + {complaintReports.length.toLocaleString()} acumulado
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <StatsChartCard
          title="Oferentes: activos vs inactivos"
          labelA="Activos"
          labelB="Inactivos"
          colorA="#6366f1"
          colorB="#c7d2fe"
          getData={oferentesData}
        />
        <StatsChartCard
          title="Demandantes: activos vs inactivos"
          labelA="Activos"
          labelB="Inactivos"
          colorA="#8b5cf6"
          colorB="#ddd6fe"
          getData={demandantesData}
        />
        <StatsChartCard
          title="Publicaciones: pagas vs gratis"
          labelA="Pagas"
          labelB="Gratis"
          colorA="#10b981"
          colorB="#a7f3d0"
          getData={publicationsData}
        />
        <StatsChartCard title="Denuncias por período" labelA="Denuncias" colorA="#f43f5e" getData={reportsData} single />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Total Publicaciones</p>
          <p className="mt-2 text-3xl font-bold text-slate-800">{offerPublications.length.toLocaleString()}</p>
          <p className="mt-1 text-xs text-slate-500">
            {activePublications.length.toLocaleString()} activas ·{" "}
            {Math.max(offerPublications.length - activePublications.length, 0).toLocaleString()} no activas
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
        {oferenteDestinationError ? <p className="mt-2 text-xs text-rose-600">{oferenteDestinationError}</p> : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-700">Categorías</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3 text-left font-semibold">Categoría</th>
                <th className="px-3 py-3 text-center font-semibold">Total</th>
                <th className="px-3 py-3 text-center font-semibold">Pagas</th>
                <th className="px-3 py-3 text-center font-semibold">Gratis</th>
                <th className="px-3 py-3 text-center font-semibold">En país destino</th>
              </tr>
            </thead>
            <tbody>
              {categoryDashboardRows.blockRows.map((block) => {
                const open = expandedPanelBlocks[block.id] ?? false;
                return (
                  <Fragment key={`block-row-${block.id}`}>
                    <tr className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-slate-700">
                        <button
                          type="button"
                          onClick={() => setExpandedPanelBlocks((prev) => ({ ...prev, [block.id]: !open }))}
                          className="inline-flex items-center gap-2"
                        >
                          <span className="text-[#00A9C6]">{open ? "▾" : "▸"}</span>
                          <span>{block.name}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-center text-slate-700">{block.total}</td>
                      <td className="px-3 py-3 text-center">
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-700">
                          {block.paid}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700">
                          {block.free}
                        </span>
                      </td>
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
                                <td className="px-5 py-2 pl-16 text-slate-500">
                                  <span className="mr-1 text-slate-300">-</span>
                                  {child.name}
                                </td>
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
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-700">Países destino (demandantes)</h3>
            <input
              value={destinationCountrySearch}
              onChange={(event) => setDestinationCountrySearch(event.target.value)}
              placeholder="Buscar país..."
              className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-200"
            />
            <p className="mt-1 text-[11px] text-slate-400">Sin búsqueda: top 10 países con más demandantes.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3 text-left font-semibold">País</th>
                  <th className="px-3 py-3 text-center font-semibold">Total</th>
                  <th className="px-3 py-3 text-center font-semibold">Pagas</th>
                  <th className="px-3 py-3 text-center font-semibold">Gratis</th>
                  <th className="px-3 py-3 text-center font-semibold">Visitas</th>
                </tr>
              </thead>
              <tbody>
                {visibleDestinationRows.map((row) => (
                  <tr key={row.country} className="border-t border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-700">{row.country}</td>
                    <td className="px-3 py-3 text-center text-slate-600">{row.total}</td>
                    <td className="px-3 py-3 text-center font-semibold text-violet-600">{row.paid}</td>
                    <td className="px-3 py-3 text-center font-semibold text-emerald-600">{row.free}</td>
                    <td className="px-3 py-3 text-center font-semibold text-blue-600">{row.visits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-700">Países origen (oferentes)</h3>
            <input
              value={originCountrySearch}
              onChange={(event) => setOriginCountrySearch(event.target.value)}
              placeholder="Buscar país..."
              className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-200"
            />
            <p className="mt-1 text-[11px] text-slate-400">Sin búsqueda: top 10 países con más oferentes.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3 text-left font-semibold">País</th>
                  <th className="px-3 py-3 text-center font-semibold">Pubs.</th>
                  <th className="px-3 py-3 text-center font-semibold">Pagas</th>
                  <th className="px-3 py-3 text-center font-semibold">Gratis</th>
                  <th className="px-3 py-3 text-center font-semibold">Cats.</th>
                  <th className="px-3 py-3 text-center font-semibold">Destinos</th>
                </tr>
              </thead>
              <tbody>
                {visibleOriginRows.map((row) => (
                  <tr key={row.country} className="border-t border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-700">{row.country}</td>
                    <td className="px-3 py-3 text-center text-slate-600">{row.publications}</td>
                    <td className="px-3 py-3 text-center font-semibold text-violet-600">{row.paid}</td>
                    <td className="px-3 py-3 text-center font-semibold text-emerald-600">{row.free}</td>
                    <td className="px-3 py-3 text-center text-slate-600">{row.categories}</td>
                    <td className="px-3 py-3 text-center font-semibold text-blue-600">{row.destinations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-700">Visitas por pasaporte / país de origen</h3>
          <input
            value={passportCountrySearch}
            onChange={(event) => setPassportCountrySearch(event.target.value)}
            placeholder="Buscar país..."
            className="mt-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <p className="mt-1 text-[11px] text-slate-400">Sin búsqueda: top 10 países con más pasaportes seleccionados.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3 text-left font-semibold">País</th>
                <th className="px-3 py-3 text-center font-semibold">Total</th>
                <th className="px-3 py-3 text-center font-semibold">Prom. por día</th>
                <th className="px-3 py-3 text-center font-semibold">Prom. por mes</th>
                <th className="px-3 py-3 text-center font-semibold">Destinos prom.</th>
              </tr>
            </thead>
            <tbody>
              {visiblePassportRows.map((row) => (
                <tr key={row.country} className="border-t border-slate-50 hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-700">{row.country}</td>
                  <td className="px-3 py-3 text-center font-bold text-blue-600">{row.total.toLocaleString()}</td>
                  <td className="px-3 py-3 text-center text-slate-600">{row.perDay}</td>
                  <td className="px-3 py-3 text-center text-slate-600">{row.perMonth.toLocaleString()}</td>
                  <td className="px-3 py-3 text-center text-slate-500">{row.avgDestinations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
