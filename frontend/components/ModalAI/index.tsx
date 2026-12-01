"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { Check, CheckCheck, ChevronDown, Globe2, RefreshCw, Send, Trash2, X, Zap } from "lucide-react";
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
  showInitialButtons?: boolean;
  promptFieldChoice?: { field: AssistantFieldKey; label: string };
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
    .toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();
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
  const { t, locale } = useTranslation();
  const currentStep = formContext?.step || (fieldTarget === "included" ? "featured" : "basic");
  const isAdvancedStep = currentStep === "featured" || currentStep === "preview";

  const storageKey = `travelgrin_ai_chat_v3_${currentStep}`;
  const [userInput, setUserInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [showFieldsMenu, setShowFieldsMenu] = useState(false);
  const [appliedKeys, setAppliedKeys] = useState<Record<string, boolean>>({});
  const [dismissedKeys, setDismissedKeys] = useState<Record<string, boolean>>({});

  const buildWelcomeMessage = (): ChatMessage => ({
    id: "welcome",
    role: "bot",
    timestamp: getNowTime(),
    content:
      currentStep === "preview"
        ? "Hola 👋, ya veo tu Vista Previa completa. Podés pedirme que revise o mejore cualquier parte; si me das el OK, el cambio aparece al instante en tu publicación."
        : t("hola_ia_inicial") || "Hola 👋, soy la IA de TravelGrin y puedo ayudarte con:",
    showInitialButtons: true,
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildWelcomeMessage()]);
  const [selectedField, setSelectedField] = useState<{ field: AssistantFieldKey; label: string } | null>(null);
  const [lastTargetField, setLastTargetField] = useState<AssistantFieldKey>("description");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => clearTimeout(timer);
  }, []);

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
    const timer = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 80);
    return () => clearTimeout(timer);
  }, [messages, isGenerating, showFieldsMenu]);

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
    const chatHistory = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.content,
      }));
    return {
      mode,
      targetField,
      fieldTarget: targetField,
      userMessage: instruction,
      chatHistory,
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
    setShowFieldsMenu(false);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: "user",
        content: userVisiblePrompt,
        timestamp: getNowTime(),
      },
    ]);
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
      if (suggestions.length === 1) {
        setLastTargetField(suggestions[0].field);
      } else if (targetField !== "all") {
        setLastTargetField(targetField);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: "bot",
          content:
            String(data?.reply || "").trim() ||
            (suggestions.length
              ? "Te armé estas propuestas. Tocá \"Aplicar cambio\" solo en las que quieras usar:"
              : "Listo, decime si querés mejorar algún campo puntual."),
          suggestions,
          usedWebsite: Boolean(data?.usedWebsite),
          timestamp: getNowTime(),
        },
      ]);
    } catch (error) {
      const errText = error instanceof Error ? error.message : "Error al generar la sugerencia.";
      toast.error(errText);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "bot",
          content: `No pude generar la sugerencia (${errText}). Probá de nuevo en unos segundos.`,
          timestamp: getNowTime(),
        },
      ]);
    } finally {
      setIsGenerating(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  };

  const handleQualificationDoubt = () => {
    setMessages((prev) => [
      ...prev,
      {
        id: `u-qual-${Date.now()}`,
        role: "user",
        content: t("dudas_califico") || "Tengo dudas si califico para TravelGrin",
        timestamp: getNowTime(),
      },
      {
        id: `b-qual-${Date.now() + 1}`,
        role: "bot",
        content:
          "En TravelGrin califican servicios y oportunidades reales para viajeros con propósito (estudios, migraciones/visas, trabajo, alojamiento, salud, negocios o experiencias en destino), ya sea que ofrezcas el servicio directo o seas intermediario verificado.\n\nSi tenés dudas sobre tu caso puntual, escribime qué ofrecés abajo y te digo cómo presentarlo mejor.",
        timestamp: getNowTime(),
      },
    ]);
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
    const pending = suggestions.filter(
      (s) => !appliedKeys[`${msgId}:${s.field}`] && !dismissedKeys[`${msgId}:${s.field}`],
    );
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
    toast.success(`Se aplicaron ${pending.length} cambios${currentStep === "preview" ? " en tu vista previa" : ""}.`);
  };

  const handlePickField = (item: { field: AssistantFieldKey; label: string }) => {
    setSelectedField(item);
    setLastTargetField(item.field);
    setShowFieldsMenu(false);
    setMessages((prev) => [
      ...prev,
      {
        id: `pick-${Date.now()}`,
        role: "bot",
        timestamp: getNowTime(),
        content: `Perfecto, vamos con "${item.label}". Podés tocar "Generar rápido" para que lo arme ahora mismo, o escribirme abajo qué idea, tono o detalle querés incluir:`,
        promptFieldChoice: item,
      },
    ]);
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const handleSubmitChat = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = userInput.trim();
    if (!text || isGenerating) return;
    setUserInput("");
    if (selectedField) {
      const target = selectedField;
      void runAssistant({
        mode: "improve_field",
        targetField: target.field,
        userVisiblePrompt: `[${target.label}] ${text}`,
        instruction: `Para el campo "${target.label}", seguí exactamente esta indicación del oferente: ${text}`,
      });
      return;
    }
    void runAssistant({
      mode: "chat",
      targetField: lastTargetField,
      userVisiblePrompt: text,
      instruction: text,
    });
  };

  const clearChat = () => {
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {}
    setAppliedKeys({});
    setDismissedKeys({});
    setSelectedField(null);
    setShowFieldsMenu(false);
    setMessages([buildWelcomeMessage()]);
    toast.success(t("chat_limpio") || "Chat reiniciado");
  };

  const chatWidget = (
    <div
      className="fixed bottom-4 right-4 w-[calc(100vw-2rem)] max-w-[355px]"
      style={{ zIndex: 2147483500, pointerEvents: "auto" }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-[475px] max-h-[82vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl">
        {/* Header estilo chat flotante */}
        <div
          className="flex-shrink-0 px-3.5 py-3 text-white"
          style={{ backgroundColor: "#2563eb" }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
                <span className="text-sm">🤖</span>
              </div>
              <div>
                <h3 className="text-sm font-semibold leading-tight text-white">
                  {t("asistente_ia") || "Asistente IA"}
                </h3>
                <p className="text-[11px] text-blue-100">
                  {t("en_linea") || "En línea"} ·{" "}
                  {currentStep === "preview" ? "Vista previa" : currentStep === "featured" ? "Destacado" : "Básico"}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={clearChat}
                title="Limpiar chat"
                className="rounded-full p-1.5 text-white transition hover:bg-white/20"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Cerrar"
                className="rounded-full p-1.5 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Barra compacta opcional para elegir campo puntual */}
        <div className="border-b border-slate-100 bg-white px-3 py-2">
          <button
            type="button"
            onClick={() => setShowFieldsMenu((prev) => !prev)}
            className="flex w-full items-center justify-between text-[11px] font-semibold text-blue-600 hover:text-blue-700"
          >
            <span>✨ Elegir un campo puntual para mejorar</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showFieldsMenu ? "rotate-180" : ""}`} />
          </button>
          {showFieldsMenu ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickFields.map((item) => {
                const isActive = selectedField?.field === item.field;
                return (
                  <button
                    key={item.field}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handlePickField(item)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                      isActive
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-600 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Mensajes */}
        <div className="flex-1 overflow-y-auto bg-gray-50 p-3 space-y-3">
          {messages.map((msg) => {
            const visibleSuggestions = (msg.suggestions ?? []).filter(
              (s) => !dismissedKeys[`${msg.id}:${s.field}`],
            );
            const unappliedCount = visibleSuggestions.filter((s) => !appliedKeys[`${msg.id}:${s.field}`]).length;

            return (
              <div key={msg.id} className="flex items-start space-x-2">
                {msg.role === "bot" ? (
                  <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-blue-500">
                    <span className="text-xs text-white">🤖</span>
                  </div>
                ) : null}

                <div
                  className={`max-w-[85%] rounded-xl p-2.5 shadow-sm ${
                    msg.role === "bot"
                      ? "rounded-tl-none bg-white text-gray-900"
                      : "ml-auto rounded-tr-none bg-blue-500 text-white"
                  }`}
                >
                  <p className="whitespace-pre-line text-xs leading-relaxed">{msg.content}</p>

                  {msg.usedWebsite ? (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                      <Globe2 className="h-3 w-3" /> Leyó tu web
                    </span>
                  ) : null}

                  {msg.promptFieldChoice ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() =>
                          void runAssistant({
                            mode: "improve_field",
                            targetField: msg.promptFieldChoice!.field,
                            userVisiblePrompt: `Generar rápido: ${msg.promptFieldChoice!.label}`,
                            instruction: `Generá de forma rápida una propuesta clara y atractiva para el campo "${msg.promptFieldChoice!.label}" usando los datos actuales del formulario.`,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
                        style={{ backgroundColor: "#10b981" }}
                      >
                        <Zap className="h-3 w-3" />
                        Generar rápido
                      </button>
                      <button
                        type="button"
                        onClick={() => inputRef.current?.focus()}
                        className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                      >
                        Escribir mi indicación abajo
                      </button>
                    </div>
                  ) : null}

                  {/* Botones iniciales estilo burbuja original */}
                  {msg.showInitialButtons ? (
                    <div className="mt-2.5 flex flex-col space-y-2">
                      {currentStep === "basic" ? (
                        <button
                          type="button"
                          onClick={handleQualificationDoubt}
                          className="rounded-full px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-95"
                          style={{ backgroundColor: "#f97316" }}
                        >
                          {t("dudas_califico") || "Tengo dudas si califico para TravelGrin"}
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() =>
                          void runAssistant({
                            mode: "review_all",
                            targetField: "all",
                            userVisiblePrompt:
                              currentStep === "preview"
                                ? "Revisá toda mi vista previa y sugerime mejoras"
                                : "Mejorar y completar mi propuesta",
                            instruction:
                              "Revisá todos los campos cargados y proponé mejoras concretas listas para aplicar.",
                          })
                        }
                        className="rounded-full px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-95 disabled:opacity-50"
                        style={{ backgroundColor: "#10b981" }}
                      >
                        {currentStep === "preview"
                          ? "Revisar y perfeccionar mi publicación"
                          : isAdvancedStep
                            ? "Mejorar mi publicación destacada"
                            : t("mejorar_descripcion") || "Mejorar mi título y descripción"}
                      </button>

                      {website && website.trim() ? (
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() =>
                            void runAssistant({
                              mode: "from_website",
                              targetField: "all",
                              userVisiblePrompt: `Sugerir textos desde mi web (${website.trim()})`,
                              instruction:
                                "Leé la web del oferente y proponé textos claros y reales para los campos clave.",
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-95 disabled:opacity-50"
                          style={{ backgroundColor: "#0284c7" }}
                        >
                          <Globe2 className="h-3.5 w-3.5" />
                          Sugerir desde mi web
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Tarjetas de sugerencias aplicables con OK */}
                  {visibleSuggestions.length > 0 ? (
                    <div className="mt-2.5 space-y-2">
                      {visibleSuggestions.map((s) => {
                        const key = `${msg.id}:${s.field}`;
                        const isApplied = Boolean(appliedKeys[key]);

                        return (
                          <div
                            key={key}
                            className={`rounded-xl border p-2.5 ${
                              isApplied ? "border-emerald-200 bg-emerald-50/70" : "border-blue-100 bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                {s.label}
                              </span>
                              {isApplied ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  <Check className="h-3 w-3" /> Aplicado
                                </span>
                              ) : null}
                            </div>

                            <div className="mt-1.5 rounded-lg bg-white p-2 text-[11px] text-slate-800 border border-slate-100">
                              {typeof s.value === "string" ? (
                                <p className="whitespace-pre-line">{s.value}</p>
                              ) : Array.isArray(s.value) && s.field === "howToStartSteps" ? (
                                <ol className="space-y-1">
                                  {(s.value as string[]).map((stepText, idx) => (
                                    <li key={idx}>
                                      <b>{idx + 1}.</b> {stepText}
                                    </li>
                                  ))}
                                </ol>
                              ) : Array.isArray(s.value) && s.field === "faqs" ? (
                                <div className="space-y-1.5">
                                  {(s.value as Array<{ question: string; answer: string }>).map((f, idx) => (
                                    <div key={idx}>
                                      <p className="font-semibold text-slate-900">{f.question}</p>
                                      <p className="text-slate-600">{f.answer}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>

                            {!isApplied ? (
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => applySingleSuggestion(msg.id, s)}
                                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-95"
                                  style={{ backgroundColor: "#10b981" }}
                                >
                                  <Check className="h-3 w-3" />
                                  Aplicar cambio
                                </button>
                                <button
                                  type="button"
                                  disabled={isGenerating}
                                  onClick={() =>
                                    void runAssistant({
                                      mode: "improve_field",
                                      targetField: s.field,
                                      userVisiblePrompt: `Dame otra opción para: ${s.label}`,
                                      instruction: `Generá una alternativa diferente para "${s.label}".`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
                                  style={{ backgroundColor: "#f97316" }}
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  Otra opción
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDismissedKeys((prev) => ({ ...prev, [key]: true }))}
                                  className="px-1.5 py-1 text-[10px] font-medium text-slate-400 hover:text-slate-600"
                                >
                                  Quitar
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
                          className="inline-flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-semibold text-white transition hover:opacity-95"
                          style={{ backgroundColor: "#10b981" }}
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Aplicar todo ({unappliedCount})
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <span
                    className={`mt-1 block text-[10px] ${
                      msg.role === "bot" ? "text-gray-400" : "text-blue-100"
                    }`}
                  >
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            );
          })}

          {isGenerating ? (
            <div className="flex items-start space-x-2">
              <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-blue-500">
                <span className="text-xs text-white">🤖</span>
              </div>
              <div className="rounded-xl rounded-tl-none bg-white p-2.5 shadow-sm">
                <p className="mb-1 text-xs text-gray-600">{t("pensando") || "Pensando..."}</p>
                <div className="flex space-x-1">
                  <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" />
                  <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: "0.1s" }} />
                  <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: "0.2s" }} />
                </div>
              </div>
            </div>
          ) : null}

          <div ref={messagesEndRef} style={{ height: "1px" }} />
        </div>

        {/* Input estilo chat */}
        <form onSubmit={handleSubmitChat} className="flex-shrink-0 border-t border-gray-200 bg-white p-2.5 space-y-2">
          {selectedField ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-blue-50 px-2.5 py-1.5 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold text-blue-800 truncate">Campo: {selectedField.label}</span>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() =>
                    void runAssistant({
                      mode: "improve_field",
                      targetField: selectedField.field,
                      userVisiblePrompt: `Generar rápido: ${selectedField.label}`,
                      instruction: `Generá una propuesta clara y atractiva para "${selectedField.label}".`,
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  <Zap className="h-2.5 w-2.5" /> Rápido
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedField(null)}
                title="Quitar filtro de campo (chat libre)"
                className="shrink-0 rounded-full p-0.5 text-blue-600 hover:bg-blue-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          <div className="flex items-center space-x-2">
            <input
              ref={inputRef}
              type="text"
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmitChat();
                }
              }}
              disabled={isGenerating}
              placeholder={
                selectedField
                  ? `Escribí tu indicación para "${selectedField.label}"...`
                  : "Escribime qué querés mejorar o consultar..."
              }
              className="flex-1 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-gray-100"
            />
            <button
              type="submit"
              disabled={isGenerating || !userInput.trim()}
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-white transition disabled:bg-gray-300"
              style={{ backgroundColor: isGenerating || !userInput.trim() ? "#9ca3af" : "#2563eb" }}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(chatWidget, document.body) : null;
}
