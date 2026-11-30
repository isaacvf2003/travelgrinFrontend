"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { Check, CheckCheck, Globe2, Loader2, RefreshCw, RotateCcw, Send, Sparkles, Wand2, X } from "lucide-react";
import { useTranslation } from "@/app/hooks/useTranslation";

export type AssistantFieldKey =
  | "publicationTitle"
  | "description"
  | "included"
  | "notIncluded"
  | "providerDescription"
  | "durationSchedule"
  | "highlightBenefit"
  | "howToStartSteps"
  | "faqs";

export type AssistantSuggestion = {
  field: AssistantFieldKey;
  label: string;
  reason?: string;
  value: string | string[] | Array<{ question: string; answer: string }>;
};

export type ModalAiFormContext = {
  step?: "basic" | "featured" | "preview";
  publicationTitle?: string;
  profileName?: string;
  city?: string;
  languages?: string[];
  included?: string;
  notIncluded?: string;
  providerDescription?: string;
  durationSchedule?: string;
  highlightBenefit?: string;
  howToStartSteps?: string[];
  faqs?: Array<{ question: string; answer: string }>;
  filterLabels?: string[];
  priceSummary?: string;
};

type ChatMessage = {
  id: string;
  role: "bot" | "user";
  content: string;
  timestamp: string;
  suggestions?: AssistantSuggestion[];
  usedWebsite?: boolean;
};

type Props = {
  onClose: () => void;
  description?: string;
  setDescription?: (desc: string) => void;
  typeProfile?: string;
  selectedCategory?: string;
  isOfrezco?: boolean;
  isIntermediario?: boolean;
  destinationCountry?: string;
  contanos?: string;
  website?: string;
  country?: string;
  fieldTarget?: "description" | "included" | "notIncluded";
  formContext?: ModalAiFormContext;
  onApplySuggestion?: (field: AssistantFieldKey, value: AssistantSuggestion["value"]) => void;
};

function getNowTime() {
  return new Date()
    .toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}

