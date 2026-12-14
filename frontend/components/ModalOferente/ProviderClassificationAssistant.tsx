"use client";
import { useEffect,useRef,useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
export type ClassificationSuggestion={question:string;id:string;value:string;label:string;evidence:string};
export type PublicationDraft=Partial<Record<"title"|"description"|"requirements"|"availability"|"included"|"notIncluded"|"providerDescription",string>>;
type Locale="es"|"en"|"pt"|"it";
const copy={
es:{title:"Filtros sugeridos por IA",help:"La IA propuso estos filtros. Toca «Cambiar» si algo no va.",waiting:"Verificando seguridad para preparar tu publicación…",busy:"Preparando título, descripción y filtros…",retry:"Reintentar con IA",run:"Analizar oferta",empty:"Revisa los campos que faltan. Puedes completarlos manualmente.",error:"No pudimos preparar la publicación con IA. Puedes reintentar o completar los datos.",limit:"Se alcanzó el límite de análisis. Intenta más tarde o continúa manualmente.",challenge:"No se pudo validar la seguridad. Reintenta cuando termine la verificación.",input:"Añade una descripción de tu oferta y completa las preguntas anteriores.",preview:"Vista de prueba: no se consume IA.",apply:"Incorporar",done:"Incorporado",draft:"Usar borrador"},
en:{title:"AI-suggested filters",help:"AI suggested these filters. Select Change if anything is incorrect.",waiting:"Checking security before preparing your publication…",busy:"Preparing title, description and filters…",retry:"Retry AI",run:"Analyze offer",empty:"Review any missing fields. You can fill them manually.",error:"We couldn't prepare your publication with AI. Retry or fill in the details manually.",limit:"Analysis limit reached. Try later or continue manually.",challenge:"Security verification failed. Retry after verification.",input:"Add an offer description and complete the previous questions.",preview:"Test preview: no AI usage.",apply:"Apply",done:"Applied",draft:"Use draft"},
pt:{title:"Filtros sugeridos pela IA",help:"A IA sugeriu estes filtros. Toque em Alterar se algo estiver incorreto.",waiting:"Verificando segurança antes de preparar a publicação…",busy:"Preparando título, descrição e filtros…",retry:"Tentar novamente",run:"Analisar oferta",empty:"Revise os campos que faltam. Você pode preenchê-los manualmente.",error:"Não foi possível preparar a publicação com IA. Tente novamente ou preencha manualmente.",limit:"Limite de análise atingido. Tente mais tarde ou continue manualmente.",challenge:"Falha na verificação de segurança. Tente novamente após a verificação.",input:"Adicione uma descrição e complete as perguntas anteriores.",preview:"Modo de teste: sem consumo de IA.",apply:"Aplicar",done:"Aplicado",draft:"Usar rascunho"},
it:{title:"Filtri suggeriti dall’IA",help:"L’IA ha suggerito questi filtri. Tocca Modifica se qualcosa non va.",waiting:"Verifica di sicurezza prima di preparare la pubblicazione…",busy:"Preparazione di titolo, descrizione e filtri…",retry:"Riprova con IA",run:"Analizza offerta",empty:"Controlla i campi mancanti. Puoi completarli manualmente.",error:"Impossibile preparare la pubblicazione con IA. Riprova o compila manualmente.",limit:"Limite di analisi raggiunto. Riprova più tardi o continua manualmente.",challenge:"Verifica di sicurezza non riuscita. Riprova dopo la verifica.",input:"Aggiungi una descrizione e completa le domande precedenti.",preview:"Modalità prova: nessun consumo IA.",apply:"Applica",done:"Applicato",draft:"Usa bozza"}
};
export default function ProviderClassificationAssistant({locale,description,name="",destination="",answers="",auto=false,preview,disabled,completed=false,onComplete,onApply,onDraft,onSuggestions}:{locale:Locale;description:string;name?:string;destination?:string;answers?:string;auto?:boolean;preview:boolean;disabled:boolean;completed?:boolean;onComplete?:()=>void;onApply:(value:ClassificationSuggestion)=>boolean;onDraft?:(draft:PublicationDraft)=>void;onSuggestions?:(rows:ClassificationSuggestion[])=>string[]}){
 const t=copy[locale];
 const [token,setToken]=useState("");
 const [reset,setReset]=useState(0);
 const [busy,setBusy]=useState(false);
 const [success,setSuccess]=useState(false);
 const [feedback,setFeedback]=useState<"error"|"limit"|"challenge"|"empty"|null>(null);
 const [suggestions,setSuggestions]=useState<ClassificationSuggestion[]>([]);
 const [applied,setApplied]=useState<string[]>([]);
 const [draft,setDraft]=useState<PublicationDraft|null>(null);
 const request=useRef<AbortController|null>(null);
 const attempted=useRef(false);
 const latest=useRef({onApply,onDraft,onSuggestions,onComplete});
 latest.current={onApply,onDraft,onSuggestions,onComplete};
 const enough=Boolean(description.trim()&&(description.trim().length>=20||answers.trim().length>=20));
 const done=completed||success;
 const checking=auto&&!preview&&!disabled&&enough&&!done&&!busy&&!feedback;
 const pending=busy||checking;
 useEffect(()=>{
  if(!checking||token)return;
  const timer=setTimeout(()=>setFeedback("challenge"),90000);
  return()=>clearTimeout(timer);
 },[checking,token,reset]);
 useEffect(()=>{return()=>{request.current?.abort();request.current=null;};},[]);
 useEffect(()=>{request.current?.abort();request.current=null;attempted.current=false;setBusy(false);setSuccess(false);setFeedback(null);setSuggestions([]);setApplied([]);setDraft(null);setToken("");setReset(n=>n+1);},[description,name,destination,locale]);
 const analyze=async()=>{
  if(preview||disabled||busy||request.current||!token||!enough||done)return;
  attempted.current=true;
  const controller=new AbortController();request.current=controller;
  const timer=setTimeout(()=>controller.abort(),55000);
  setBusy(true);setFeedback(null);
  try{
   const res=await fetch("/api/oferente-classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale,description,name,destination,answers,turnstileToken:token}),signal:controller.signal});
   const data=await res.json().catch(()=>null);
   if(!res.ok||!data?.ok||!Array.isArray(data.suggestions)){
    if(request.current===controller)setFeedback(res.status===429?"limit":data?.code==="CHALLENGE"||data?.code==="CHALLENGE_UNAVAILABLE"?"challenge":"error");
    return;
   }
   const rows:ClassificationSuggestion[]=data.suggestions.filter((s:any)=>s&&["question","id","value","label","evidence"].every(k=>typeof s[k]==="string")).slice(0,60);
   const result:PublicationDraft={};
   for(const key of ["title","description","requirements","availability","included","notIncluded","providerDescription"] as const){const value=data.draft?.[key];if(typeof value==="string"&&value.trim())result[key]=value.slice(0,key==="title"?100:key==="description"?4000:500);}
   if(controller.signal.aborted||request.current!==controller)return;
   setSuggestions(rows);
   if(Object.keys(result).length)setDraft(result);
   if(auto){
    if(latest.current.onSuggestions)setApplied(latest.current.onSuggestions(rows));
    if(Object.keys(result).length)latest.current.onDraft?.(result);
    if(rows.length||Object.keys(result).length){setSuccess(true);latest.current.onComplete?.();}
   }
   if(!rows.length&&!Object.keys(result).length)setFeedback("empty");
  }catch{if(request.current===controller)setFeedback("error");}
  finally{clearTimeout(timer);if(request.current===controller){request.current=null;setBusy(false);setToken("");setReset(n=>n+1);}}
 };
 useEffect(()=>{if(auto&&!preview&&!disabled&&!busy&&token&&enough&&!done&&!feedback&&!attempted.current)void analyze();},[auto,preview,disabled,busy,token,enough,done,feedback]);
 return <section className={`space-y-2 text-sm text-[#273166] ${auto ? "rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4" : ""}`}>
  <div className="flex items-center gap-2 font-semibold">{pending?<Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-[#0B8FA3]"/>:<Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0B8FA3]"/>}{t.title}</div>
  {preview?<p className="text-xs text-slate-600">{t.preview}</p>:done&&auto?<p className="text-xs text-slate-600">{t.help}</p>:<>
   {!enough?<p role="status" className="text-xs text-slate-600">{t.input}</p>:<>
    <p role="status" className="text-xs text-slate-600">{busy?t.busy:feedback?t[feedback]:checking?t.waiting:t.help}</p>
    <TurnstileWidget onTokenChange={setToken} resetKey={reset} appearance="interaction-only" centered/>
    {(!auto||feedback)&&<button type="button" disabled={disabled||busy||(!auto&&!token)} onClick={()=>{
      if(token){void analyze();return;}
      attempted.current=false;
      setFeedback(null);
      setReset(value=>value+1);
    }} className="rounded-lg border border-cyan-200 bg-white px-3 py-2 text-xs font-semibold text-[#007D92] disabled:opacity-50">{busy?t.busy:feedback?t.retry:t.run}</button>}
   </>}
   {!auto&&draft&&<button type="button" disabled={disabled} onClick={()=>onDraft?.(draft)} className="rounded-lg bg-cyan-50 px-3 py-2 text-xs font-semibold text-[#007D92]">{t.draft}</button>}
   {!auto&&suggestions.map(s=>{const id=s.question+":"+s.id;return <div key={id} className="flex items-center justify-between gap-2 rounded-lg border p-2"><span>{s.label}</span><button type="button" disabled={disabled||applied.includes(id)} onClick={()=>{if(latest.current.onApply(s))setApplied(prev=>[...prev,id]);}} className="text-xs font-semibold text-[#007D92]">{applied.includes(id)?t.done:t.apply}</button></div>})}
  </>}
 </section>;
}
