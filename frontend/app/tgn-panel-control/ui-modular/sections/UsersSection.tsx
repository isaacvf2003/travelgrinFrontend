"use client";

import { type ReactElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  MapPinned,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { formatPublicationCode } from "@/app/lib/publicationCode";
import { api, fetchFullPublication } from "../shared/api";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import { DashboardStatCard, MiniBars } from "../shared/StatsChartCard";
import {
  detailStatusBadgeClass,
  isActiveServiceLifecycle,
  isCurrentMonthDate,
  isPublicationLinkedReviewRequest,
  isRejectedPaymentStatus,
  isReviewableTravelService,
  linkedPublicationPlanLabel,
  normalizeLifecycleStatus,
  normalizeProviderPlanLabel,
  normalizeStringArray,
  normalizeVisibleText,
  parseRefundSnapshot,
  parseTravelServiceExtra,
  providerSubmissionDetailRows,
  paymentConfirmedForRefund,
  paymentStatusClasses,
  paymentStatusLabel,
  providerDisplayName,
  providerRequestKindDisplayLabel,
  providerRootEmail,
  readPublicationAnalytics,
  readRefundSnapshot,
  receivingModeLabel,
  refundStatusLabel,
  serviceEffectiveStatus,
  travelServiceActivityTime,
} from "../shared/helpers";
import {
  type DlocalSubscriptionPlanItem,
  type FeaturedPlanPriceItem,
  type PromoCodeItem,
  type Publication,
  type TravelService,
  type TravelServicePaymentItem,
} from "../shared/types";

const VISIBLE_SUBMISSIONS = 4;

function LoadedSubmissionsList({ rows }: { rows: ReactElement[] }) {
  const scrollable = rows.length > VISIBLE_SUBMISSIONS;
  const firstRows = useRef<HTMLDivElement>(null);
  const [visibleHeight, setVisibleHeight] = useState<number>();

  useLayoutEffect(() => {
    const group = firstRows.current;
    if (!scrollable || !group) return;

    const measure = () => setVisibleHeight(group.offsetHeight);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(group);
    return () => observer.disconnect();
  }, [scrollable]);

  return (
    <div
      role={scrollable ? "region" : undefined}
      aria-label={scrollable ? "Solicitudes cargadas" : undefined}
      tabIndex={scrollable ? 0 : undefined}
      className={scrollable ? "max-h-64 overflow-y-auto rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 [scrollbar-color:#94a3b8_transparent] [scrollbar-width:thin] [scrollbar-gutter:stable]" : undefined}
      style={scrollable ? { maxHeight: visibleHeight } : undefined}
    >
      <div ref={firstRows} className="flex flex-col gap-1.5">
        {rows.slice(0, VISIBLE_SUBMISSIONS)}
      </div>
      {scrollable && <div className="mt-1.5 flex flex-col gap-1.5">{rows.slice(VISIBLE_SUBMISSIONS)}</div>}
    </div>
  );
}

export default function UsersSection() {
  const { t } = useTranslation();
  const {
    publications,
    travelServices,
    setTravelServices,
    promoCodes,
    setPromoCodes,
    featuredPlanPrices,
    setFeaturedPlanPrices,
    dlocalSubscriptionPlans,
    setDlocalSubscriptionPlans,
    travelServicePayments,
    setTravelServicePayments,
    dashboardServiceHistory,
    countryCatalog,
    setConfirmDeleteModal,
    refreshResources,
  } = useAdminData();

  useRequireAdminResources([
    "publications",
    "travelServices",
    "dashboardHistory",
    "promoCodes",
    "featuredPlanPrices",
    "dlocalSubscriptionPlans",
    "travelServicePayments",
    "countries",
  ]);

  const [userTab, setUserTab] = useState<"oferentes" | "demandantes">("oferentes");
  const [userSearch, setUserSearch] = useState("");
  const [detailTravelService, setDetailTravelService] = useState<TravelService | null>(null);
  const [detailOriginalPublication, setDetailOriginalPublication] = useState<Publication | null>(null);
  const [detailPaymentEmail, setDetailPaymentEmail] = useState<string | null>(null);
  const [deletingPaymentBusy, setDeletingPaymentBusy] = useState(false);
  const [detailImageExpanded, setDetailImageExpanded] = useState<string | null>(null);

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
  const [priceRuleSubscriptionManualUrlDraft, setPriceRuleSubscriptionManualUrlDraft] = useState("");
  const [priceRuleShowUrlConfigDraft, setPriceRuleShowUrlConfigDraft] = useState(false);

  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentSectionTab, setPaymentSectionTab] = useState<"featured120" | "paid" | "pending" | "rejected" | "refunded">("featured120");

  useEffect(() => {
    if (priceRulePlanTypeDraft !== "featured_monthly") return;
    if (!priceRuleSubscriptionNameDraft) {
      setPriceRuleSubscriptionNameDraft(
        priceRuleCountryDraft && priceRuleCountryDraft !== "__ALL__"
          ? `Plan mensual ${priceRuleCountryDraft}`
          : "Plan mensual Travelgrin",
      );
    }
  }, [priceRuleCountryDraft, priceRulePlanTypeDraft, priceRuleSubscriptionNameDraft]);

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
  const activeUserDemandantes = userDemandantes.filter((item) => isActiveServiceLifecycle(serviceEffectiveStatus(item))).length;
  const oferentesPendientes = uniqueUserOferentes.filter((item) => serviceEffectiveStatus(item) === "pendiente").length;
  const oferentesAprobados = uniqueUserOferentes.filter((item) => serviceEffectiveStatus(item) === "aprobado").length;
  const oferentesRechazados = uniqueUserOferentes.filter((item) => serviceEffectiveStatus(item) === "rechazado").length;

  const demandanteHistoryRows = useMemo(
    () => dashboardServiceHistory.filter((item) => normalizeLifecycleStatus(item.taxonomyType) !== "oferente"),
    [dashboardServiceHistory],
  );
  const monthlyUserOferentes = uniqueUserOferentes.filter((item) => isCurrentMonthDate(item.createdAt)).length;
  const monthlyActiveUserOferentes = uniqueUserOferentes.filter(
    (item) => isActiveServiceLifecycle(serviceEffectiveStatus(item)) && isCurrentMonthDate(item.createdAt),
  ).length;
  const monthlyUserDemandantes = demandanteHistoryRows.filter((item) => isCurrentMonthDate(item.createdAt)).length;
  const monthlyActiveUserDemandantes = demandanteHistoryRows.filter(
    (item) => !item.isDeleted && isActiveServiceLifecycle(item.lifecycleStatus) && isCurrentMonthDate(item.createdAt),
  ).length;

  const selectedUsers = useMemo(
    () =>
      (userTab === "oferentes" ? userOferentes : userDemandantes).filter((item) => {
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
      }),
    [userTab, userOferentes, userDemandantes, userSearch],
  );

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
    return Array.from(grouped.values()).sort((a, b) => travelServiceActivityTime(b) - travelServiceActivityTime(a));
  }, [selectedUsers]);

  const serviceSubmissionCountsByEmail = useMemo(() => {
    const map = new Map<string, number>();
    travelServices.forEach((service) => {
      const email = providerRootEmail(service);
      if (!email) return;
      map.set(email, (map.get(email) ?? 0) + 1);
    });
    return map;
  }, [travelServices]);

  const visibleFeaturedPlanPrices = useMemo(
    () => featuredPlanPrices.filter((item) => item.planType !== "featured_monthly"),
    [featuredPlanPrices],
  );
  const visibleTravelServicePayments = useMemo(
    () => travelServicePayments.filter((item) => item.planType !== "featured_monthly"),
    [travelServicePayments],
  );

  const paymentCounts = useMemo(
    () => ({
      featured120: visibleTravelServicePayments.length,
      paid: visibleTravelServicePayments.filter((item) => item.status === "paid").length,
      pending: visibleTravelServicePayments.filter((item) => item.status === "pending" || item.status === "processing").length,
      rejected: visibleTravelServicePayments.filter((item) => item.status === "failed" || item.status === "cancelled").length,
      refunded: visibleTravelServicePayments.filter((item) => readRefundSnapshot(item.raw) !== "-").length,
    }),
    [visibleTravelServicePayments],
  );

  const paymentSections = useMemo(() => {
    const buildGroups = (items: TravelServicePaymentItem[]) => {
      const grouped = new Map<string, { email: string; label: string; latestAt: number; items: TravelServicePaymentItem[] }>();
      items.forEach((item) => {
        const email = String(item.payerEmail ?? "").trim().toLowerCase();
        if (!email) return;
        const relatedService = userOferentes.find((service) => String(service.email ?? "").trim().toLowerCase() === email);
        const current = grouped.get(email) ?? {
          email,
          label: relatedService ? providerDisplayName(relatedService) : email.split("@")[0] || email,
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
      { key: "featured120", title: "Movimientos de pago", items: buildGroups(visibleTravelServicePayments) },
      { key: "paid", title: "Pagos aceptados", items: buildGroups(visibleTravelServicePayments.filter((item) => item.status === "paid")) },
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
        [group.label, group.email].some((value) => String(value ?? "").toLowerCase().includes(query)),
      ),
    }));
  }, [paymentSearch, paymentSections]);

  const selectedPaymentSection =
    visiblePaymentSections.find((section) => section.key === paymentSectionTab) ?? visiblePaymentSections[0] ?? null;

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

  const refreshUsersData = async () => {
    await refreshResources(["travelServices", "travelServicePayments", "publications", "dashboardHistory"]);
  };

  async function deleteTravelService(id: string) {
    const service = travelServices.find((item) => item.id === id);
    const serviceExtra = parseTravelServiceExtra(service ?? ({} as any));
    const rootEmailKey = providerRootEmail(service ?? ({} as any)) || `service:${id}`;
    const nameByEmail = firstOferenteDisplayNameByEmail.get(rootEmailKey);
    const fallbackName = providerDisplayName(service ?? ({} as any));
    const name = nameByEmail || service?.email || fallbackName || "solicitud";
    const kind = providerRequestKindDisplayLabel(serviceExtra.requestKind) || "solicitud";
    const pubTitle = String(serviceExtra.publicationTitle ?? "").trim();

    setConfirmDeleteModal({
      isOpen: true,
      title: `Eliminar ${kind.toLowerCase()}`,
      message: `¿Seguro que querés eliminar la ${kind.toLowerCase()}${pubTitle ? ` "${pubTitle}"` : ""} de "${name}"? Solo se eliminará esta solicitud específica; las demás solicitudes y pagos aprobados del oferente no se tocarán.`,
      onConfirm: async () => {
        const remainingSameProvider = travelServices.filter(
          (item) => item.id !== id && providerRootEmail(item) === rootEmailKey,
        );
        setTravelServices((prev) => prev.filter((item) => item.id !== id));
        if (detailTravelService?.id === id) {
          setDetailTravelService(remainingSameProvider[0] ?? null);
          setDetailImageExpanded(null);
        }
        setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {} });
        try {
          const res = await api<{ ok?: boolean; error?: string }>(
            `/api/travel-services?id=${encodeURIComponent(id)}`,
            { method: "DELETE" },
          );
          if (res && res.ok === false) {
            throw new Error(res.error || "No se pudo eliminar la solicitud.");
          }
          toast.success("Solicitud eliminada correctamente.");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "No se pudo eliminar la solicitud.");
        } finally {
          await refreshUsersData();
        }
      },
    });
  }

  function deleteSinglePaymentRecord(payment: TravelServicePaymentItem) {
    const isPaid = String(payment.status ?? "").trim().toLowerCase() === "paid";
    const statusText = paymentStatusLabel(payment.status);
    const amountText = `${payment.currency || "USD"} ${payment.amount ?? "-"}`;
    const payer = payment.payerEmail || detailPaymentEmail || "este usuario";

    setConfirmDeleteModal({
      isOpen: true,
      title: isPaid ? "Eliminar registro de pago aceptado" : "Eliminar registro de pago",
      message: isPaid
        ? `ATENCIÓN: Este registro (${amountText} · ${payer}) figura como ACEPTADO. ¿Seguro que querés eliminarlo del historial de pagos? Esta acción no se puede deshacer.`
        : `¿Seguro que querés eliminar este registro de pago (${statusText} · ${amountText}) de ${payer}? Los demás pagos aprobados o pendientes de este usuario no se verán afectados.`,
      onConfirm: async () => {
        setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {} });
        setDeletingPaymentBusy(true);
        const remainingForEmail = travelServicePayments.filter(
          (item) =>
            item.id !== payment.id &&
            String(item.payerEmail ?? "").trim().toLowerCase() === String(detailPaymentEmail ?? "").trim().toLowerCase(),
        );
        setTravelServicePayments((prev) => prev.filter((item) => item.id !== payment.id));
        if (detailPaymentEmail && remainingForEmail.length === 0) {
          setDetailPaymentEmail(null);
        }
        try {
          const res = await api<{ ok?: boolean; deletedCount?: number; error?: string }>(
            "/api/admin/travel-service-payments",
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: payment.id }),
            },
          );
          if (res && res.ok === false) {
            throw new Error(res.error || "No se pudo eliminar el registro de pago.");
          }
          toast.success("Registro de pago eliminado.");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "No se pudo eliminar el registro de pago.");
        } finally {
          setDeletingPaymentBusy(false);
          await refreshUsersData();
        }
      },
    });
  }

  function deleteRejectedPaymentsForUser(email: string, label: string, count: number) {
    const normalizedEmail = String(email ?? "").trim().toLowerCase();
    if (!normalizedEmail || count <= 0) return;

    setConfirmDeleteModal({
      isOpen: true,
      title: `Eliminar pagos rechazados de ${label}`,
      message: `¿Seguro que querés eliminar ${count === 1 ? "el registro rechazado/cancelado" : `los ${count} registros rechazados/cancelados`} de "${label}" (${normalizedEmail})? Sus pagos aprobados, pendientes o reembolsos NO se eliminarán.`,
      onConfirm: async () => {
        setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {} });
        setDeletingPaymentBusy(true);
        const remainingAfter = travelServicePayments.filter(
          (item) =>
            !(
              String(item.payerEmail ?? "").trim().toLowerCase() === normalizedEmail &&
              isRejectedPaymentStatus(item.status)
            ),
        );
        setTravelServicePayments(remainingAfter);
        if (
          detailPaymentEmail &&
          detailPaymentEmail.toLowerCase() === normalizedEmail &&
          !remainingAfter.some((item) => String(item.payerEmail ?? "").trim().toLowerCase() === normalizedEmail)
        ) {
          setDetailPaymentEmail(null);
        }
        try {
          const res = await api<{ ok?: boolean; deletedCount?: number; error?: string }>(
            "/api/admin/travel-service-payments",
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: "all_rejected", email: normalizedEmail, onlyRejected: true }),
            },
          );
          if (res && res.ok === false) {
            throw new Error(res.error || "No se pudieron eliminar los pagos rechazados.");
          }
          const removed = Number(res?.deletedCount ?? count);
          toast.success(
            removed === 1
              ? "Se eliminó 1 registro rechazado/cancelado."
              : `Se eliminaron ${removed} registros rechazados/cancelados.`,
          );
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "No se pudieron eliminar los pagos rechazados.");
        } finally {
          setDeletingPaymentBusy(false);
          await refreshUsersData();
        }
      },
    });
  }

  function deleteAllRejectedPayments(totalCount: number) {
    if (totalCount <= 0) return;

    setConfirmDeleteModal({
      isOpen: true,
      title: "Eliminar todos los pagos rechazados/cancelados",
      message: `¿Seguro que querés eliminar TODOS los registros de pagos rechazados y cancelados (${totalCount} en total)? Solo se borrarán los intentos fallidos o cancelados; todos los pagos aprobados, pendientes y reembolsos quedarán intactos.`,
      onConfirm: async () => {
        setConfirmDeleteModal({ isOpen: false, title: "", message: "", onConfirm: () => {} });
        setDeletingPaymentBusy(true);
        setTravelServicePayments((prev) => prev.filter((item) => !isRejectedPaymentStatus(item.status)));
        try {
          const res = await api<{ ok?: boolean; deletedCount?: number; error?: string }>(
            "/api/admin/travel-service-payments",
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: "all_rejected", onlyRejected: true }),
            },
          );
          if (res && res.ok === false) {
            throw new Error(res.error || "No se pudieron eliminar los pagos rechazados.");
          }
          const removed = Number(res?.deletedCount ?? totalCount);
          toast.success(
            removed === 1
              ? "Se eliminó 1 registro rechazado/cancelado."
              : `Se eliminaron ${removed} registros rechazados/cancelados.`,
          );
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "No se pudieron eliminar los pagos rechazados.");
        } finally {
          setDeletingPaymentBusy(false);
          await refreshUsersData();
        }
      },
    });
  }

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
    await refreshUsersData();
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
    await refreshUsersData();
  };

  // --- Detail modals derived data ---
  const detailExtra = detailTravelService ? parseTravelServiceExtra(detailTravelService) : null;
  const submissionRows=providerSubmissionDetailRows(detailExtra);
  const isDetailDemandante = String(detailTravelService?.taxonomyType ?? "").toLowerCase() === "demandante";
  const detailSourcePublicationId = String(detailExtra?.sourcePublicationId ?? "").trim();
  const originalPubSummary = detailTravelService && detailSourcePublicationId
    ? publications.find((p) => p.id === detailSourcePublicationId) ?? null
    : null;

  useEffect(() => {
    if (!detailSourcePublicationId || !originalPubSummary?.adminListSummary) {
      setDetailOriginalPublication(null);
      return;
    }
    let cancelled = false;
    fetchFullPublication(originalPubSummary)
      .then((full) => {
        if (!cancelled) setDetailOriginalPublication(full);
      })
      .catch(() => {
        if (!cancelled) setDetailOriginalPublication(null);
      });
    return () => {
      cancelled = true;
    };
  }, [detailSourcePublicationId, originalPubSummary]);

  const originalPub =
    detailSourcePublicationId && detailOriginalPublication?.id === detailSourcePublicationId
      ? detailOriginalPublication
      : originalPubSummary;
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
    ...(detailCurrentPayment?.raw && typeof detailCurrentPayment.raw === "object" ? (detailCurrentPayment.raw as Record<string, unknown>) : {}),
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
    : detailPaymentEmail
      ? detailPaymentEmail.split("@")[0] || detailPaymentEmail
      : "";

  const detailPaymentPaidCount = detailPaymentItems.filter((item) => item.status === "paid").length;
  const detailPaymentPendingCount = detailPaymentItems.filter((item) => item.status === "pending" || item.status === "processing").length;
  const detailPaymentRejectedCount = detailPaymentItems.filter((item) => isRejectedPaymentStatus(item.status)).length;

  const renderDetailLink = (value: unknown) => {
    const raw = String(value ?? "").trim();
    if (!raw) return <span className="text-slate-400">-</span>;
    if (/^https?:\/\//i.test(raw)) {
      return (
        <a
          href={raw}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 break-all font-medium text-[#007D94] underline decoration-[#00A9C6]/40 underline-offset-2 hover:text-[#005f70]"
        >
          <span>{raw}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
        </a>
      );
    }
    return <span className="break-all text-slate-800">{raw}</span>;
  };

  // --- Price rules & Promo codes ---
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
          manualSubscribeUrl: priceRuleProviderModeDraft === "manual" ? priceRuleSubscriptionManualUrlDraft || null : null,
        };
        const response = await api<{ ok: true; items: DlocalSubscriptionPlanItem[]; priceItems: FeaturedPlanPriceItem[] }>(
          "/api/admin/dlocal-subscription-plans",
          {
            method: priceRuleSubscriptionPlanIdDraft ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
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
    setPriceRuleCountryDraft(item.isDefault ? "__ALL__" : item.country ?? "");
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
              const response = await api<{ ok: true; items: FeaturedPlanPriceItem[] }>(
                `/api/admin/featured-plan-prices?id=${encodeURIComponent(id)}`,
                { method: "DELETE" },
              );
              setFeaturedPlanPrices(Array.isArray(response.items) ? response.items : []);
            }
          } else {
            const response = await api<{ ok: true; items: FeaturedPlanPriceItem[] }>(
              `/api/admin/featured-plan-prices?id=${encodeURIComponent(id)}`,
              { method: "DELETE" },
            );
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
        ? /^\d{4}-\d{2}-\d{2}$/.test(promoExpiresDraft)
          ? `${promoExpiresDraft}T00:00`
          : promoExpiresDraft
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
          const response = await api<{ ok: true; items: PromoCodeItem[] }>(
            `/api/admin/promo-codes?id=${encodeURIComponent(id)}`,
            { method: "DELETE" },
          );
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

  const detailTravelServiceModal = detailTravelService ? (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={() => { setDetailTravelService(null); setDetailImageExpanded(null); }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00A9C6]/15 to-cyan-100 text-[#007D94]">
              {isDetailDemandante ? <UserRound className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-lg font-bold text-slate-900 sm:text-xl">
                  {isDetailDemandante
                    ? "Detalle completo del demandante"
                    : detailTravelService.name || String(detailExtra?.name ?? "") || "Detalle completo del oferente"}
                </h3>
                <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${detailStatusBadgeClass(detailVisibleStatus)}`}>
                  {detailVisibleStatus}
                </span>
                {!isDetailDemandante ? (
                  <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#007D94]">
                    {normalizeProviderPlanLabel(detailExtra?.requestedPlan ?? detailExtra?.planType, detailExtra)}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {detailTravelService.email || "-"}
                {!isDetailDemandante ? ` · ${providerRequestKindDisplayLabel(detailExtra?.requestKind)}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setDetailTravelService(null); setDetailImageExpanded(null); }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
            <span>Cerrar</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {isDetailDemandante ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="grid gap-4 text-sm text-slate-700 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Email</div>
                  <div className="mt-0.5 break-all font-medium text-slate-900">{detailTravelService.email || "-"}</div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Estado</div>
                  <div className="mt-0.5 font-medium text-slate-900">{serviceEffectiveStatus(detailTravelService)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">País de pasaporte</div>
                  <div className="mt-0.5 font-medium text-slate-900">{detailTravelService.country || "-"}</div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Destino</div>
                  <div className="mt-0.5 font-medium text-slate-900">{detailTravelService.destinationCountry || "-"}</div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Categoría</div>
                  <div className="mt-0.5 font-medium text-slate-900">{normalizeStringArray((detailExtra?.category as string[] | string | undefined) ?? detailTravelService.category).join(", ") || "-"}</div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 sm:col-span-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">¿Qué está buscando?</div>
                  <div className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{String(detailExtra?.whatSearching ?? "") || "-"}</div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 sm:col-span-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">¿Qué le da dudas o preocupa?</div>
                  <div className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{String(detailExtra?.whatStop ?? "") || "-"}</div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Fecha</div>
                  <div className="mt-0.5 font-medium text-slate-900">{detailTravelService.createdAt ? new Date(detailTravelService.createdAt).toLocaleDateString("es-AR") : "-"}</div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Top 2-column summary: Solicitud + Pago */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                  <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <FileText className="h-4 w-4 text-[#00A9C6]" />
                      <span>Solicitud</span>
                    </div>
                    <span className="max-w-[190px] truncate rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-500" title={detailTravelService.id}>
                      {detailTravelService.id}
                    </span>
                  </div>
                  <div className="grid gap-x-4 gap-y-3 text-xs sm:grid-cols-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Nombre</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{detailTravelService.name || String(detailExtra?.name ?? "-")}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Email</div>
                      <div className="mt-0.5 break-all font-medium text-slate-800">{detailTravelService.email || "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Teléfono</div>
                      <div className="mt-0.5 font-medium text-slate-800">{detailTravelService.phone || String(detailExtra?.phone ?? "-")}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Tipo de solicitud</div>
                      <div className="mt-0.5 font-medium text-slate-800">{providerRequestKindDisplayLabel(detailExtra?.requestKind)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Plan solicitado</div>
                      <div className="mt-0.5 font-semibold text-[#007D94]">{normalizeProviderPlanLabel(detailExtra?.requestedPlan ?? detailExtra?.planType, detailExtra)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Plan anterior</div>
                      <div className="mt-0.5 font-medium text-slate-700">{detailExtra?.previousPlan ? normalizeProviderPlanLabel(detailExtra?.previousPlan, detailExtra) : "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Creada</div>
                      <div className="mt-0.5 font-medium text-slate-700">{detailTravelService.createdAt ? new Date(detailTravelService.createdAt).toLocaleString("es-AR") : "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t("admin.request.updatedAt")}</div>
                      <div className="mt-0.5 font-medium text-slate-700">{detailExtra?.statusUpdatedAt ? new Date(String(detailExtra.statusUpdatedAt)).toLocaleString("es-AR") : "-"}</div>
                    </div>
                    {detailResubmittedAt ? (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t("admin.request.resubmittedAt")}</div>
                        <div className="mt-0.5 font-medium text-amber-700">{new Date(detailResubmittedAt).toLocaleString("es-AR")}</div>
                      </div>
                    ) : null}
                    {String(detailExtra?.statusReason ?? "").trim() ? (
                      <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 sm:col-span-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">{t("admin.request.reason")}</div>
                        <div className="mt-0.5 text-xs text-amber-950">{String(detailExtra?.statusReason)}</div>
                      </div>
                    ) : null}
                    {detailExtra?.sourceServiceId ? (
                      <div className="sm:col-span-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Origen</div>
                        <div className="mt-0.5 break-all font-mono text-[11px] text-slate-600">{normalizeVisibleText(`solicitud/publicación ${String(detailExtra.sourceServiceId)}`)}</div>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                  <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span>Pago</span>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${paymentStatusClasses(detailCurrentPayment?.status ?? detailExtra?.paymentStatus ?? "-")}`}>
                      {paymentStatusLabel(detailCurrentPayment?.status ?? detailExtra?.paymentStatus ?? "-")}
                    </span>
                  </div>
                  <div className="grid gap-x-4 gap-y-3 text-xs sm:grid-cols-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Monto</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900">
                        {detailCurrentPayment?.amount !== null && detailCurrentPayment?.amount !== undefined
                          ? `${String(detailCurrentPayment?.currency ?? "USD")} ${String(detailCurrentPayment?.amount)}`
                          : "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">dLocal payment ID</div>
                      <div className="mt-0.5 break-all font-mono text-[11px] text-slate-700">{detailCurrentPayment?.providerPaymentId || "-"}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t("admin.request.paymentReference")}</div>
                      <div className="mt-0.5 break-all font-mono text-[11px] text-slate-700">{detailCurrentPayment?.externalReference || "-"}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cupón</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-medium text-slate-800">
                        <span>{String(detailCurrentPayment?.promoCode ?? detailExtra?.promoCode ?? "").trim() || "-"}</span>
                        {detailExtra?.promoMeta && typeof detailExtra.promoMeta === "object" ? (
                          <span className="rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-[#007D94]">
                            {(detailExtra.promoMeta as any).customPrice !== null && (detailExtra.promoMeta as any).customPrice !== undefined ? `Base: $${(detailExtra.promoMeta as any).customPrice}` : ""}
                            {(detailExtra.promoMeta as any).discountPercent ? `${(detailExtra.promoMeta as any).customPrice !== null && (detailExtra.promoMeta as any).customPrice !== undefined ? " · " : ""}${(detailExtra.promoMeta as any).discountPercent}% desc` : ""}
                            {(detailExtra.promoMeta as any).durationDays ? ` · ${(detailExtra.promoMeta as any).durationDays} días` : ""}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  {String(detailTravelService.status ?? "").trim().toLowerCase() === "needs_info" && detailResumeUrl ? (
                    <div className="mt-3 rounded-xl border border-cyan-200 bg-cyan-50 p-2.5 text-xs text-cyan-900">
                      <span className="font-semibold">{t("admin.request.resumeLink")}:</span>{" "}
                      <span className="break-all font-mono text-[11px]">{detailResumeUrl}</span>
                    </div>
                  ) : null}
                  {String(detailExtra?.monthlySubscriptionStatus ?? "").trim().toLowerCase() === "cancelled" ? (
                    <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 p-2.5 text-xs text-violet-900">
                      <b>Suscripción mensual cancelada:</b> esta publicación queda activa hasta {detailExtra?.expirationAt ? new Date(String(detailExtra.expirationAt)).toLocaleString("es-AR") : "su vencimiento actual"} y después queda pausada si no se reactiva.
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Refund Card */}
              {String(detailCurrentRefund.refundStatus ?? "").trim() ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-sm font-bold text-amber-950">Reembolso</div>
                    <span className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      {refundStatusLabel(detailCurrentRefund.refundStatus)}
                    </span>
                  </div>
                  <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80">{t("admin.request.refundAmount")}</div>
                      <div className="mt-0.5 font-semibold text-amber-950">{String(detailCurrentRefund.refundCurrency ?? detailCurrentPayment?.currency ?? "-")} {String(detailCurrentRefund.refundAmount ?? detailCurrentPayment?.amount ?? "-")}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80">Refund ref</div>
                      <div className="mt-0.5 break-all font-mono text-[11px] text-amber-950">{String(detailCurrentRefund.refundProviderReference ?? "-") || "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80">Solicitado</div>
                      <div className="mt-0.5 text-amber-950">{detailCurrentRefund.refundRequestedAt ? new Date(String(detailCurrentRefund.refundRequestedAt)).toLocaleString("es-AR") : "-"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700/80">Procesando</div>
                      <div className="mt-0.5 text-amber-950">{detailCurrentRefund.refundProcessingAt ? new Date(String(detailCurrentRefund.refundProcessingAt)).toLocaleString("es-AR") : "-"}</div>
                    </div>
                    {String(detailCurrentRefund.refundProviderError ?? "").trim() ? (
                      <div className="sm:col-span-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">{t("admin.request.providerError")}</div>
                        <div className="mt-0.5 text-rose-800">{String(detailCurrentRefund.refundProviderError)}</div>
                      </div>
                    ) : null}
                  </div>
                  {String(detailCurrentRefund.refundStatus ?? "").trim().toLowerCase() === "refund_processing" ? (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-white/80 p-2.5 text-xs text-amber-900">
                      {t("providerPortal.refund.pendingNotice")}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Datos enviados */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <MapPinned className="h-4 w-4 text-[#00A9C6]" />
                    <span>Datos enviados por el oferente</span>
                  </div>
                  <div className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    Precio:{" "}
                    {detailExtra?.priceNegotiable===true?"A convenir":detailExtra?.price?`${String(detailExtra.currency??"")} ${String(detailExtra.price)}${detailExtra.pricePeriod?" / "+({month:"Mes",week:"Semana",day:"Día",year:"Año",once:"Pago único",person:"Persona"} as Record<string,string>)[String(detailExtra.pricePeriod)]:""}`:"Sin monto informado"}
                  </div>
                </div>

                <div className="mb-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Título de la publicación</div>
                  <div className="mt-1 text-base font-bold text-slate-900">{String(detailExtra?.publicationTitle ?? "-")}</div>
                  {originalPub && originalPub.title !== detailExtra?.publicationTitle ? (
                    <div className="mt-1 text-xs text-rose-600 line-through">Actual: {originalPub.title || "-"}</div>
                  ) : null}
                </div>

                <div className="grid gap-3.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Tipo de perfil</div>
                    <div className="mt-1 font-medium text-slate-800">{normalizeStringArray((detailExtra?.typeProfile as string[] | string | undefined) ?? detailTravelService.typeProfile).join(", ") || "-"}</div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Categorías</div>
                    <div className="mt-1 font-medium text-slate-800">{normalizeStringArray((detailExtra?.category as string[] | string | undefined) ?? detailTravelService.category).join(", ") || "-"}</div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Actividad</div>
                    <div className="mt-1 font-medium text-slate-800">{normalizeStringArray((detailExtra?.activity as string[] | string | undefined) ?? detailTravelService.activity).join(", ") || "-"}</div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Modalidad</div>
                    <div className="mt-1 font-medium text-slate-800">{normalizeStringArray((detailExtra?.modality as string[] | string | undefined) ?? detailTravelService.modality).join(", ") || "-"}</div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Idiomas</div>
                    <div className="mt-1 font-medium text-slate-800">{normalizeStringArray((detailExtra?.languages as string[] | string | undefined) ?? detailTravelService.languages).join(", ") || "-"}</div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Destino / Ciudad</div>
                    <div className="mt-1 font-medium text-slate-800">
                      {detailTravelService.destinationCountry || "-"}
                      {detailTravelService.city || detailExtra?.city ? ` · ${detailTravelService.city || String(detailExtra?.city ?? "")}` : ""}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Sede principal</div>
                    <div className="mt-1 font-medium text-slate-800">{detailTravelService.headquarterCountry || String(detailExtra?.headquarterCountry ?? "-")}</div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 sm:col-span-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Tipos de viajeros</div>
                    <div className="mt-1 font-medium text-slate-800">
                      {receivingModeLabel(detailExtra?.receivingCountriesMode)}
                      {normalizeStringArray(detailExtra?.receivingCountries).length
                        ? ` (${normalizeStringArray(detailExtra?.receivingCountries).join(", ")})`
                        : ""}
                    </div>
                  </div>
                </div>

                {!isDetailDemandante&&submissionRows.length>0&&<div className="mt-4 rounded-xl border border-cyan-100 bg-white p-3"><h3 className="mb-3 text-sm font-semibold text-[#273166]">Respuestas y detalles de la oferta</h3><dl className="grid gap-3 sm:grid-cols-2">{submissionRows.map((row,index)=><div key={index} className="min-w-0 rounded-lg bg-slate-50 p-2.5"><dt className="text-xs font-semibold text-slate-600">{row.label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-900">{row.value}</dd></div>)}</dl></div>}

                {/* Contact & Links */}
                <div className="mt-4 grid gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Web / Red</div>
                    <div className="mt-0.5">{renderDetailLink(detailTravelService.website)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Enlace WhatsApp</div>
                    <div className="mt-0.5">{renderDetailLink(detailExtra?.whatsappLink)}</div>
                    {originalPub && String((originalPub.socialLinks as any)?.whatsapp ?? "").trim() !== String(detailExtra?.whatsappLink ?? "").trim() ? (
                      <div className="mt-0.5 text-[11px] text-rose-600 line-through">Actual: {String((originalPub.socialLinks as any)?.whatsapp ?? "-")}</div>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Enlace Profesional / LinkedIn</div>
                    <div className="mt-0.5">{renderDetailLink(detailExtra?.professionalLink)}</div>
                    {originalPub && String((originalPub.socialLinks as any)?.linkedin ?? "").trim() !== String(detailExtra?.professionalLink ?? "").trim() ? (
                      <div className="mt-0.5 text-[11px] text-rose-600 line-through">Actual: {String((originalPub.socialLinks as any)?.linkedin ?? "-")}</div>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Contacto Viajero / Web</div>
                    <div className="mt-0.5">{renderDetailLink(detailExtra?.travelerContactLink)}</div>
                    {originalPub && String((originalPub.socialLinks as any)?.web ?? "").trim() !== String(detailExtra?.travelerContactLink ?? "").trim() ? (
                      <div className="mt-0.5 text-[11px] text-rose-600 line-through">Actual: {String((originalPub.socialLinks as any)?.web ?? "-")}</div>
                    ) : null}
                  </div>
                </div>

                {/* Content descriptions */}
                <div className="mt-4 space-y-3 text-xs">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Descripción</div>
                    <div className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{detailTravelService.contanos || "-"}</div>
                    {originalPub && originalPub.description !== detailTravelService.contanos ? (
                      <div className="mt-2 max-h-24 overflow-y-auto border-l-2 border-rose-300 pl-2.5 text-xs text-rose-600 line-through">Actual: {originalPub.description || "-"}</div>
                    ) : null}
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-3.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700/80">Incluye</div>
                      <div className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">{String(detailExtra?.included ?? "").trim() || "-"}</div>
                      {originalPub && String((originalPub.fields as any)?.included ?? "").trim() !== String(detailExtra?.included ?? "").trim() ? (
                        <div className="mt-1.5 max-h-20 overflow-y-auto border-l-2 border-rose-300 pl-2 text-[11px] text-rose-600 line-through">Actual: {String((originalPub.fields as any)?.included ?? "-")}</div>
                      ) : null}
                    </div>
                    <div className="rounded-xl border border-rose-100 bg-rose-50/30 p-3.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-700/80">No incluye</div>
                      <div className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">{String(detailExtra?.notIncluded ?? "").trim() || "-"}</div>
                      {originalPub && String((originalPub.fields as any)?.notIncluded ?? "").trim() !== String(detailExtra?.notIncluded ?? "").trim() ? (
                        <div className="mt-1.5 max-h-20 overflow-y-auto border-l-2 border-rose-300 pl-2 text-[11px] text-rose-600 line-through">Actual: {String((originalPub.fields as any)?.notIncluded ?? "-")}</div>
                      ) : null}
                    </div>
                  </div>

                  {originalPub && (
                    originalPub.price !== detailExtra?.price ||
                    originalPub.currency !== detailExtra?.currency ||
                    String((originalPub.fields as any)?.pricePeriod ?? "") !== String(detailExtra?.pricePeriod ?? "") ||
                    Boolean((originalPub.fields as any)?.priceNegotiable) !== Boolean(detailExtra?.priceNegotiable)
                  ) ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs text-rose-700 line-through">
                      Precio actual: {originalPub.price ? `${originalPub.currency} ${originalPub.price} / ${String((originalPub.fields as any)?.pricePeriod === "person" ? "Persona" : "Mes")}` : "Gratis / No especificado"}
                      {Boolean((originalPub.fields as any)?.priceNegotiable) ? " (Negociable)" : ""}
                    </div>
                  ) : null}

                  {Array.isArray(detailExtra?.priceByCurrency) && detailExtra.priceByCurrency.length > 0 ? (
                    <div className="text-xs text-slate-500">
                      <b>Precios alternativos:</b> {detailExtra.priceByCurrency.map((p: any) => `${p.currency} ${p.amount}`).join(", ")}
                    </div>
                  ) : null}

                  {(String(detailExtra?.whatSearching ?? "").trim() || String(detailExtra?.whatStop ?? "").trim()) ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">¿Qué está buscando?</div>
                        <div className="mt-1 text-xs text-slate-700">{String(detailExtra?.whatSearching ?? "") || "-"}</div>
                      </div>
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">¿Qué lo frena o preocupa?</div>
                        <div className="mt-1 text-xs text-slate-700">{String(detailExtra?.whatStop ?? "") || "-"}</div>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Logo & Gallery */}
                <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-[auto_1fr]">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Logo del oferente</div>
                    <div className="mt-2 flex items-center gap-3">
                      {detailExtra?.providerLogo ? (
                        <div className="text-center">
                          <img
                            src={String(detailExtra.providerLogo)}
                            alt="Logo propuesto"
                            referrerPolicy="no-referrer"
                            className="h-16 w-16 rounded-xl border border-slate-200 bg-white object-cover"
                          />
                          <div className="mt-1 text-[10px] font-medium text-slate-500">Propuesto</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Sin logo</span>
                      )}
                      {originalPub && originalPub.providerLogo && String(originalPub.providerLogo).trim() !== String(detailExtra?.providerLogo ?? "").trim() ? (
                        <div className="border-l border-rose-200 pl-3 text-center">
                          <img
                            src={String(originalPub.providerLogo)}
                            alt="Logo actual"
                            referrerPolicy="no-referrer"
                            className="h-16 w-16 rounded-xl border border-rose-200 bg-white object-cover opacity-60"
                          />
                          <div className="mt-1 text-[10px] font-medium text-rose-600">Actual</div>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Imágenes propuestas en solicitud</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {originalPub && imagesAreIdentical ? (
                        <span className="col-span-full text-xs text-slate-500">No se modificaron las imágenes.</span>
                      ) : normalizeStringArray(detailExtra?.images).length ? (
                        normalizeStringArray(detailExtra?.images).map((img, idx) => (
                          <button
                            key={`${idx}-${img.slice(0, 20)}`}
                            type="button"
                            onClick={() => setDetailImageExpanded(img)}
                            className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                          >
                            <img
                              src={img}
                              alt={`imagen-oferente-${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-24 w-full object-cover transition duration-200 group-hover:scale-105"
                            />
                          </button>
                        ))
                      ) : (
                        <span className="col-span-full text-xs text-slate-400">No se enviaron imágenes nuevas.</span>
                      )}
                    </div>

                    {originalPub ? (
                      <div className="mt-3 border-t border-slate-200/70 pt-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Imágenes actuales de la publicación activa</div>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {Array.isArray(originalPub.images) && originalPub.images.length ? (
                            originalPub.images.map((img: any, idx: number) => (
                              <button
                                key={`orig-img-${idx}`}
                                type="button"
                                onClick={() => setDetailImageExpanded(String(img))}
                                className="group overflow-hidden rounded-xl border border-slate-200 bg-white"
                              >
                                <img
                                  src={String(img)}
                                  alt={`original-${idx}`}
                                  referrerPolicy="no-referrer"
                                  className="h-20 w-full object-cover transition duration-200 group-hover:scale-105"
                                />
                              </button>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Publicaciones vinculadas */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">Publicaciones vinculadas</div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{detailLinkedPublications.length}</span>
                </div>
                {detailLinkedPublications.length ? (
                  <div className="mt-3 space-y-2">
                    {detailLinkedPublications.map((publication) => {
                      const metrics = readPublicationAnalytics(publication);
                      return (
                        <div key={`linked-${publication.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">{formatPublicationCode(publication)}</span>
                              <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-[#007D94]">
                                {normalizeVisibleText(linkedPublicationPlanLabel(publication))}
                              </span>
                              <span className="font-semibold text-slate-900">{normalizeVisibleText(publication.title || "Sin título")}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">{normalizeVisibleText(publication.publisherName || "Sin oferente")}</div>
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                            <span className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5">Visitas: <b>{metrics.views}</b></span>
                            <span className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5">Leads: <b>{metrics.leads}</b></span>
                            <span className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5">Fav: <b>{metrics.favorites}</b></span>
                            <span className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5">Comp: <b>{metrics.shares}</b></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-slate-500">Este oferente todavía no tiene publicaciones vinculadas.</div>
                )}
              </div>

              {/* Historial de solicitudes del oferente */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">Historial de solicitudes del oferente</div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">{detailRelatedServices.length} solicitud(es)</span>
                </div>
                {detailRelatedServices.length > 1 ? (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/80 p-3 text-xs text-sky-900">
                    <span className="text-base leading-none">📌</span>
                    <div>
                      <span className="font-bold">Múltiples solicitudes ({detailRelatedServices.length}):</span>{" "}
                      Hacé clic en cualquiera de las tarjetas para inspeccionar su detalle o eliminar solo la solicitud que necesites.
                    </div>
                  </div>
                ) : null}
                <div className="space-y-2.5">
                  {detailRelatedServices.map((service) => {
                    const extra = parseTravelServiceExtra(service);
                    const payment = detailRelatedPayments.find((item) => item.serviceId === service.id);
                    const currentStatus = serviceEffectiveStatus(service);
                    const canReviewUpdatedSubmission = isReviewableTravelService(service, extra);
                    const refundData = parseRefundSnapshot({
                      ...(payment?.raw && typeof payment.raw === "object" ? (payment.raw as Record<string, unknown>) : {}),
                      ...extra,
                    });
                    const refundStatus = String(refundData.refundStatus ?? "").trim().toLowerCase();
                    const canHandleRefund =
                      ["refund_requested", "refund_reviewing"].includes(refundStatus) &&
                      paymentConfirmedForRefund(payment?.status ?? extra.paymentStatus ?? "");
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
                        className={`cursor-pointer rounded-2xl border p-3.5 text-xs text-slate-700 outline-none transition hover:border-[#00A9C6]/70 focus:ring-2 focus:ring-[#00A9C6]/30 ${
                          isSelectedHistory
                            ? "border-[#00A9C6] bg-cyan-50/60 shadow-[0_0_0_3px_rgba(0,169,198,0.12)]"
                            : "border-slate-200 bg-slate-50/60 hover:bg-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-semibold text-slate-900">
                              {normalizeProviderPlanLabel(extra.requestedPlan ?? extra.publicationPlan, extra)}
                            </span>
                            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-slate-700">
                              {providerRequestKindDisplayLabel(extra.requestKind)}
                            </span>
                            <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${detailStatusBadgeClass(currentStatus)}`}>
                              {currentStatus === "falta info" && extra.resubmittedAt ? t("providerPortal.status.resubmittedForReview") : currentStatus}
                            </span>
                            <span className={`rounded-full px-2.5 py-0.5 font-semibold ${paymentStatusClasses(payment?.status ?? extra.paymentStatus ?? "-")}`}>
                              Pago: {paymentStatusLabel(payment?.status ?? extra.paymentStatus ?? "-")}
                            </span>
                            {refundStatus ? (
                              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800">
                                {refundStatusLabel(refundStatus)}
                              </span>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void deleteTravelService(service.id);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700"
                            title="Eliminar esta solicitud"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>

                        <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-900">
                          <span className="mr-1.5 text-[#007D94]">Publicación propuesta:</span>
                          <span>&ldquo;{pubTitle}&rdquo;</span>
                        </div>

                        <div className="mt-2.5 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                          <div className="truncate"><b>ID solicitud:</b> <span className="font-mono text-[11px] text-slate-600">{service.id}</span></div>
                          <div><b>Fecha:</b> {service.createdAt ? new Date(service.createdAt).toLocaleString("es-AR") : "-"}</div>
                          <div><b>Plan anterior:</b> {extra.previousPlan ? normalizeProviderPlanLabel(extra.previousPlan, extra) : "-"}</div>
                          <div className="truncate"><b>Ref. pago:</b> <span className="font-mono text-[11px] text-slate-600">{payment?.externalReference || "-"}</span></div>
                          {String(extra.statusReason ?? "").trim() ? <div><b>{t("admin.request.reason")}:</b> {String(extra.statusReason)}</div> : null}
                          {extra.statusUpdatedAt ? <div><b>{t("admin.request.updatedAt")}:</b> {new Date(String(extra.statusUpdatedAt)).toLocaleString("es-AR")}</div> : null}
                        </div>

                        {refundStatus ? (
                          <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                            <div><b>{t("admin.request.refundAmount")}:</b> {String(refundData.refundCurrency ?? payment?.currency ?? "-")} {String(refundData.refundAmount ?? payment?.amount ?? "-")}</div>
                            {String(refundData.refundAdminReason ?? "").trim() ? <div><b>Motivo admin:</b> {String(refundData.refundAdminReason)}</div> : null}
                            {String(refundData.refundProviderError ?? "").trim() ? <div><b>{t("admin.request.providerError")}:</b> {String(refundData.refundProviderError)}</div> : null}
                          </div>
                        ) : null}
                        {refundStatus === "refund_processing" ? (
                          <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                            {t("providerPortal.refund.pendingNotice")}
                          </div>
                        ) : null}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {isSelectedHistory ? (
                            <span className="inline-flex items-center rounded-lg border border-[#00A9C6]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#007D94]">
                              Visualizando ahora
                            </span>
                          ) : null}
                          {canReviewUpdatedSubmission ? (
                            <>
                              <button type="button" onClick={(event) => { event.stopPropagation(); void updateTravelServiceStatus(service.id, "aprobado"); }} className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 transition hover:bg-emerald-100">Aprobar esta solicitud</button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); void updateTravelServiceStatus(service.id, "rechazado"); }} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 font-semibold text-rose-800 transition hover:bg-rose-100">Rechazar</button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); void updateTravelServiceStatus(service.id, "falta info"); }} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 transition hover:bg-amber-100">Falta info</button>
                            </>
                          ) : null}
                          {canHandleRefund ? (
                            <>
                              {refundStatus === "refund_requested" ? (
                                <button type="button" onClick={(event) => { event.stopPropagation(); void updateRefundStatus(service.id, "review"); }} className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-medium hover:bg-amber-50">Revisar refund</button>
                              ) : null}
                              <button type="button" onClick={(event) => { event.stopPropagation(); void updateRefundStatus(service.id, "reject"); }} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-medium hover:bg-rose-50">Rechazar refund</button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); void updateRefundStatus(service.id, "approve_and_execute"); }} className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 font-medium hover:bg-emerald-50">Aprobar y ejecutar refund</button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {detailImageExpanded ? (
          <div className="fixed inset-0 z-[320] grid place-items-center bg-black/75 p-4" onClick={() => setDetailImageExpanded(null)}>
            <div className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl border border-white/20 bg-black/40" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setDetailImageExpanded(null)}
                className="absolute right-3 top-3 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
                aria-label="Cerrar imagen"
              >
                <X className="h-5 w-5" />
              </button>
              <img src={detailImageExpanded} alt="imagen ampliada" referrerPolicy="no-referrer" className="max-h-[90vh] w-auto max-w-[95vw] object-contain" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  ) : null;

  const detailPaymentModal = detailPaymentEmail ? (
    <div
      className="fixed inset-0 z-[310] flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={() => setDetailPaymentEmail(null)}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-bold text-slate-900 sm:text-xl">{detailPaymentLabel}</h3>
              <p className="truncate text-xs text-slate-500">{detailPaymentEmail}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {detailPaymentRejectedCount > 0 ? (
                <button
                  type="button"
                  disabled={deletingPaymentBusy}
                  onClick={() => deleteRejectedPaymentsForUser(detailPaymentEmail, detailPaymentLabel, detailPaymentRejectedCount)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Eliminar rechazados ({detailPaymentRejectedCount})</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setDetailPaymentEmail(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">Movimientos: {detailPaymentItems.length}</span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">Aceptados: {detailPaymentPaidCount}</span>
            <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">Pendientes: {detailPaymentPendingCount}</span>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">Rechazados/Cancelados: {detailPaymentRejectedCount}</span>
          </div>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-6">
          {detailPaymentItems.map((item) => {
            const linkedService =
              detailPaymentServices.find((service) => service.id === item.serviceId) ||
              travelServices.find((service) => service.id === item.serviceId || String(service.id) === String(item.serviceId)) ||
              (item.serviceId
                ? ({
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
                  } as unknown as TravelService)
                : null);

            const linkedExtra = linkedService ? parseTravelServiceExtra(linkedService) : {};
            const canReviewUpdatedSubmission = linkedService ? isReviewableTravelService(linkedService, linkedExtra) : false;
            const refundData = parseRefundSnapshot({
              ...(item.raw && typeof item.raw === "object" ? (item.raw as Record<string, unknown>) : {}),
              ...linkedExtra,
            });
            const refundStatus = String(refundData.refundStatus ?? "").trim().toLowerCase();
            const canHandleRefund =
              Boolean(linkedService) &&
              ["refund_requested", "refund_reviewing"].includes(refundStatus) &&
              paymentConfirmedForRefund(item.status);

            const normalizedPaymentStatus = String(item.status ?? "").trim().toLowerCase();
            const leftBorderAccent =
              normalizedPaymentStatus === "paid"
                ? "border-l-emerald-500"
                : normalizedPaymentStatus === "processing"
                  ? "border-l-amber-500"
                  : isRejectedPaymentStatus(normalizedPaymentStatus)
                    ? "border-l-rose-500"
                    : "border-l-sky-500";
            const dlocalCalloutTone =
              normalizedPaymentStatus === "paid"
                ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                : isRejectedPaymentStatus(normalizedPaymentStatus)
                  ? "border-rose-200 bg-rose-50/60 text-rose-900"
                  : "border-slate-200 bg-slate-50 text-slate-700";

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
              <div
                key={`detail-payment-${item.id}`}
                className={`rounded-2xl border border-slate-200/90 border-l-4 ${leftBorderAccent} bg-white p-4 text-xs text-slate-700 shadow-sm`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 font-semibold text-white">
                      {item.planType === "featured_monthly" ? "Plan mensual" : "Destacado 120 días"}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-slate-700">
                      {item.paymentType === "monthly" ? "Suscripción" : "Pago único"}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-bold text-slate-900">
                      {item.currency || "-"} {item.amount ?? "-"}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ${paymentStatusClasses(item.status)}`}>
                      {paymentStatusLabel(item.status)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={deletingPaymentBusy}
                    onClick={() => deleteSinglePaymentRecord(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                    title="Eliminar este registro de pago"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>

                <div className="mt-3 grid gap-x-4 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Fecha</div>
                    <div className="mt-0.5 font-medium text-slate-800">{item.createdAt ? new Date(item.createdAt).toLocaleString("es-AR") : "-"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Pago dLocal</div>
                    <div className="mt-0.5 break-all font-mono text-[11px] text-slate-700">{item.providerPaymentId || "-"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Cupón</div>
                    <div className="mt-0.5 font-medium text-slate-800">{String(item.promoCode ?? linkedExtra.promoCode ?? "").trim() || "-"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Pagado</div>
                    <div className="mt-0.5 font-medium text-slate-800">{item.paidAt ? new Date(item.paidAt).toLocaleString("es-AR") : "-"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Retorno</div>
                    <div className="mt-0.5 font-medium text-slate-800">{item.returnStatus || "-"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Tipo de solicitud</div>
                    <div className="mt-0.5 font-medium text-slate-800">{providerRequestKindDisplayLabel(linkedExtra.requestKind)}</div>
                  </div>
                  <div className="grid gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Solicitud: </span>
                      <span className="break-all font-mono text-[11px] text-slate-600">{item.serviceId}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Referencia: </span>
                      <span className="break-all font-mono text-[11px] text-slate-600">{item.externalReference || "-"}</span>
                    </div>
                  </div>
                </div>

                <div className={`mt-3 rounded-xl border p-2.5 text-xs ${dlocalCalloutTone}`}>
                  <b>Informe dLocal Go:</b> {getDlocalGoHumanExplanation(item.status, item.returnStatus)}
                </div>

                {refundStatus ? (
                  <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <div><b>Reembolso:</b> {refundStatusLabel(refundStatus)}</div>
                      <div><b>Monto:</b> {String(refundData.refundCurrency ?? item.currency ?? "-")} {String(refundData.refundAmount ?? item.amount ?? "-")}</div>
                      <div><b>Refund ref:</b> <span className="font-mono text-[11px]">{String(refundData.refundProviderReference ?? "-") || "-"}</span></div>
                    </div>
                    {String(refundData.refundAdminReason ?? "").trim() ? <div className="mt-1"><b>Motivo admin:</b> {String(refundData.refundAdminReason)}</div> : null}
                    {String(refundData.refundProviderError ?? "").trim() ? <div className="mt-1 text-rose-700"><b>Error provider:</b> {String(refundData.refundProviderError)}</div> : null}
                  </div>
                ) : null}

                {linkedService ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => { setDetailPaymentEmail(null); setDetailTravelService(linkedService); }}
                      className="rounded-lg border border-cyan-200 bg-cyan-50/70 px-3 py-1.5 text-xs font-semibold text-[#007D94] transition hover:bg-cyan-100"
                    >
                      Ver solicitud completa
                    </button>
                    {canReviewUpdatedSubmission ? (
                      <>
                        <button type="button" onClick={() => { void updateTravelServiceStatus(linkedService.id, "aprobado"); }} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100">Aprobado</button>
                        <button type="button" onClick={() => { void updateTravelServiceStatus(linkedService.id, "rechazado"); }} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100">Rechazado</button>
                        <button type="button" onClick={() => { void updateTravelServiceStatus(linkedService.id, "falta info"); }} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100">Falta info</button>
                      </>
                    ) : null}
                    {canHandleRefund ? (
                      <>
                        {refundStatus === "refund_requested" ? (
                          <button type="button" onClick={() => { void updateRefundStatus(linkedService.id, "review"); }} className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-amber-50">Revisar refund</button>
                        ) : null}
                        <button type="button" onClick={() => { void updateRefundStatus(linkedService.id, "reject"); }} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-rose-50">Rechazar refund</button>
                        <button type="button" onClick={() => { void updateRefundStatus(linkedService.id, "approve_and_execute"); }} className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-emerald-50">Aprobar y ejecutar refund</button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!detailPaymentItems.length ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No hay movimientos para este usuario.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  ) : null;

  return (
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
          <select
            value={priceRuleCountryDraft}
            onChange={(event) => {
              const value = event.target.value;
              setPriceRuleCountryDraft(value);
              if (value === "__ALL__") {
                setPriceRuleDefaultDraft(true);
                setPriceRuleCurrencyDraft("USD");
              }
            }}
            disabled={priceRuleDefaultDraft && priceRuleCountryDraft !== "__ALL__"}
            className="h-10 rounded-xl border border-slate-200 px-3 text-sm disabled:bg-slate-100"
          >
            <option value="">Seleccionar pais</option>
            <option value="__ALL__">Todos los paises</option>
            {countryCatalog.map((country) => <option key={`rule-country-${country}`} value={country}>{country}</option>)}
          </select>
          <select value={priceRuleCurrencyDraft} onChange={(event) => setPriceRuleCurrencyDraft(event.target.value === "ARS" ? "ARS" : "USD")} className="h-10 rounded-xl border border-slate-200 px-3 text-sm">
            <option value="USD">USD</option>
            <option value="ARS">ARS</option>
          </select>
          <input value={priceRuleAmountDraft} onChange={(event) => setPriceRuleAmountDraft(event.target.value)} placeholder="Monto" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
          <input value={priceRuleDurationDaysDraft} onChange={(event) => setPriceRuleDurationDaysDraft(event.target.value.replace(/\D/g, ""))} placeholder="Días" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" title="Duración del pago único en días" />
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={priceRuleDefaultDraft}
              onChange={(event) => {
                const checked = event.target.checked;
                setPriceRuleDefaultDraft(checked);
                if (checked) {
                  setPriceRuleCountryDraft("__ALL__");
                  setPriceRuleCurrencyDraft("USD");
                } else if (priceRuleCountryDraft === "__ALL__") {
                  setPriceRuleCountryDraft("");
                }
              }}
              className="h-4 w-4 rounded border-slate-300 text-[#00A9C6]"
            />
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
                  Podés crearlo por API o guardar un subscribe_url manual como fallback. Si elegís{" "}
                  <span className="font-medium text-slate-700">Todos los países</span> se crea en dLocal Go con{" "}
                  <span className="font-medium text-slate-700">Todos los países</span> y{" "}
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
          <button type="button" onClick={() => { void savePriceRule(); }} disabled={priceRuleSaving} className="rounded-lg bg-[#00A9C6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0095AE] disabled:opacity-60">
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
          {visibleFeaturedPlanPrices.length ? (
            visibleFeaturedPlanPrices.map((item) => {
              const linkedPlan = item.planType === "featured_monthly" ? findSubscriptionPlanForPriceRule(item.id) : null;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.isDefault ? "DEFECTO" : item.country || "-"}</span>
                    <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.planType === "featured_monthly" ? "MENSUAL" : `Opción ${item.planType === "featured_alternate" ? 2 : 1} · ${item.durationDays ?? 120} días`}</span>
                    <span>{item.currency}</span>
                    <span>{item.amount}</span>
                    <span className="rounded-full bg-white px-2 py-1">
                      Modo: {item.planType === "featured_monthly" ? (linkedPlan?.providerMode === "manual" ? "Manual" : "dLocal API") : "dLocal API"}
                    </span>
                    {item.planType === "featured_monthly" ? (
                      linkedPlan?.dlocalPlanId ? (
                        <span className="max-w-[280px] truncate rounded-full bg-white px-2 py-1">Plan: {linkedPlan.dlocalPlanId}</span>
                      ) : null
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
                    <span className={`rounded-full px-2 py-0.5 ${item.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                      {item.isActive ? "Activo" : "Inactivo"}
                    </span>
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
                    <button type="button" onClick={() => { deletePriceRule(item.id); }} className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-rose-700 hover:bg-rose-50">Eliminar</button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded-xl border border-slate-100 p-3 text-xs text-slate-500">Aun no hay precios configurados.</div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Códigos promocionales</p>
            <p className="text-xs text-slate-500">Se aplican a publicaciones destacadas de pago único.</p>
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
          <button type="button" onClick={() => { void savePromoCode(); }} disabled={promoSaving} className="rounded-lg bg-[#00A9C6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0095AE] disabled:opacity-60">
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
          {promoCodes.length ? (
            promoCodes.map((item) => {
              const remaining = item.maxUses === null ? "Ilimitado" : Math.max(item.maxUses - item.usedCount, 0).toString();
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white px-2 py-1 font-semibold">{item.code}</span>
                    <span>
                      {item.customPrice !== null && item.customPrice !== undefined
                        ? `Precio fijo: $${item.customPrice}${item.discountPercent > 0 ? ` (${item.discountPercent}% desc)` : ""}`
                        : `${item.discountPercent}% desc`}
                    </span>
                    {item.durationDays ? <span className="rounded-full bg-cyan-50 px-2 py-0.5 font-medium text-cyan-800">{item.durationDays} días</span> : null}
                    <span>Usos: {item.usedCount}{item.maxUses !== null ? `/${item.maxUses}` : ""}</span>
                    <span>Disponibles: {remaining}</span>
                    <span>Vence: {item.expiresAt ? new Date(item.expiresAt).toLocaleString("es-AR") : "Sin vencimiento"}</span>
                    <span className={`rounded-full px-2 py-0.5 ${(item.scope ?? "all") === "partners" ? "bg-cyan-100 text-cyan-700" : "bg-white text-slate-600"}`}>
                      {(item.scope ?? "all") === "partners" ? "Solo partners" : "Todas las personas"}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 ${item.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                      {item.isActive ? "Activo" : "Inactivo"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => editPromoCode(item)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100">Editar</button>
                    <button type="button" onClick={() => { deletePromoCode(item.id); }} className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-rose-700 hover:bg-rose-50">Eliminar</button>
                  </div>
                </div>
              );
            })
          ) : (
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
          {selectedPaymentSection ? (
            [selectedPaymentSection].map((sectionItem) => (
              <div key={`payment-section-${sectionItem.key}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="text-sm font-semibold text-slate-900">{sectionItem.title}</div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-700">{sectionItem.items.length}</span>
                  </div>
                  {sectionItem.key === "rejected" && paymentCounts.rejected > 0 ? (
                    <button
                      type="button"
                      disabled={deletingPaymentBusy}
                      onClick={() => deleteAllRejectedPayments(paymentCounts.rejected)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar todos los rechazados ({paymentCounts.rejected})</span>
                    </button>
                  ) : null}
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {sectionItem.items.length ? (
                    sectionItem.items.map((group) => {
                      const latest = group.items[0];
                      const paidCount = group.items.filter((item) => item.status === "paid").length;
                      const pendingCount = group.items.filter((item) => item.status === "pending" || item.status === "processing").length;
                      const cancelledCount = group.items.filter((item) => item.status === "failed" || item.status === "cancelled").length;
                      return (
                        <div key={`${sectionItem.key}-${group.email}`} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs text-slate-700">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900">{group.label}</div>
                              <div className="truncate text-slate-500">{group.email}</div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {sectionItem.key === "rejected" && cancelledCount > 0 ? (
                                <button
                                  type="button"
                                  disabled={deletingPaymentBusy}
                                  onClick={() => deleteRejectedPaymentsForUser(group.email, group.label, cancelledCount)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Eliminar rechazados</span>
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => setDetailPaymentEmail(group.email)}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
                              >
                                Detalle
                              </button>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <span className="rounded-full bg-slate-100 px-2 py-1">Movimientos de pago: {group.items.length}</span>
                            <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">Pagos aceptados: {paidCount}</span>
                            <span className="rounded-full bg-sky-50 px-2 py-1 text-sky-700">Pagos pendientes: {pendingCount}</span>
                            <span className="rounded-full bg-rose-50 px-2 py-1 text-rose-700">Pagos cancelados/rechazados: {cancelledCount}</span>
                          </div>
                          {latest ? (
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              <div>
                                <span className="font-semibold text-slate-800">Último plan:</span>{" "}
                                {latest.planType === "featured_monthly"
                                  ? "Plan mensual"
                                  : latest.requestedPlan || (latest.planType === "featured_120d" ? "Destacado 120 días" : latest.planType || "Destacado")}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800">Último estado:</span>{" "}
                                {latest.provider === "promo_code" || Number(latest.amount) === 0 ? "Aceptado (Cupón 100%)" : paymentStatusLabel(latest.status)}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800">Último monto:</span>{" "}
                                {latest.provider === "promo_code" || Number(latest.amount) === 0 ? "USD 0 (Cupón 100%)" : `${latest.currency || "-"} ${latest.amount ?? "-"}`}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800">Último movimiento:</span>{" "}
                                {latest.createdAt ? new Date(latest.createdAt).toLocaleString("es-AR") : "-"}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500">Sin registros en esta sección.</div>
                  )}
                </div>
              </div>
            ))
          ) : (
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
          {(userTab === "oferentes" ? selectedOferenteCards : selectedUsers).length ? (
            (userTab === "oferentes" ? selectedOferenteCards : selectedUsers).map((service) => {
              const serviceExtra = parseTravelServiceExtra(service);
              const serviceStatus = serviceEffectiveStatus(service);
              const isDemandante = String(service.taxonomyType ?? "").toLowerCase() === "demandante";
              const serviceCategories = normalizeStringArray((serviceExtra.category as string[] | string | undefined) ?? service.category);
              const linkedPublications = isDemandante ? [] : publicationsByProviderEmail.get(String(service.email ?? "").toLowerCase()) ?? [];
              const totalSubmissionsByEmail = serviceSubmissionCountsByEmail.get(String(service.email ?? "").toLowerCase()) ?? 1;
              const aggregated = linkedPublications.reduce(
                (acc, publication) => {
                  const metrics = readPublicationAnalytics(publication);
                  acc.views += metrics.views;
                  acc.leads += metrics.leads;
                  acc.favorites += metrics.favorites;
                  acc.shares += metrics.shares;
                  return acc;
                },
                { views: 0, leads: 0, favorites: 0, shares: 0 },
              );
              return (
                <article key={service.id} className="rounded-2xl border border-slate-100 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{service.taxonomyType}</span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">{serviceStatus}</span>
                        {!isDemandante
                          ? normalizeStringArray(service.typeProfile).map((item) => (
                              <span key={item} className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">{item}</span>
                            ))
                          : null}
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
                          <p className="mt-2 text-sm font-semibold text-slate-900">
                            {firstOferenteDisplayNameByEmail.get(providerRootEmail(service) || `service:${service.id}`) ?? providerDisplayName(service)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">{service.email}</p>
                          <p className="mt-2 text-xs text-slate-600"><b>Este email envió:</b> {totalSubmissionsByEmail} solicitud(es)</p>
                          {totalSubmissionsByEmail > 1 ? (
                            <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold">⚠️ Múltiples publicaciones ({totalSubmissionsByEmail}):</span>
                                <button type="button" onClick={() => setDetailTravelService(service)} className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 shadow-sm hover:bg-amber-100">
                                  Ver todas en Detalle
                                </button>
                              </div>
                              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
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
                                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                                  Solicitudes cargadas ({allUserServices.length}):
                                </p>
                                <LoadedSubmissionsList rows={allUserServices.map((subService) => {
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
                                            <span className="text-xs font-bold text-slate-900">📌 &ldquo;{subTitle}&rdquo;</span>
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
                                              <button type="button" onClick={() => { void updateTravelServiceStatus(subService.id, "aprobado"); }} className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100" title={`Aprobar "${subTitle}"`}>
                                                Aprobar
                                              </button>
                                              <button type="button" onClick={() => { void updateTravelServiceStatus(subService.id, "rechazado"); }} className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100" title={`Rechazar "${subTitle}"`}>
                                                Rechazar
                                              </button>
                                              <button type="button" onClick={() => { void updateTravelServiceStatus(subService.id, "falta info"); }} className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100" title={`Pedir info para "${subTitle}"`}>
                                                Falta info
                                              </button>
                                            </>
                                          ) : null}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })} />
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
                          <button type="button" onClick={() => { void updateTravelServiceStatus(service.id, "aprobado"); }} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Aprobado</button>
                          <button type="button" onClick={() => { void updateTravelServiceStatus(service.id, "rechazado"); }} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Rechazado</button>
                          <button type="button" onClick={() => { void updateTravelServiceStatus(service.id, "falta info"); }} className="rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50">Falta info</button>
                        </>
                      ) : null}
                      <button type="button" onClick={() => { void deleteTravelService(service.id); }} className="rounded-lg border border-rose-200 px-3 py-1.5 text-rose-700 hover:bg-rose-50">Eliminar</button>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-xl border border-slate-100 p-4 text-sm text-slate-500">No hay usuarios para mostrar.</div>
          )}
        </div>
      </div>
    </section>
  );
}