export default function ModalAI({
  onClose,
  description,
  setDescription,
  typeProfile,
  selectedCategory,
  isOfrezco,
  isIntermediario,
  destinationCountry,
  contanos,
  website,
  country,
  fieldTarget = "description",
  formContext,
  onApplySuggestion,
}: Props) {
  const { locale } = useTranslation();
  const currentStep = formContext?.step || (fieldTarget === "included" ? "featured" : "basic");
  const isAdvancedStep = currentStep === "featured" || currentStep === "preview";

  const storageKey = `travelgrin_ai_assistant_v2_${currentStep}`;
  const [userInput, setUserInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [dismissedKeys, setDismissedKeys] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "bot",
      timestamp: getNowTime(),
      content:
        currentStep === "preview"
          ? "¡Hola! Ya veo todo lo que cargaste en tu Vista Previa. Puedo revisar tu publicación completa o perfeccionar cualquier sección puntual. Nada se modifica hasta que vos toques \"Aplicar cambio\", y al instante lo vas a ver reflejado en la vista previa."
          : isAdvancedStep
            ? "¡Hola! Soy el asistente IA de TravelGrin. Elegí cualquier sección de tu publicación destacada para crearla o mejorarla, o pedime directamente lo que necesitás. Solo aplico los cambios si vos me das el OK."
            : "¡Hola! Soy el asistente IA de TravelGrin. Puedo ayudarte a redactar o mejorar tu título y descripción para atraer más viajeros. Elegí una opción rápida o escribime qué ofrecés.",
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {}
  }, [storageKey]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {}
  }, [messages, storageKey]);

  useEffect(() => {
    const t = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 80);
    return () => clearTimeout(t);
  }, [messages, isGenerating]);

  const quickFields = useMemo<Array<{ field: AssistantFieldKey; label: string }>>(() => {
    const base: Array<{ field: AssistantFieldKey; label: string }> = [
      { field: "publicationTitle", label: "Título" },
      { field: "description", label: "Descripción" },
    ];
    if (!isAdvancedStep) return base;
    return [
      ...base,
      { field: "included", label: "Qué incluye" },
      { field: "notIncluded", label: "No incluye" },
      { field: "providerDescription", label: "Sobre el oferente" },
      { field: "durationSchedule", label: "Duración y fechas" },
      { field: "highlightBenefit", label: "Beneficio" },
      { field: "howToStartSteps", label: "Cómo empezar" },
      { field: "faqs", label: "FAQs" },
    ];
  }, [isAdvancedStep]);

  const buildRequestPayload = (
    mode: "improve_field" | "review_all" | "from_website" | "chat",
    targetField: AssistantFieldKey | "all",
    instruction: string,
  ) => {
    const actingAs = isOfrezco
      ? "ofreciendo el servicio directamente en destino"
      : isIntermediario
        ? "actuando como intermediario / partner"
        : "";
    return {
      mode,
      targetField,
      fieldTarget: targetField,
      userMessage: instruction,
      language: locale || "es",
      typeProfile: typeProfile || "",
      selectedCategory: selectedCategory || "",
      actingAs,
      destinationCountry: destinationCountry || country || "",
      currentDescription: description || contanos || "",
      baseDescription: contanos || description || "",
      website: website || "",
      formContext: {
        step: currentStep,
        publicationTitle: formContext?.publicationTitle || "",
        profileName: formContext?.profileName || "",
        typeProfile: typeProfile || "",
        selectedCategory: selectedCategory || "",
        actingAs,
        destinationCountry: destinationCountry || country || "",
        city: formContext?.city || "",
        languages: formContext?.languages || [],
        description: contanos ?? description ?? "",
        included: formContext?.included || "",
        notIncluded: formContext?.notIncluded || "",
        providerDescription: formContext?.providerDescription || "",
        durationSchedule: formContext?.durationSchedule || "",
        highlightBenefit: formContext?.highlightBenefit || "",
        howToStartSteps: formContext?.howToStartSteps || [],
        faqs: formContext?.faqs || [],
        website: website || "",
        filterLabels: formContext?.filterLabels || [],
        priceSummary: formContext?.priceSummary || "",
      },
    };
  };

  const runAssistant = async (params: {
    mode: "improve_field" | "review_all" | "from_website" | "chat";
    targetField: AssistantFieldKey | "all";
    userVisiblePrompt: string;
    instruction: string;
  }) => {
    if (isGenerating) return;
    const { mode, targetField, userVisiblePrompt, instruction } = params;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: userVisiblePrompt,
      timestamp: getNowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsGenerating(true);

    try {
      const response = await fetch("/api/generate-description", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tg-assistant-context": "modal-oferente",
        },
        body: JSON.stringify(buildRequestPayload(mode, targetField, instruction)),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(String(data?.error || "No se pudo consultar al asistente IA."));
      }

      const suggestions: AssistantSuggestion[] = Array.isArray(data?.suggestions) ? data.suggestions : [];
      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        role: "bot",
        content:
          String(data?.reply || "").trim() ||
          (suggestions.length
            ? "Te preparé estas propuestas. Tocá \"Aplicar cambio\" solo en las que quieras usar:"
            : "Listo, contame si querés que mejore algún campo puntual."),
        suggestions,
        usedWebsite: Boolean(data?.usedWebsite),
        timestamp: getNowTime(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (error) {
      const errText = error instanceof Error ? error.message : "Error al generar la sugerencia.";
      toast.error(errText);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "bot",
          content: `Ups, hubo un problema al generar la respuesta (${errText}). Probá nuevamente en unos segundos.`,
          timestamp: getNowTime(),
        },
      ]);
    } finally {
      setIsGenerating(false);
    }
  };

  const applySingleSuggestion = (msgId: string, suggestion: AssistantSuggestion) => {
    const key = `${msgId}:${suggestion.field}`;
    if (onApplySuggestion) {
      onApplySuggestion(suggestion.field, suggestion.value);
    } else if (typeof suggestion.value === "string" && setDescription) {
      setDescription(suggestion.value);
    }
    setAppliedKeys((prev) => ({ ...prev, [key]: true }));
    toast.success(`"${suggestion.label}" actualizado${currentStep === "preview" ? " en tu vista previa" : ""}.`);
  };

  const applyAllInMessage = (msgId: string, suggestions: AssistantSuggestion[]) => {
    const pending = suggestions.filter((s) => !appliedKeys[`${msgId}:${s.field}`] && !dismissedKeys[`${msgId}:${s.field}`]);
    if (!pending.length) return;
    pending.forEach((s) => {
      if (onApplySuggestion) {
        onApplySuggestion(s.field, s.value);
      } else if (typeof s.value === "string" && setDescription) {
        setDescription(s.value);
      }
    });
    setAppliedKeys((prev) => {
      const next = { ...prev };
      pending.forEach((s) => {
        next[`${msgId}:${s.field}`] = true;
      });
      return next;
    });
    toast.success(`Se aplicaron ${pending.length} mejoras${currentStep === "preview" ? " en tu vista previa" : ""}.`);
  };

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = userInput.trim();
    if (!text || isGenerating) return;
    setUserInput("");
    void runAssistant({
      mode: "chat",
      targetField: "all",
      userVisiblePrompt: text,
      instruction: text,
    });
  };

  const restartChat = () => {
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {}
    setAppliedKeys({});
    setDismissedKeys({});
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "bot",
        timestamp: getNowTime(),
        content:
          "Chat reiniciado. Elegí qué campo querés mejorar o pedime que revise toda tu publicación.",
      },
    ]);
  };

  const stepBadgeLabel =
    currentStep === "preview" ? "Vista previa" : currentStep === "featured" ? "Destacado" : "Datos base";

  const content = (
    <div
      className="fixed inset-0 z-[2147483500] flex items-center justify-center bg-black/55 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[38rem] flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-[#273166] via-[#0B7187] to-[#00A9C6] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/15 backdrop-blur-sm">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold sm:text-base">Asistente IA de TravelGrin</h3>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                  {stepBadgeLabel}
                </span>
              </div>
              <p className="text-[11px] text-white/85">
                Proponemos mejoras en vivo · Solo se aplican con tu OK
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={restartChat}
              title="Reiniciar conversación"
              className="rounded-xl p-2 text-white/85 transition hover:bg-white/15 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Cerrar asistente"
              className="rounded-xl p-2 text-white/85 transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Acciones rápidas */}
        <div className="border-b border-slate-100 bg-[#F4FCFD] px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() =>
                void runAssistant({
                  mode: "review_all",
                  targetField: "all",
                  userVisiblePrompt: "Revisá toda mi publicación y sugerime mejoras",
                  instruction: "Revisá todos los campos cargados, detectá qué falta o está flojo y proponé mejoras concretas.",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#273166] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1e2754] disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Revisar y mejorar todo
            </button>
            {website && website.trim() ? (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() =>
                  void runAssistant({
                    mode: "from_website",
                    targetField: "all",
                    userVisiblePrompt: `Sugerime textos leyendo mi web (${website.trim()})`,
                    instruction: "Usá la información real de mi web y lo que ya cargué para proponer textos claros para los campos clave.",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#00A9C6]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#007D92] shadow-sm transition hover:bg-[#EAF9FB] disabled:opacity-50"
              >
                <Globe2 className="h-3.5 w-3.5" />
                Sugerir desde mi web
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Mejorar campo:</span>
            {quickFields.map((item) => (
              <button
                key={item.field}
                type="button"
                disabled={isGenerating}
                onClick={() =>
                  void runAssistant({
                    mode: "improve_field",
                    targetField: item.field,
                    userVisiblePrompt: `Ayudame a redactar o mejorar: ${item.label}`,
                    instruction: `Generá una propuesta optimizada, clara y atractiva para el campo "${item.label}".`,
                  })
                }
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-[#00A9C6] hover:bg-[#EAF9FB] hover:text-[#007D92] disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mensajes */}
        <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 space-y-4">
          {messages.map((msg) => {
            const visibleSuggestions = (msg.suggestions ?? []).filter(
              (s) => !dismissedKeys[`${msg.id}:${s.field}`],
            );
            const unappliedCount = visibleSuggestions.filter((s) => !appliedKeys[`${msg.id}:${s.field}`]).length;

            return (
              <div key={msg.id} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    msg.role === "user"
                      ? "bg-[#273166] text-white"
                      : "border border-slate-100 bg-white text-slate-800"
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.content}</p>
                  {msg.usedWebsite ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      <Globe2 className="h-3 w-3" /> Basado en tu web y datos cargados
                    </p>
                  ) : null}

                  {visibleSuggestions.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {visibleSuggestions.map((s) => {
                        const key = `${msg.id}:${s.field}`;
                        const isApplied = Boolean(appliedKeys[key]);

                        return (
                          <div
                            key={key}
                            className={`rounded-xl border p-3 transition ${
                              isApplied
                                ? "border-emerald-200 bg-emerald-50/70"
                                : "border-[#BFEAF3] bg-[#F7FDFD]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="inline-block rounded-full bg-[#EAF9FB] px-2.5 py-0.5 text-[11px] font-bold text-[#007D92]">
                                  {s.label}
                                </span>
                                {s.reason ? (
                                  <p className="mt-1 text-[11px] text-slate-500">{s.reason}</p>
                                ) : null}
                              </div>
                              {isApplied ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                  <Check className="h-3 w-3" /> Aplicado
                                </span>
                              ) : null}
                            </div>

                            <div className="mt-2 rounded-lg border border-slate-100 bg-white p-2.5 text-xs text-slate-800">
                              {typeof s.value === "string" ? (
                                <p className="whitespace-pre-line">{s.value}</p>
                              ) : Array.isArray(s.value) && s.field === "howToStartSteps" ? (
                                <ol className="space-y-1">
                                  {(s.value as string[]).map((stepText, idx) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#EAF9FB] text-[10px] font-bold text-[#007D92]">
                                        {idx + 1}
                                      </span>
                                      <span>{stepText}</span>
                                    </li>
                                  ))}
                                </ol>
                              ) : Array.isArray(s.value) && s.field === "faqs" ? (
                                <div className="space-y-1.5">
                                  {(s.value as Array<{ question: string; answer: string }>).map((f, idx) => (
                                    <div key={idx} className="rounded-lg bg-slate-50 p-2">
                                      <p className="font-semibold text-[#273166]">{f.question}</p>
                                      <p className="mt-0.5 text-slate-600">{f.answer}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>

                            {!isApplied ? (
                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => applySingleSuggestion(msg.id, s)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00A9C6] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#008FA8]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Aplicar cambio
                                </button>
                                <button
                                  type="button"
                                  disabled={isGenerating}
                                  onClick={() =>
                                    void runAssistant({
                                      mode: "improve_field",
                                      targetField: s.field,
                                      userVisiblePrompt: `Dame otra versión diferente para: ${s.label}`,
                                      instruction: `Generá una alternativa distinta y más clara para "${s.label}".`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Otra versión
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDismissedKeys((prev) => ({ ...prev, [key]: true }))}
                                  className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-600"
                                >
                                  Descartar
                                </button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}

                      {unappliedCount >= 2 ? (
                        <button
                          type="button"
                          onClick={() => applyAllInMessage(msg.id, visibleSuggestions)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
                        >
                          <CheckCheck className="h-4 w-4" />
                          Aplicar todas las sugerencias ({unappliedCount})
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <span className="mt-1 px-1 text-[10px] text-slate-400">{msg.timestamp}</span>
              </div>
            );
          })}

          {isGenerating ? (
            <div className="flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-xs font-medium text-[#007D92] shadow-sm w-fit">
              <Loader2 className="h-4 w-4 animate-spin" />
              Pensando la mejor propuesta para tu publicación...
            </div>
          ) : null}
          <div ref={messagesEndRef} />
        </div>

        {/* Input chat libre */}
        <form onSubmit={handleSubmitChat} className="border-t border-slate-100 bg-white p-3">
          <div className="flex items-center gap-2">
            <input
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              disabled={isGenerating}
              placeholder="Ej: Hacelo más corto, agregá que incluye alojamiento, armame 3 FAQs..."
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none transition focus:border-[#00A9C6] focus:bg-white focus:ring-2 focus:ring-[#00A9C6]/25"
            />
            <button
              type="submit"
              disabled={isGenerating || !userInput.trim()}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#00A9C6] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#008FA8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          {currentStep === "preview" ? (
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>Cada cambio que apliques se refleja al instante en tu Vista Previa.</span>
              <button
                type="button"
                onClick={onClose}
                className="font-bold text-[#007D92] hover:underline"
              >
                Volver a la Vista Previa
              </button>
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(content, document.body) : null;
}
