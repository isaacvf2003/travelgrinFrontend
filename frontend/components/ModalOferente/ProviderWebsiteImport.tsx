"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe2, Loader2, Sparkles } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
import { normalizeProviderLink } from "@/app/lib/providerLinks";
import type { ClassificationSuggestion } from "./ProviderClassificationAssistant";

export type ImportKey = "title"|"name"|"description"|"destinationCountry"|"destinationCity"|"providerDescription"|"providerStartYear"|"requirements"|"availability"|"included"|"notIncluded"|"headquarterCountry"|"headquarterCity";
type Field = {key:ImportKey;value:string;evidence:string};
type Locale = "es"|"en"|"pt"|"it";
type Props = {
  locale: Locale;
  step: "basic"|"featured"|"all";
  website: string;
  disabled: boolean;
  preview?: boolean;
  existing: Partial<Record<ImportKey,string>>;
  onApply: (key:ImportKey,value:string) => void;
  onLocation: (kind:"destination"|"headquarter",country:string,city:string) => Promise<boolean>;
  onSource: (value:string) => void;
  onBusyChange?: (busy:boolean) => void;
  onSuggestions?: (rows:ClassificationSuggestion[]) => void;
  onComplete?: (hasConflicts:boolean) => void;
  onAllPassports?: (verified: boolean) => void;
  onPublicEmail?: (email:string) => void;
  onMapCandidate?: (url:string) => void;
  onPrice?: (value:{mode:"negotiable"}|{mode:"amount";amount:string;currency:string;period:"day"|"week"|"month"|"year"|"once"}) => void;
  onPreviewImage?: (image:string) => void;
};

