"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
type Locale = "es"|"en"|"pt"|"it";
const copy = {
  es: { title: "Reformular título con IA", description: "Reformular descripción con IA", checking: "Verificando seguridad…", busy: "Preparando una nueva versión…", apply: "Usar esta versión", error: "No pudimos reformular el texto. Volvé a intentarlo o editalo directamente.", suggestion: "Versión sugerida" },
  en: { title: "Rewrite title with AI", description: "Rewrite description with AI", checking: "Checking security…", busy: "Preparing a new version…", apply: "Use this version", error: "We couldn't rewrite the text. Try again or edit it directly.", suggestion: "Suggested version" },
  pt: { title: "Reformular título com IA", description: "Reformular descrição com IA", checking: "Verificando a segurança…", busy: "Preparando uma nova versão…", apply: "Usar esta versão", error: "Não foi possível reformular o texto. Tente novamente ou edite diretamente.", suggestion: "Versão sugerida" },
  it: { title: "Riformula il titolo con IA", description: "Riformula la descrizione con IA", checking: "Verifica di sicurezza…", busy: "Preparazione di una nuova versione…", apply: "Usa questa versione", error: "Impossibile riformulare il testo. Riprova o modificalo direttamente.", suggestion: "Versione suggerita" },
} as const;

export default function ProviderRewrite({locale,name,description,destination,answers,disabled,field,onApply}:{locale:Locale;name:string;description:string;destination:string;answers:string;disabled:boolean;field:"title"|"description";onApply:(value:string)=>void}){
  const t = copy[locale];
  const [status, setStatus] = useState<"idle" | "checking" | "writing" | "error">("idle");
  const [result, setResult] = useState("");
  const request = useRef<AbortController | null>(null);
  const active = status === "checking" || status === "writing";

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => {
    if (status !== "checking") return;
    const timer = setTimeout(() => setStatus("error"), 90000);
    return () => clearTimeout(timer);
  }, [status]);

  const onToken = useCallback(async (token: string) => {
    if (!token || status !== "checking" || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("writing");
    const timer = setTimeout(() => controller.abort(), 55000);

    try {
      const response = await fetch("/api/oferente-classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, name, description, destination, answers, turnstileToken: token }),
        signal: controller.signal,
      });
      const data = await response.json();
      const text = data?.draft?.[field];
      if (!response.ok || !data?.ok || typeof text !== "string" || !text.trim()) throw new Error();
      if (request.current === controller) {
        setResult(text.trim().slice(0, field === "title" ? 100 : 4000));
        setStatus("idle");
      }
    } catch {
      if (request.current === controller) setStatus("error");
    } finally {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }, [answers, description, destination, field, locale, name, status]);

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || active || !description.trim()}
        onClick={() => { setResult(""); setStatus("checking"); }}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2 text-sm font-semibold text-[#007D92] shadow-sm transition hover:border-[#0B8FA3] hover:bg-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B8FA3] disabled:opacity-60"
      >
        {active ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Sparkles aria-hidden="true" className="h-4 w-4" />}
        {t[field]}
      </button>
      <div role="status" className="text-xs text-slate-600">
        {status === "checking" ? t.checking : status === "writing" ? t.busy : ""}
      </div>
      {status === "checking" && <TurnstileWidget onTokenChange={onToken} appearance="interaction-only" centered />}
      {status === "error" && <p role="alert" className="text-sm text-rose-700">{t.error}</p>}
      {result && (
        <div className="space-y-2 rounded-xl border border-cyan-100 bg-cyan-50 p-3 text-sm text-[#273166]">
          <p className="font-semibold">{t.suggestion}</p>
          <p className="whitespace-pre-wrap break-words">{result}</p>
          <button type="button" disabled={disabled} onClick={() => { onApply(result); setResult(""); }} className="min-h-10 rounded-lg bg-[#273166] px-3 py-2 font-semibold text-white disabled:opacity-60">
            {t.apply}
          </button>
        </div>
      )}
    </div>
  );
}
