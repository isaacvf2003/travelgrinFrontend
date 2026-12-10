"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
type Locale = "es"|"en"|"pt"|"it";
const copy = {
 es:{button:"Reformular título y descripción con IA",busy:"Preparando una nueva versión…",help:"La IA usará la información que completaste. Revisá la propuesta antes de aplicarla.",apply:"Usar esta versión",error:"No pudimos reformular el texto. Podés volver a intentarlo o editarlo manualmente.",title:"Título sugerido",description:"Descripción sugerida"},
 en:{button:"Rewrite title and description with AI",busy:"Preparing a new version…",help:"AI will use the information you entered. Review the suggestion before applying it.",apply:"Use this version",error:"We couldn't rewrite the text. Retry or edit it manually.",title:"Suggested title",description:"Suggested description"},
 pt:{button:"Reformular título e descrição com IA",busy:"Preparando uma nova versão…",help:"A IA usará os dados informados. Revise a sugestão antes de aplicá-la.",apply:"Usar esta versão",error:"Não foi possível reformular. Tente novamente ou edite manualmente.",title:"Título sugerido",description:"Descrição sugerida"},
 it:{button:"Riformula titolo e descrizione con IA",busy:"Preparazione di una nuova versione…",help:"L’IA userà i dati inseriti. Controlla la proposta prima di applicarla.",apply:"Usa questa versione",error:"Impossibile riformulare. Riprova o modifica manualmente.",title:"Titolo suggerito",description:"Descrizione suggerita"}
} as const;
export default function ProviderRewrite({locale,name,description,destination,answers,disabled,onApply}:{locale:Locale;name:string;description:string;destination:string;answers:string;disabled:boolean;onApply:(title:string,description:string)=>void}){
 const t=copy[locale]; const [open,setOpen]=useState(false); const [token,setToken]=useState(""); const [reset,setReset]=useState(0); const [busy,setBusy]=useState(false); const [error,setError]=useState(false); const [result,setResult]=useState<{title:string;description:string}|null>(null); const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function run(){
  if(disabled||busy||!token||!description.trim()||request.current)return;
  const controller=new AbortController(); request.current=controller; let timedOut=false; const timer=setTimeout(()=>{timedOut=true;controller.abort();},55000); setBusy(true);setError(false);setResult(null);
  try{const res=await fetch("/api/oferente-classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale,name,description,destination,answers,turnstileToken:token}),signal:controller.signal});const data=await res.json();if(!res.ok||!data?.ok||typeof data?.draft?.title!=="string"||typeof data?.draft?.description!=="string")throw new Error();if(!controller.signal.aborted)setResult({title:data.draft.title.slice(0,120),description:data.draft.description.slice(0,500)});}
  catch{if(!controller.signal.aborted||timedOut)setError(true);}finally{clearTimeout(timer);if(request.current===controller){request.current=null;setBusy(false);setToken("");setReset(n=>n+1);}}
 }
 return <section className="rounded-xl border border-cyan-100 bg-white p-3"><button type="button" disabled={disabled} onClick={()=>setOpen(v=>!v)} aria-expanded={open} className="flex items-center gap-2 text-sm font-semibold text-[#007D92]"><Sparkles className="h-4 w-4"/>{t.button}</button>{open&&<div className="mt-3 space-y-3"><p className="text-xs text-slate-600">{t.help}</p><TurnstileWidget onTokenChange={setToken} resetKey={reset} size="compact"/><button type="button" disabled={disabled||busy||!token||!description.trim()} onClick={()=>void run()} className="rounded-lg bg-[#273166] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?t.busy:t.button}</button>{error&&<p role="alert" className="text-xs text-rose-700">{t.error}</p>}{result&&<div className="space-y-2 rounded-xl bg-cyan-50 p-3 text-sm text-[#273166]"><p><strong>{t.title}: </strong>{result.title}</p><p><strong>{t.description}: </strong>{result.description}</p><button type="button" onClick={()=>{onApply(result.title,result.description);setResult(null);}} className="rounded-lg bg-white px-3 py-2 font-semibold text-[#007D92]">{t.apply}</button></div>}</div>}</section>;
}