const COPY = {
  es:{heading:"Completá desde tu página web",intro:"Opcional. Usá una página pública que tengas autorización para analizar. La IA propone datos respaldados por la fuente; vos decidís cuáles incorporar.",url:"URL pública de tu oferta",run:"Analizar página",running:"Analizando…",empty:"No encontramos datos suficientemente respaldados. Completá el formulario manualmente.",error:"No pudimos analizar esta página. Verificá el enlace y el control de seguridad o completá manualmente.",unavailable:"El importador no está disponible en este momento. Podés seguir completando manualmente.",apply:"Usar dato",replace:"Reemplazar dato",applied:"Incorporado",evidence:"Texto de la fuente",source:"Usar este enlace como web de contacto",confirm:"Revisá los datos antes de incorporarlos. Si cambiás de país, se reemplazan los datos de esa ubicación.",locationError:"Seleccioná manualmente el país correspondiente en el formulario.",missingCountry:"Falta evidencia del país; completá esta ubicación manualmente.",manual:"Revisá los datos sugeridos y completá o corregí lo que falte. Si no se encontró un precio, se propone «a convenir».",destination:"Destino de la actividad",headquarter:"Sede principal",title:"Título",name:"Nombre del oferente",description:"Descripción",destinationCountry:"País de destino",destinationCity:"Ciudad de destino",providerDescription:"Presentación del oferente",providerStartYear:"Año de inicio",requirements:"Requisitos",availability:"Disponibilidad",included:"Qué incluye",notIncluded:"Qué no incluye",headquarterCountry:"País de la sede",headquarterCity:"Ciudad de la sede"},
  en:{heading:"Fill in from your website",intro:"Optional. Use a public page you are authorized to analyze. AI proposes source-backed facts; you decide which to use.",url:"Public offer URL",run:"Analyze page",running:"Analyzing…",empty:"No sufficiently supported facts were found. Fill in the form manually.",error:"We couldn't analyze this page. Check the link and security challenge or fill in manually.",unavailable:"Import is currently unavailable. You can continue manually.",apply:"Use fact",replace:"Replace value",applied:"Added",evidence:"Source excerpt",source:"Use this link as the contact website",confirm:"Review before applying. Changing a country replaces the details of that location.",locationError:"Select the correct country manually in the form.",missingCountry:"Country evidence is missing; complete this location manually.",manual:"Categories, passports, prices, additional links and images are entered manually.",destination:"Activity destination",headquarter:"Main headquarters",title:"Title",name:"Provider name",description:"Description",destinationCountry:"Destination country",destinationCity:"Destination city",providerDescription:"About the provider",providerStartYear:"Year established",requirements:"Requirements",availability:"Availability",included:"What's included",notIncluded:"What's not included",headquarterCountry:"Headquarters country",headquarterCity:"Headquarters city"},
  pt:{heading:"Preencha a partir do seu site",intro:"Opcional. Use uma página pública que você tem autorização para analisar. A IA sugere dados apoiados pela fonte; você decide quais usar.",url:"URL pública da oferta",run:"Analisar página",running:"Analisando…",empty:"Não encontramos dados suficientemente comprovados. Preencha manualmente.",error:"Não foi possível analisar esta página. Verifique o link e o controle de segurança ou preencha manualmente.",unavailable:"A importação não está disponível no momento. Continue manualmente.",apply:"Usar dado",replace:"Substituir dado",applied:"Adicionado",evidence:"Trecho da fonte",source:"Usar este link como site de contato",confirm:"Revise os dados antes de aplicar. Mudar o país substitui os dados dessa localização.",locationError:"Selecione manualmente o país correto no formulário.",missingCountry:"Falta evidência do país; preencha esta localização manualmente.",manual:"Categorias, passaportes, preços, links adicionais e imagens são preenchidos manualmente.",destination:"Destino da atividade",headquarter:"Sede principal",title:"Título",name:"Nome do ofertante",description:"Descrição",destinationCountry:"País de destino",destinationCity:"Cidade de destino",providerDescription:"Apresentação do ofertante",providerStartYear:"Ano de início",requirements:"Requisitos",availability:"Disponibilidade",included:"O que inclui",notIncluded:"O que não inclui",headquarterCountry:"País da sede",headquarterCity:"Cidade da sede"},
  it:{heading:"Compila dal tuo sito web",intro:"Facoltativo. Usa una pagina pubblica che sei autorizzato ad analizzare. L’IA propone dati supportati dalla fonte; scegli tu quali usare.",url:"URL pubblico dell’offerta",run:"Analizza pagina",running:"Analisi…",empty:"Non abbiamo trovato dati sufficientemente supportati. Compila manualmente.",error:"Impossibile analizzare la pagina. Controlla il link e la verifica di sicurezza o compila manualmente.",unavailable:"Importazione al momento non disponibile. Puoi continuare manualmente.",apply:"Usa dato",replace:"Sostituisci dato",applied:"Aggiunto",evidence:"Estratto della fonte",source:"Usa questo link come sito di contatto",confirm:"Rivedi i dati prima di applicarli. Cambiare paese sostituisce i dati di quella posizione.",locationError:"Seleziona manualmente il paese corretto nel modulo.",missingCountry:"Mancano prove del paese; compila manualmente questa posizione.",manual:"Categorie, passaporti, prezzi, link aggiuntivi e immagini si inseriscono manualmente.",destination:"Destinazione dell’attività",headquarter:"Sede principale",title:"Titolo",name:"Nome dell’offerente",description:"Descrizione",destinationCountry:"Paese di destinazione",destinationCity:"Città di destinazione",providerDescription:"Presentazione dell’offerente",providerStartYear:"Anno di inizio",requirements:"Requisiti",availability:"Disponibilità",included:"Cosa include",notIncluded:"Cosa non include",headquarterCountry:"Paese della sede",headquarterCity:"Città della sede"}
} as const;

const BASIC_KEYS: ImportKey[] = ["title","name","description","destinationCountry","destinationCity"];
const FEATURED_KEYS: ImportKey[] = ["providerDescription","providerStartYear","requirements","availability","included","notIncluded","headquarterCountry","headquarterCity"];

