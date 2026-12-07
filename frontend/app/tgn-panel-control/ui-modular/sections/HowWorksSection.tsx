"use client";

import { useEffect, useState } from "react";
import { type I18nRecord } from "@/app/lib/i18nContent";
import RichTextEditor from "@/components/RichTextEditor";
import { useAdminData, useRequireAdminResources } from "../shared/AdminDataContext";
import {
  fileToUploadAsset,
  firstNonEmptyI18n,
  getLangEditValue,
  isHomeHowPublication,
  setLangText,
} from "../shared/helpers";
import { renderLangTabs } from "../shared/LangTabs";
import { HOME_HOW_TAG, IMAGE_FILE_ACCEPT, type Lang } from "../shared/types";

export default function HowWorksSection() {
  const { publications, refreshResources } = useAdminData();
  useRequireAdminResources(["publications"]);

  const homeHowPublication = publications.find((item) => isHomeHowPublication(item));
  const [pLang, setPLang] = useState<Lang>("es");
  const [homeHowTitle, setHomeHowTitle] = useState("Cómo funciona");
  const [homeHowTitleI18n, setHomeHowTitleI18n] = useState<I18nRecord>({ es: "Cómo funciona" });
  const [homeHowSteps, setHomeHowSteps] = useState<any[]>([
    { title: "", titleI18n: { es: "" }, subtitle: "", subtitleI18n: { es: "" }, image: "", imageI18n: { es: "" } },
  ]);
  const [homeHowSaving, setHomeHowSaving] = useState(false);
  const [homeHowSaveMessage, setHomeHowSaveMessage] = useState("");

  useEffect(() => {
    const steps = Array.isArray((homeHowPublication as any)?.fields?.prestationSteps)
      ? (homeHowPublication as any).fields.prestationSteps
      : [];
    const title = String((homeHowPublication as any)?.title ?? "Cómo funciona") || "Cómo funciona";
    setHomeHowTitle(title);
    setHomeHowTitleI18n((homeHowPublication as any)?.titleI18n ?? { es: title });
    setHomeHowSteps(
      steps.length
        ? steps
        : [{ title: "", titleI18n: { es: "" }, subtitle: "", subtitleI18n: { es: "" }, image: "", imageI18n: { es: "" } }],
    );
  }, [homeHowPublication?.id]);

  const homeHowHasContent = (step: any) =>
    Boolean(
      step?.title ||
        step?.subtitle ||
        step?.image ||
        Object.values((step?.titleI18n ?? {}) as Record<string, string>).some(Boolean) ||
        Object.values((step?.subtitleI18n ?? {}) as Record<string, string>).some(Boolean) ||
        Object.values((step?.imageI18n ?? {}) as Record<string, string>).some(Boolean),
    );

  const deleteHomeHowPublication = async () => {
    if (!homeHowPublication?.id) return;
    const response = await fetch(`/api/admin/publications?id=${homeHowPublication.id}`, { method: "DELETE" });
    if (!response.ok) throw new Error("No se pudo quitar la seccion.");
    await refreshResources(["publications"]);
  };

  const removeHomeHowStep = (idx: number) => {
    const nextSteps = homeHowSteps.filter((_, i) => i !== idx);
    setHomeHowSteps(nextSteps);
    setHomeHowSaveMessage("");
    if (!nextSteps.some(homeHowHasContent) && homeHowPublication?.id) {
      setHomeHowSaving(true);
      void deleteHomeHowPublication()
        .then(() => setHomeHowSaveMessage("Se quitó la publicación de Cómo funciona."))
        .catch(() => setHomeHowSaveMessage("No se pudo quitar. Intentá nuevamente."))
        .finally(() => setHomeHowSaving(false));
    }
  };

  const saveHomeHowWorks = async () => {
    setHomeHowSaving(true);
    setHomeHowSaveMessage("");
    try {
      const stepsToPublish = homeHowSteps.filter(homeHowHasContent);
      if (!stepsToPublish.length) {
        await deleteHomeHowPublication();
        setHomeHowSaveMessage("No hay pasos para publicar.");
        setHomeHowSaving(false);
        return;
      }
      const resolvedTitle = firstNonEmptyI18n(homeHowTitleI18n, homeHowTitle) || "Cómo funciona";
      const payload = {
        title: resolvedTitle,
        titleI18n: { ...homeHowTitleI18n, es: homeHowTitleI18n.es || resolvedTitle },
        description: "Sección Home: Cómo funciona",
        status: "active",
        featured: false,
        category: HOME_HOW_TAG,
        primaryGroupKey: HOME_HOW_TAG,
        fields: { prestationSteps: stepsToPublish },
        filterOptionIds: [],
      };
      const url = homeHowPublication?.id
        ? `/api/admin/publications?id=${homeHowPublication.id}`
        : "/api/admin/publications";
      const method = homeHowPublication?.id ? "PUT" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("No se pudo guardar la seccion.");
      await refreshResources(["publications"]);
      setHomeHowSaveMessage("Se guardó exitosamente.");
    } catch {
      setHomeHowSaveMessage("No se pudo guardar. Intentá nuevamente.");
    } finally {
      setHomeHowSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-2xl font-semibold text-slate-900">Cómo funciona</h2>
      <p className="mt-2 text-sm text-slate-600">Armá aquí los pasos que se publican en la Home.</p>
      <div className="mt-3">{renderLangTabs(pLang, setPLang)}</div>
      <div className="mt-4 space-y-3">
        <input
          value={getLangEditValue(homeHowTitleI18n, pLang, pLang === "es" ? homeHowTitle : "")}
          onChange={(e) => {
            const next = e.target.value;
            if (pLang === "es") setHomeHowTitle(next);
            setHomeHowTitleI18n((prev) => setLangText(homeHowTitle, prev, pLang, next));
          }}
          className="h-10 w-full rounded-xl border border-slate-200 px-3"
          placeholder={`Título de la sección (${pLang.toUpperCase()})`}
        />
        {homeHowSteps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500">
            No hay pasos. Presioná <b>+ Agregar paso</b>.
          </div>
        ) : null}
        {homeHowSteps.map((step, idx) => (
          <div key={`home-step-${idx}`} className="grid gap-2 rounded-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-500">Paso {idx + 1}</div>
              <button type="button" className="text-xs text-red-500" onClick={() => removeHomeHowStep(idx)}>
                Quitar paso
              </button>
            </div>
            <input
              value={getLangEditValue(step.titleI18n, pLang)}
              onChange={(e) =>
                setHomeHowSteps((prev) =>
                  prev.map((it, i) =>
                    i === idx
                      ? {
                          ...it,
                          title: pLang === "es" ? e.target.value : it.title,
                          titleI18n: setLangText(it.title ?? "", it.titleI18n, pLang, e.target.value),
                        }
                      : it,
                  ),
                )
              }
              className="h-10 rounded-xl border border-slate-200 px-3"
              placeholder="Título del paso"
            />
            <RichTextEditor
              value={getLangEditValue(step.subtitleI18n, pLang)}
              onChange={(next) =>
                setHomeHowSteps((prev) =>
                  prev.map((it, i) =>
                    i === idx
                      ? {
                          ...it,
                          subtitle: pLang === "es" ? next : it.subtitle,
                          subtitleI18n: setLangText(it.subtitle ?? "", it.subtitleI18n, pLang, next),
                        }
                      : it,
                  ),
                )
              }
              placeholder="Descripción"
              minHeightClassName="min-h-[80px]"
            />
            <label className="text-xs font-medium text-slate-500">Subir imagen desde tu dispositivo</label>
            <input
              type="file"
              accept={IMAGE_FILE_ACCEPT}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void fileToUploadAsset(file)
                  .then((asset) =>
                    setHomeHowSteps((prev) =>
                      prev.map((it, i) =>
                        i === idx
                          ? {
                              ...it,
                              image: pLang === "es" ? asset.url : it.image,
                              imageI18n: setLangText(it.image ?? "", it.imageI18n, pLang, asset.url),
                            }
                          : it,
                      ),
                    ),
                  )
                  .catch(() => null);
                e.currentTarget.value = "";
              }}
              className="w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#00A9C6]/10 file:px-3 file:py-1.5 file:font-semibold file:text-[#007D92]"
            />
            {getLangEditValue(step.imageI18n, pLang) ? (
              <div className="text-[11px] text-emerald-700">Imagen cargada</div>
            ) : (
              <div className="text-[11px] text-slate-400">Aún sin imagen</div>
            )}
            <button
              type="button"
              onClick={() =>
                setHomeHowSteps((prev) =>
                  prev.map((it, i) =>
                    i === idx
                      ? { ...it, image: "", imageI18n: setLangText("", it.imageI18n, pLang, "") }
                      : it,
                  ),
                )
              }
              className="h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600"
            >
              Quitar imagen
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            setHomeHowSteps((prev) => [
              ...prev,
              { title: "", titleI18n: { es: "" }, subtitle: "", subtitleI18n: { es: "" }, image: "", imageI18n: { es: "" } },
            ])
          }
          className="rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm"
        >
          + Agregar paso
        </button>
        <button
          type="button"
          onClick={saveHomeHowWorks}
          disabled={homeHowSaving}
          className="rounded-xl bg-[#00A9C6] px-4 py-2 text-sm font-semibold text-white"
        >
          {homeHowSaving ? "Guardando..." : "Guardar y publicar"}
        </button>
        {homeHowSaveMessage ? (
          <div className={`text-sm font-semibold ${homeHowSaveMessage.startsWith("No") ? "text-red-600" : "text-emerald-700"}`}>
            {homeHowSaveMessage}
          </div>
        ) : null}
      </div>
    </section>
  );
}

