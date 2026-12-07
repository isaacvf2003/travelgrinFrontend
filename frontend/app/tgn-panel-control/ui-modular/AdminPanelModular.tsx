"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { AdminDataProvider, useAdminData } from "./shared/AdminDataContext";
import { normalizeAdminDomTree } from "./shared/helpers";
import { type AdminSection } from "./shared/types";
import { ConfigSection, ContactSection } from "./sections/StaticSections";

function SectionLoadingCard() {
  return (
    <div className="rounded-3xl border border-slate-100 bg-white p-6 text-sm text-slate-500 shadow-sm">
      Cargando sección...
    </div>
  );
}

const PanelSection = dynamic(() => import("./sections/PanelSection"), {
  loading: () => <SectionLoadingCard />,
});
const UsersSection = dynamic(() => import("./sections/UsersSection"), {
  loading: () => <SectionLoadingCard />,
});
const CategoriesSection = dynamic(() => import("./sections/CategoriesSection"), {
  loading: () => <SectionLoadingCard />,
});
const PublicationsSection = dynamic(() => import("./sections/PublicationsSection"), {
  loading: () => <SectionLoadingCard />,
});
const HowWorksSection = dynamic(() => import("./sections/HowWorksSection"), {
  loading: () => <SectionLoadingCard />,
});
const FeedbackSection = dynamic(() => import("./sections/FeedbackSection"), {
  loading: () => <SectionLoadingCard />,
});

export type AdminPanelModularProps = {
  section?: AdminSection;
  publicationsView?: "list" | "new";
  basePath?: string;
};

function AdminPanelModularContent({
  section = "panel",
  publicationsView = "list",
}: {
  section: AdminSection;
  publicationsView: "list" | "new";
}) {
  const { loading, failedPanelRoutes, isResourceFailed, refreshResources } = useAdminData();
  const adminRootRef = useRef<HTMLDivElement | null>(null);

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

  const categoriesUnavailable = isResourceFailed("categories") || isResourceFailed("filters");
  const publicationsUnavailable = isResourceFailed("publications");
  const usersUnavailable = isResourceFailed("travelServices");
  const reportsUnavailable = isResourceFailed("reports");

  return (
    <div ref={adminRootRef} className="min-w-0 space-y-4 sm:space-y-6">
      {failedPanelRoutes.length > 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <div>
            <p className="font-semibold">No se pudieron cargar todos los datos del panel.</p>
            <p>Consultas que fallaron: {failedPanelRoutes.join(", ")}.</p>
          </div>
          <button
            type="button"
            onClick={() => { void refreshResources(); }}
            className="rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold"
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {section === "panel" && !usersUnavailable && !publicationsUnavailable ? <PanelSection /> : null}
      {section === "usuarios" && !usersUnavailable ? <UsersSection /> : null}
      {section === "categorias" && !categoriesUnavailable ? <CategoriesSection /> : null}
      {section === "publicaciones" && !publicationsUnavailable && !categoriesUnavailable ? (
        <PublicationsSection isNewPublicationPage={publicationsView === "new"} />
      ) : null}
      {section === "como-funciona" && !publicationsUnavailable ? <HowWorksSection /> : null}
      {section === "feedback" && !reportsUnavailable ? <FeedbackSection /> : null}
      {section === "configuracion" ? <ConfigSection /> : null}
      {section === "contacto" ? <ContactSection /> : null}
    </div>
  );
}

export default function AdminPanelModular({
  section = "panel",
  publicationsView = "list",
  basePath = "/tgn-panel-control",
}: AdminPanelModularProps) {
  return (
    <AdminDataProvider basePath={basePath}>
      <AdminPanelModularContent section={section} publicationsView={publicationsView} />
    </AdminDataProvider>
  );
}