export default function ProviderWebsiteImport({locale,step,website,disabled,preview=false,existing,onApply,onLocation,onSource,onBusyChange,onSuggestions,onComplete,onAllPassports,onPublicEmail,onMapCandidate,onPrice,onPreviewImage}:Props) {
  const c = COPY[locale];
  const [open,setOpen] = useState(step==="all");
  const [url,setUrl] = useState(website || "");
  const [token,setToken] = useState("");
  const [reset,setReset] = useState(0);
  const [busy,setBusy] = useState(false);
  const [applyingLocation,setApplyingLocation] = useState(false);
  const [fields,setFields] = useState<Field[]>([]);
  const [source,setSource] = useState("");
  const [foundImage,setFoundImage] = useState("");
  const [error,setError] = useState("");
  const [searched,setSearched] = useState(false);
  const [applied,setApplied] = useState<string[]>([]);
  const abort = useRef<AbortController|null>(null);
  const inFlight = useRef(false);
  useEffect(()=>()=>{abort.current?.abort();onBusyChange?.(false);},[onBusyChange]);
  const normalizedUrl = normalizeProviderLink(url);
  const allowed = step === "all" ? [...BASIC_KEYS,...FEATURED_KEYS] : step === "basic" ? BASIC_KEYS : FEATURED_KEYS;

  async function analyze() {
    if (preview || disabled || !normalizedUrl || !token || inFlight.current) return;
    inFlight.current = true;
    setBusy(true); onBusyChange?.(true); setError(""); setFields([]); setSource(""); setFoundImage(""); setSearched(false); setApplied([]);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const response = await fetch("/api/oferente-scrape",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({url:normalizedUrl,step,locale,turnstileToken:token}),signal:controller.signal
      });
      const data = await response.json().catch(()=>null);
      if (!response.ok || !data?.ok) {
        setError(response.status===503 || response.status===404 ? c.unavailable : c.error);
        return;
      }
      const suggestions:Field[] = Array.isArray(data.fields) ? data.fields.filter((field:any)=>field && allowed.includes(field.key) && typeof field.value==="string" && typeof field.evidence==="string") : [];
      if(controller.signal.aborted)return;
      setFields(suggestions);
      const sourceUrl=normalizeProviderLink(data.source)||"";
      setSource(sourceUrl);
      if(step==="all"){
        const used:string[]=[];
        const locationKeys:ImportKey[]=["destinationCountry","destinationCity","headquarterCountry","headquarterCity"];
        for(const field of suggestions){
          if(locationKeys.includes(field.key)||existing[field.key]?.trim())continue;
          onApply(field.key,field.value);
          used.push(field.key);
        }
        if(sourceUrl){onSource(sourceUrl);setUrl(sourceUrl);used.push("source");}
        for(const kind of ["destination","headquarter"] as const){
          const countryKey:ImportKey=kind==="destination"?"destinationCountry":"headquarterCountry";
          const cityKey:ImportKey=kind==="destination"?"destinationCity":"headquarterCity";
          const country=suggestions.find(field=>field.key===countryKey);
          const city=suggestions.find(field=>field.key===cityKey);
          // Preserve locations the provider already entered; imports fill empty fields only.
          if(country&&!existing[countryKey]?.trim()&&!existing[cityKey]?.trim()&&!controller.signal.aborted){
            try{if(await onLocation(kind,country.value,city?.value||""))used.push(kind);else setError(c.locationError);}catch{setError(c.locationError);}
          }
        }
        if(controller.signal.aborted)return;
        setApplied(used);
        if(Array.isArray(data.suggestions))onSuggestions?.(data.suggestions.filter((row:any)=>row&&["question","id","value","label","evidence"].every(key=>typeof row[key]==="string")).slice(0,60));
        if(data.passportStatus==="all" || (data.passportStatus==null && data.allPassports===true)) onAllPassports?.(true);
        else if(data.passportStatus==="unknown") onAllPassports?.(false);
        if(typeof data.publicEmail==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.publicEmail))onPublicEmail?.(data.publicEmail);
        if(used.includes("destination")&&typeof data.mapCandidate==="string"){
          const map=normalizeProviderLink(data.mapCandidate,"map");
          if(map)onMapCandidate?.(map);
        }
        if(data.priceQuote?.mode==="negotiable")onPrice?.({mode:"negotiable"});
        if(data.priceQuote?.mode==="amount"&&typeof data.priceQuote.amount==="string"&&typeof data.priceQuote.currency==="string"&&["day","week","month","year","once"].includes(data.priceQuote.period))onPrice?.(data.priceQuote);
        if(!data.priceQuote)onPrice?.({mode:"negotiable"});
        if(typeof data.previewImage==="string"&&data.previewImage.length<=700000&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(data.previewImage)){setFoundImage(data.previewImage);onPreviewImage?.(data.previewImage);}
      }
      setSearched(true);
      if(suggestions.length)onComplete?.(suggestions.some(field=>Boolean(existing[field.key]?.trim())&&existing[field.key]?.trim()!==field.value.trim()));
    } catch {
      if (!controller.signal.aborted) setError(c.error);
    } finally {
      if (!controller.signal.aborted) { setBusy(false); onBusyChange?.(false); setToken(""); setReset(n=>n+1); }
      inFlight.current = false;
    }
  }

  const group = step !== "featured" ? "destination" : "headquarter";
  const countryKey:ImportKey = step !== "featured" ? "destinationCountry" : "headquarterCountry";
  const cityKey:ImportKey = step !== "featured" ? "destinationCity" : "headquarterCity";
  const country = fields.find(field=>field.key===countryKey);
  const city = fields.find(field=>field.key===cityKey);
  const singleFields = fields.filter(field=>field.key!==countryKey && field.key!==cityKey && (step!=="all"||!["headquarterCountry","headquarterCity"].includes(field.key)));
  const buttonText = (key:string,hasExisting:boolean)=>applied.includes(key)?c.applied:hasExisting?c.replace:c.apply;

  return <section className="rounded-2xl border border-[#BFEAF3] bg-white shadow-sm">
    <button type="button" aria-expanded={open} disabled={disabled||busy||applyingLocation} onClick={()=>{if(!open&&!url)setUrl(website);setOpen(v=>!v);}} className="flex w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B8FA3] disabled:opacity-60">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EAF9FB] text-[#0B8FA3]"><Sparkles className="h-5 w-5"/></span>
      <span className="min-w-0 flex-1 text-sm font-semibold text-[#273166]">{c.heading}</span>
      <ChevronDown className={"h-5 w-5 shrink-0 text-[#0B8FA3] transition-transform "+(open?"rotate-180":"")}/>
    </button>
    {open&&<div className="space-y-3 border-t border-[#BFEAF3] p-4">
      <p className="text-xs leading-relaxed text-slate-600">{step==="all"?({es:"Introduce la URL pública de tu oferta. Incorporaremos los datos respaldados por la página para que puedas revisarlos antes de publicar.",en:"Enter your public offer URL. We will fill in supported facts for you to review before publishing.",pt:"Insira a URL pública da oferta. Preencheremos os dados comprovados para revisão antes da publicação.",it:"Inserisci l’URL pubblico dell’offerta. Compileremo i dati verificabili da rivedere prima di pubblicare."} as const)[locale]:c.intro}</p>
      {step==="all"&&Object.values(existing).some(value=>value?.trim())&&<p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">{({es:"Ya hay datos en este borrador. El análisis conserva tus selecciones, fotos y ubicaciones; podés reemplazar los textos encontrados. Si es otra oferta, elegí «Empezar una publicación nueva» antes de analizar.",en:"This draft already contains details. Analysis keeps your selections, photos and locations; you can replace text found on the website. For a different offer, choose Start a new publication first.",pt:"Este rascunho já contém dados. A análise mantém seleções, fotos e locais; você pode substituir os textos encontrados. Para outra oferta, comece uma nova publicação antes.",it:"Questa bozza contiene già dati. L’analisi conserva selezioni, foto e luoghi; puoi sostituire i testi trovati. Per un’altra offerta, inizia prima una nuova pubblicazione."} as const)[locale]}</p>}
      <label className="block text-xs font-medium text-[#273166]">{c.url}
        <span className="relative mt-1 block">
          <Globe2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B8FA3]"/>
          <input value={url} disabled={busy||disabled} onChange={event=>{setUrl(event.target.value);if(step==="all")onSource(event.target.value);setFields([]);setSource("");setFoundImage("");setSearched(false);setApplied([]);setError("");}} maxLength={700} autoComplete="off" inputMode="url" placeholder="https://..." className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-base text-slate-900 outline-none focus:border-[#0B8FA3] focus:ring-2 focus:ring-[#00A9C6]/20"/>
        </span>
      </label>
      {!preview&&<TurnstileWidget onTokenChange={setToken} resetKey={reset} size="compact" className="max-w-full"/>}
      <button type="button" disabled={preview||disabled||busy||!token||!normalizedUrl} onClick={()=>void analyze()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#273166] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1d2550] disabled:opacity-50">{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<Sparkles className="h-4 w-4"/>}{busy?c.running:c.run}</button>
      {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
      {step==="all"&&searched&&fields.length>0&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{({es:"Análisis terminado. Revisá las sugerencias y continuá al paso 2.",en:"Analysis complete. Review the suggestions and continue to step 2.",pt:"Análise concluída. Revise as sugestões e continue para a etapa 2.",it:"Analisi completata. Controlla i suggerimenti e passa al punto 2."} as const)[locale]}</p>}
      {foundImage&&<div className="space-y-2 rounded-xl border border-cyan-100 p-3"><p className="text-xs font-semibold text-[#273166]">{({es:"Imagen encontrada en la web: revisá que corresponda a tu oferta",en:"Website image: check it matches your offer",pt:"Imagem do site: verifique se corresponde à sua oferta",it:"Immagine del sito: verifica che corrisponda alla tua offerta"} as const)[locale]}</p><img src={foundImage} alt="" className="max-h-36 w-full rounded-lg object-contain"/></div>}
      {searched&&fields.length===0&&<p role="status" className="text-sm text-slate-600">{c.empty}</p>}
      {source&&step==="basic"&&<button type="button" disabled={disabled||busy||applied.includes("source")} onClick={()=>{onSource(source);setApplied(prev=>[...prev,"source"]);}} className="break-words text-left text-sm font-semibold text-[#007D92] disabled:opacity-50">{applied.includes("source")?c.applied:c.source}</button>}
      {fields.length>0&&<p role="status" className="text-xs leading-relaxed text-slate-600">{step==="all"?({es:"Datos incorporados. Revisa y completa los que falten al continuar.",en:"Facts added. Review and complete missing details as you continue.",pt:"Dados incorporados. Revise e complete o que falta ao continuar.",it:"Dati incorporati. Controlla e completa quelli mancanti continuando."} as const)[locale]:c.confirm}</p>}
      {step==="all"&&fields.some(field=>!["destinationCountry","destinationCity","headquarterCountry","headquarterCity"].includes(field.key)&&Boolean(existing[field.key]?.trim())&&!applied.includes(field.key))&&<button type="button" disabled={disabled||busy} onClick={()=>{const replaced:string[]=[];for(const field of fields){if(["destinationCountry","destinationCity","headquarterCountry","headquarterCity"].includes(field.key))continue;onApply(field.key,field.value);replaced.push(field.key);}setApplied(prev=>[...new Set([...prev,...replaced])]);}} className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-[#007D92]">{({es:"Reemplazar textos con los datos de la web",en:"Replace text with website data",pt:"Substituir textos pelos dados do site",it:"Sostituisci i testi con i dati del sito"} as const)[locale]}</button>}
      {singleFields.map(field=><article key={field.key} className="space-y-2 rounded-xl border border-slate-200 p-3">
        <h4 className="text-xs font-bold text-[#273166]">{c[field.key]}</h4>
        <p className="break-words text-sm text-slate-900">{field.value}</p>
        <details className="text-xs text-slate-600"><summary className="cursor-pointer font-medium">{c.evidence}</summary><p className="mt-1 break-words leading-relaxed">{field.evidence}</p></details>
        <button type="button" disabled={disabled||busy||applied.includes(field.key)} onClick={()=>{onApply(field.key,field.value);setApplied(prev=>[...prev,field.key]);}} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#007D92] disabled:opacity-50">{applied.includes(field.key)&&<Check className="h-4 w-4"/>}{buttonText(field.key,Boolean(existing[field.key]))}</button>
      </article>)}
      {(country||city)&&<article className="space-y-2 rounded-xl border border-slate-200 p-3">
        <h4 className="text-xs font-bold text-[#273166]">{c[group]}</h4>
        {[country,city].filter((field):field is Field=>Boolean(field)).map(field=><div key={field.key}><p className="break-words text-sm text-slate-900">{c[field.key]}: {field.value}</p><details className="text-xs text-slate-600"><summary className="cursor-pointer">{c.evidence}</summary><p className="mt-1 break-words">{field.evidence}</p></details></div>)}
        {!country?<p className="text-xs text-slate-500">{c.missingCountry}</p>:<button type="button" disabled={disabled||busy||applyingLocation||applied.includes(group)} onClick={async()=>{setApplyingLocation(true);try{if(await onLocation(group,country.value,city?.value||"")){setApplied(prev=>[...prev,group]);setError("");}else setError(c.locationError);}catch{setError(c.locationError);}finally{setApplyingLocation(false);}}} className="min-h-9 rounded-lg bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#007D92] disabled:opacity-50">{buttonText(group,Boolean(existing[countryKey]||existing[cityKey]))}</button>}
      </article>}
      <p className="text-xs leading-relaxed text-slate-500">{c.manual}</p>
    </div>}
  </section>;
}
