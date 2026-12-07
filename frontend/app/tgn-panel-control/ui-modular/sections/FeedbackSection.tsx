"use client";

import { useMemo, useState } from "react";
import { MessageSquareMore } from "lucide-react";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import { isFeedbackReport, normalizeVisibleText } from "../shared/helpers";

export default function FeedbackSection() {
  const { reports, isResourceFailed } = useAdminData();
  useRequireAdminResources(["reports"]);

  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [selectedFeedbackId, setSelectedFeedbackId] = useState<string | null>(null);

  const feedbackReports = useMemo(() => reports.filter(isFeedbackReport), [reports]);
  const filteredFeedbackReports = useMemo(() => {
    const query = feedbackSearch.toLowerCase().trim();
    if (!query) return feedbackReports;
    return feedbackReports.filter((item) =>
      [item.fullName, item.email, item.details, item.createdAt]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [feedbackReports, feedbackSearch]);

  const selectedFeedback =
    filteredFeedbackReports.find((item) => item.id === selectedFeedbackId) ?? filteredFeedbackReports[0] ?? null;

  if (isResourceFailed("reports")) return null;

  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <MessageSquareMore className="h-6 w-6 text-indigo-600" />
            Feedback
          </h2>
          <p className="mt-2 text-sm text-slate-600">Mensajes enviados desde el botón de feedback del sitio.</p>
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
                  <div className="text-sm font-semibold text-slate-900">
                    {normalizeVisibleText(item.fullName || "Usuario sin nombre")}
                  </div>
                  <div className="mt-1 break-all text-xs text-slate-500">
                    {normalizeVisibleText(item.email || item.contact || "-")}
                  </div>
                  <div className="mt-2 line-clamp-2 text-xs text-slate-500">
                    {normalizeVisibleText(item.details || "Sin mensaje")}
                  </div>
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
                  <h3 className="mt-1 text-xl font-semibold text-slate-900">
                    {normalizeVisibleText(selectedFeedback.fullName || "Usuario sin nombre")}
                  </h3>
                  <p className="mt-1 break-all text-sm text-slate-500">
                    {normalizeVisibleText(selectedFeedback.email || selectedFeedback.contact || "-")}
                  </p>
                </div>
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-600">
                  {selectedFeedback.createdAt ? new Date(selectedFeedback.createdAt).toLocaleString("es-AR") : "Sin fecha"}
                </span>
              </div>

              {selectedFeedback.publicationTitle && selectedFeedback.publicationTitle !== "Feedback general" && (
                <div className="border-b border-slate-100 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Pantalla de origen</p>
                  <p className="mt-1 break-all text-sm font-medium text-indigo-600">
                    <a
                      href={selectedFeedback.publicationTitle}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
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
              Seleccioná un usuario para ver el mensaje.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

