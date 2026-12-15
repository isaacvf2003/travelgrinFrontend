import { ArrowUpRight, Eye, Heart, LayoutList, MousePointer2, Share2 } from "lucide-react";
import { isPublicPublication } from "@/app/lib/publicPublication";
import { linkedPublicationPlanLabel, normalizeVisibleText, readPublicationAnalytics } from "../shared/helpers";
import type { Publication } from "../shared/types";

export default function ProviderPublicationSummary({ publications }: { publications: Publication[] }) {
  const active = publications.filter(isPublicPublication);
  const totals = publications.reduce((sum, publication) => {
    const metrics = readPublicationAnalytics(publication);
    return {
      views: sum.views + metrics.views,
      leads: sum.leads + metrics.leads,
      favorites: sum.favorites + metrics.favorites,
      shares: sum.shares + metrics.shares,
    };
  }, { views: 0, leads: 0, favorites: 0, shares: 0 });

  const metrics = [
    { label: "Visitas", value: totals.views, Icon: Eye, tone: "border-slate-200 bg-white text-slate-700" },
    { label: "Leads", value: totals.leads, Icon: MousePointer2, tone: "border-cyan-200 bg-cyan-50 text-cyan-800" },
    { label: "Favoritos", value: totals.favorites, Icon: Heart, tone: "border-slate-200 bg-white text-slate-700" },
    { label: "Compartidos", value: totals.shares, Icon: Share2, tone: "border-slate-200 bg-white text-slate-700" },
  ];

  return (
    <section className="mt-2.5 space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="text-sm font-semibold text-slate-900">Rendimiento</h3>
          <p className="text-xs text-slate-500">Total de publicaciones vinculadas</p>
        </div>
        <dl className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {metrics.map(({ label, value, Icon, tone }) => (
            <div key={label} className={`min-w-0 rounded-lg border px-2.5 py-2 ${tone}`}>
              <dt className="flex items-center gap-1.5 text-xs font-medium">
                <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                {label}
              </dt>
              <dd className="mt-0.5 break-all text-lg font-bold leading-tight tabular-nums">{value.toLocaleString("es-AR")}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="border-t border-slate-200 pt-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <LayoutList aria-hidden="true" className="size-4 shrink-0 text-cyan-700" />
          Publicaciones activas
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">{active.length}</span>
        </h3>
        {active.length ? (
          <ul className="mt-2.5 max-h-64 space-y-1.5 overflow-y-auto [scrollbar-width:thin]">
            {active.map((publication) => {
              const title = normalizeVisibleText(publication.title || "Sin título");
              const route = publication.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion";
              return (
                <li key={publication.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-xs font-semibold text-slate-900">{title}</p>
                    <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                      {normalizeVisibleText(linkedPublicationPlanLabel(publication))}
                    </span>
                  </div>
                  <a
                    href={`/${route}/${encodeURIComponent(publication.id)}?preview=admin`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Ver publicación: ${title} (abre en otra pestaña)`}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-cyan-200 bg-cyan-50 px-2.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
                  >
                    Ver publicación
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-slate-500">Este oferente no tiene publicaciones activas.</p>
        )}
      </div>
    </section>
  );
}
