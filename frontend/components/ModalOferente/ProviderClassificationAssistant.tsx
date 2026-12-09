"use client";
import { useEffect,useRef,useState } from "react";
import { Sparkles,ChevronDown } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
export type ClassificationSuggestion={question:string;id:string;value:string;label:string;evidence:string};
type Locale="es"|"en"|"pt"|"it";
const copy={
es:{title:"Sugerir filtros con IA",help:"Analiza la descripción de tu oferta y confirma únicamente las opciones correctas. No se publica nada automáticamente.",run:"Analizar descripción",busy:"Analizando…",empty:"No hay sugerencias respaldadas.",error:"No se pudo analizar. Puedes continuar manualmente.",apply:"Incorporar",done:"Incorporado",limit:"Revisa las opciones y el límite de esta pregunta.",preview:"Modo de prueba, sin llamadas reales."},
en:{title:"Suggest filters with AI",help:"Analyze your offer description and confirm only correct options. Nothing is published automatically.",run:"Analyze description",busy:"Analyzing…",empty:"No supported suggestions.",error:"Analysis unavailable. Continue manually.",apply:"Apply",done:"Applied",limit:"Check the question options and selection limit.",preview:"Test mode, no real requests."},
pt:{title:"Sugerir filtros com IA",help:"Analise a descrição da oferta e confirme apenas opções corretas. Nada é publicado automaticamente.",run:"Analisar descrição",busy:"Analisando…",empty:"Nenhuma sugestão comprovada.",error:"Não foi possível analisar. Continue manualmente.",apply:"Aplicar",done:"Aplicado",limit:"Confira as opções e o limite da pergunta.",preview:"Modo de teste, sem chamadas reais."},
it:{title:"Suggerisci filtri con IA",help:"Analizza la descrizione e conferma solo le opzioni corrette. Nulla viene pubblicato automaticamente.",run:"Analizza descrizione",busy:"Analisi…",empty:"Nessun suggerimento supportato.",error:"Analisi non disponibile. Continua manualmente.",apply:"Applica",done:"Applicato",limit:"Controlla le opzioni e il limite della domanda.",preview:"Modalità prova, nessuna chiamata reale."}
};
export default function ProviderClassificationAssistant({locale,description,preview,disabled,onApply}:{locale:Locale;description:string;preview:boolean;disabled:boolean;onApply:(value:ClassificationSuggestion)=>boolean}){
 const t=copy[locale];const [open,setOpen]=useState(false);const [token,setToken]=useState("");const [reset,setReset]=useState(0);const [busy,setBusy]=useState(false);const [suggestions,setSuggestions]=useState<ClassificationSuggestion[]>([]);const [applied,setApplied]=useState<string[]>([]);const [feedback,setFeedback]=useState("");const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 useEffect(()=>{request.current?.abort();request.current=null;setBusy(false);setSuggestions([]);setApplied([]);setFeedback("");setToken("");setReset(n=>n+1);},[description]);
 const analyze=async()=>{
  if(preview||disabled||busy||request.current||!token||description.trim().length<20)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setFeedback("");setSuggestions([]);setApplied([]);
  try{
   const res=await fetch("/api/oferente-classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale,description,turnstileToken:token}),signal:controller.signal});const data=await res.json();
   if(!res.ok||!data.ok||!Array.isArray(data.suggestions))throw Error();
   const rows=data.suggestions.filter((s:any)=>s&&["question","id","value","label","evidence"].every(k=>typeof s[k]==="string")).slice(0,60);
   if(!controller.signal.aborted){setSuggestions(rows);if(!rows.length)setFeedback(t.empty);}
  }catch{if(!controller.signal.aborted)setFeedback(t.error)}
  finally{if(request.current===controller){request.current=null;setBusy(false);setToken("");setReset(n=>n+1)}}
 };
 return <section className="rounded-2xl border border-[#BFEAF3] bg-white shadow-sm"><button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex w-full items-center gap-3 p-4 text-left text-sm font-semibold text-[#273166]"><Sparkles className="h-5 w-5 text-[#0B8FA3]"/><span className="flex-1">{t.title}</span><ChevronDown className={`h-4 w-4 transition ${open?"rotate-180":""}`}/></button>{open&&<div className="space-y-3 border-t border-cyan-100 p-4"><p className="text-xs text-slate-600">{preview?t.preview:t.help}</p>{!preview&&<TurnstileWidget onTokenChange={setToken} resetKey={reset} size="compact"/>}<button type="button" disabled={preview||disabled||busy||!token||description.trim().length<20} onClick={()=>void analyze()} className="w-full rounded-xl bg-[#273166] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?t.busy:t.run}</button>{feedback&&<p role="status" className="text-sm text-slate-600">{feedback}</p>}{suggestions.map(s=>{const id=s.question+":"+s.id;return <article key={id} className="space-y-2 rounded-xl border p-3"><p className="text-sm font-semibold text-[#273166]">{s.label}</p><p className="break-words text-xs text-slate-600">{s.evidence}</p><button type="button" disabled={disabled||applied.includes(id)} onClick={()=>{if(onApply(s)){setApplied(prev=>[...prev,id]);setFeedback("");}else setFeedback(t.limit);}} className="rounded-lg bg-cyan-50 px-3 py-2 text-xs font-semibold text-[#007D92] disabled:opacity-50">{applied.includes(id)?t.done:t.apply}</button></article>})}</div>}</section>;
}
