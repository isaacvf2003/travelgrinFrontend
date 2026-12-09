"use client";
import { useEffect, useMemo, useState } from "react";
import ModalOferente from "@/components/ModalOferente";
import { emptyFormConfig, genericCatalog, sanitizeFormConfig, providerQuestions, questionTaxonomy, defaultSourceIds, type CatalogCategory, type CatalogBlock, type FormQuestionConfig, type ProviderFormConfig, type ConditionalInput } from "@/app/lib/providerFormConfig";
import { Monitor, Smartphone, Tablet, Settings2, Save, RefreshCw } from "lucide-react";
type Stage="intro"|"basic"|"confirm"|"featured"|"review";
const stages:{id:Stage;label:string}[]=[{id:"intro",label:"Inicio"},{id:"basic",label:"5 preguntas"},{id:"confirm",label:"Vista previa y plan"},{id:"featured",label:"Destacado"},{id:"review",label:"Revisión"}];
const langs=["es","en","pt","it"] as const;
const blank=(blockId:string):FormQuestionConfig=>({blockId,titles:{},extraBlockIds:[],extraCategoryIds:[],excludedCategoryIds:[],maxSelections:providerQuestions.find(q=>q.id===blockId)?.max??10,useDefaultSources:true});
const toggle=(items:string[],id:string)=>items.includes(id)?items.filter(x=>x!==id):[...items,id];
export default function ProviderFormEditor(){
  const [config,setConfig]=useState<ProviderFormConfig>(emptyFormConfig);
  const [revision,setRevision]=useState<string|null>(null);
  const [categories,setCategories]=useState<CatalogCategory[]>([]);
  const [blocks,setBlocks]=useState<CatalogBlock[]>([]);
  const [stage,setStage]=useState<Stage>("intro");
  const [device,setDevice]=useState<"desktop"|"tablet"|"mobile">("desktop");
  const [active,setActive]=useState("");
  const [search,setSearch]=useState("");
  const [mode,setMode]=useState<"edit"|"test">("edit");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [ready,setReady]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [message,setMessage]=useState("");
  const catalog=useMemo(()=>genericCatalog(categories,blocks),[categories,blocks]);
  const question=config.questions.find(q=>q.blockId===active)??blank(active);
  const blockName=(id:string)=>blocks.find(b=>b.id===id)?.label??providerQuestions.find(q=>q.id===id)?.titles.es??id;
  const taxonomy=questionTaxonomy(active);
  const fixed=providerQuestions.find(q=>q.id===active);
  const eligibleOptions=catalog.options.filter(c=>c.effectiveTaxonomy===taxonomy);
  const eligibleBlocks=catalog.blocks.filter(b=>eligibleOptions.some(c=>c.sourceBlockId===b.id));
  const defaultIds=question.useDefaultSources===false?[]:defaultSourceIds(active,catalog.blocks);
  const load=async()=>{
    setLoading(true);setReady(false);setMessage("");
    try{
      const responses=await Promise.all(["/api/admin/provider-form-settings","/api/categories","/api/filters"].map(url=>fetch(url,{cache:"no-store"})));
      if(responses.some(r=>!r.ok))throw new Error("No se pudo cargar la configuración o el catálogo.");
      const [settings,cats,filters]=await Promise.all(responses.map(r=>r.json()));
      if(!settings.ok||!Array.isArray(cats.items)||!Array.isArray(filters.groups))throw new Error("Respuesta inválida del servidor.");
      setConfig(sanitizeFormConfig(settings.settings));setRevision(settings.revision??null);setCategories(cats.items);setBlocks(filters.groups);setDirty(false);setReady(true);
    }catch(e){setMessage(e instanceof Error?e.message:"No se pudieron cargar los datos.");}
    finally{setLoading(false);}
  };
  useEffect(()=>{void load();},[]);
  const patch=(change:Partial<FormQuestionConfig>)=>{
    if(!active||saving||!ready)return;
    setConfig(prev=>({questions:[...prev.questions.filter(q=>q.blockId!==active),{...(prev.questions.find(q=>q.blockId===active)??blank(active)),...change,blockId:active}]}));setDirty(true);setMessage("");
  };
  const save=async()=>{
    if(!ready||saving||!dirty)return;
    setSaving(true);setMessage("");
    try{
      const response=await fetch("/api/admin/provider-form-settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings:{questions:[...config.questions,...providerQuestions.filter(q=>q.taxonomy==="categoria"&&!config.questions.some(s=>s.blockId===q.id)&&defaultSourceIds(q.id,catalog.blocks).length>0).map(q=>blank(q.id))].map(q=>q.useDefaultSources!==false&&questionTaxonomy(q.blockId)==="categoria"&&q.blockId.startsWith("field-")?{...q,useDefaultSources:false,extraBlockIds:[...new Set([...defaultSourceIds(q.blockId,catalog.blocks),...q.extraBlockIds])]}:q)},revision})});
      const data=await response.json();
      if(!response.ok||!data.ok)throw new Error(data.error||"No se pudo guardar.");
      setConfig(sanitizeFormConfig(data.settings));setRevision(data.revision);setDirty(false);setMessage("Configuración guardada.");
    }catch(e){setMessage(e instanceof Error?e.message:"No se pudo guardar.")}
    finally{setSaving(false)}
  };
  const choose=(id:string)=>{setActive(id);setSearch("");const target=providerQuestions.find(q=>q.id===id);setStage(target?.phase==="basic"?"basic":"confirm");};
  const ownIds=new Set(eligibleOptions.filter(c=>c.formPublicVisible&&(defaultIds.includes(c.sourceBlockId)||question.extraBlockIds.includes(c.sourceBlockId))).map(c=>c.id));
  const filtered=eligibleOptions.filter(c=>(c.description+" "+blockName(c.sourceBlockId)).toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="space-y-4">
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold text-[#273166]">Formulario del oferente</h2><p className="mt-1 text-sm text-slate-600">Edita las preguntas de clasificación sobre el mismo formulario que ve el oferente. Los IDs conservan las relaciones originales.</p></div><div className="flex gap-2"><button type="button" disabled={loading||saving} onClick={()=>{if(!dirty||window.confirm("¿Descartar cambios sin guardar?"))void load();}} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className="h-4 w-4"/>Recargar</button><button type="button" disabled={!ready||!dirty||saving} onClick={()=>void save()} className="flex items-center gap-2 rounded-lg bg-[#273166] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Save className="h-4 w-4"/>{saving?"Guardando…":"Guardar cambios"}</button></div></div>
      {message&&<p role="status" className="mt-3 rounded-lg bg-slate-100 p-2 text-sm">{message}</p>}
      {dirty&&<p className="mt-2 text-xs text-amber-800">Cambios sin guardar.</p>}
      <div className="mt-4 flex flex-wrap gap-2">{stages.map(s=><button key={s.id} type="button" aria-pressed={stage===s.id} onClick={()=>setStage(s.id)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${stage===s.id?"bg-cyan-100 text-[#007D92]":"bg-slate-100 text-slate-600"}`}>{s.label}</button>)}{([{id:"desktop",label:"Escritorio",Icon:Monitor},{id:"tablet",label:"Tablet",Icon:Tablet},{id:"mobile",label:"Móvil",Icon:Smartphone}] as const).map(({id,label,Icon})=><button key={id} type="button" aria-pressed={device===id} onClick={()=>setDevice(id)} className={`flex items-center gap-1 rounded-lg border px-2 py-2 text-xs ${device===id?"border-cyan-400 bg-cyan-50 text-[#007D92]":"text-slate-600"}`} aria-label={label}><Icon className="h-5 w-5"/>{label}</button>)}<button type="button" onClick={()=>setMode(mode==="edit"?"test":"edit")} className="rounded-lg border px-3 py-2 text-sm">{mode==="edit"?"Probar como oferente":"Volver a editar"}</button></div>
    </div>
    <p className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-sm text-cyan-950">Vista de prueba: no realiza cobros, envíos, subidas de archivos ni llamadas al asistente. Las configuraciones guardadas sí se aplican al formulario público.</p>
    {loading?<p>Cargando catálogo…</p>:<div className={`grid min-w-0 gap-4 ${mode==="edit"?"xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]":""}`}>
      <div className="min-w-0 rounded-2xl bg-slate-200/70 p-3 sm:p-5"><ModalOferente onClose={()=>setStage("intro")} preview={{stage,config,device,onConfigure:mode==="edit"?choose:undefined}}/></div>
      {mode==="edit"&&<aside className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="flex items-center gap-2 font-bold text-[#273166]"><Settings2 className="h-5 w-5"/> Configurar pregunta</h3>
        <label className="block text-sm font-semibold">Pregunta del formulario<select value={active} disabled={!ready||saving} onChange={e=>choose(e.target.value)} className="mt-1 rounded-lg border p-2 text-sm"><option value="">Seleccionar bloque</option><optgroup label="Preguntas del nuevo formulario">{providerQuestions.map(q=><option key={q.id} value={q.id}>{q.titles.es}</option>)}</optgroup></select></label>
        {active&&(fixed||catalog.blocks.some(b=>b.id===active))&&<fieldset disabled={!ready||saving} className="space-y-3">
          {langs.map(lang=><label key={lang} className="block text-xs font-semibold text-slate-600">Título {lang.toUpperCase()}<input value={question.titles[lang]??""} maxLength={160} placeholder={blockName(active)} onChange={e=>patch({titles:{...question.titles,[lang]:e.target.value}})} className="mt-1 rounded-lg border p-2 text-sm"/></label>)}
          <p className="rounded-lg bg-cyan-50 p-2 text-xs font-medium text-[#007D92]">Taxonomía admitida: {taxonomy}</p><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={question.useDefaultSources!==false} onChange={e=>patch({useDefaultSources:e.target.checked})}/>Usar fuentes predeterminadas</label><label className="block text-sm font-semibold">Máximo de selecciones<select value={question.maxSelections} onChange={e=>patch({maxSelections:Number(e.target.value)})} className="mt-1 rounded-lg border p-2">{(taxonomy==="tipos"?[1]:[1,2,3,4,5,6,7,8,9,10,11,12]).map(n=><option key={n} value={n}>{n===1?"Una opción":n}</option>)}</select></label>
          <h4 className="text-sm font-semibold">Incorporar bloques completos</h4>
          <div className="max-h-36 space-y-2 overflow-auto rounded-lg border p-2">{eligibleBlocks.filter(b=>b.id&&b.id!==active).map(b=><label key={b.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={defaultIds.includes(b.id!)||question.extraBlockIds.includes(b.id!)} disabled={defaultIds.includes(b.id!)} onChange={()=>patch({extraBlockIds:toggle(question.extraBlockIds,b.id!)})}/>{b.label||b.key}</label>)}</div>
          <h4 className="text-sm font-semibold">Opciones individuales</h4>
          <input aria-label="Buscar categoría" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar categoría o bloque" className="rounded-lg border p-2 text-sm"/>
          <div className="max-h-64 space-y-2 overflow-auto rounded-lg border p-2">{filtered.map(c=>{const inherited=ownIds.has(c.id);const selected=(inherited||question.extraCategoryIds.includes(c.id))&&!question.excludedCategoryIds.includes(c.id);return <div key={c.id} className="space-y-2 border-b border-slate-100 pb-2"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={selected} onChange={()=>{if(inherited)patch({excludedCategoryIds:toggle(question.excludedCategoryIds,c.id)});else patch({extraCategoryIds:toggle(question.extraCategoryIds,c.id),excludedCategoryIds:question.excludedCategoryIds.filter(id=>id!==c.id)});}}/><span>{c.description}<small className="block text-slate-500">{blockName(c.sourceBlockId)}{!c.formPublicVisible?" · Invisible en el catálogo público (asignación explícita)":""}</small></span></label>{selected&&<details className="ml-5 rounded-md bg-slate-50 p-2"><summary className="cursor-pointer text-xs font-semibold text-[#007D92]">Campo adicional al seleccionar</summary><select aria-label="Tipo de campo adicional" value={question.conditionalInputs?.[c.id]?.kind??""} onChange={e=>{const next={...question.conditionalInputs};if(!e.target.value)delete next[c.id];else next[c.id]={kind:e.target.value as ConditionalInput["kind"],placeholders:next[c.id]?.placeholders??{}};patch({conditionalInputs:next});}} className="mt-2 w-full rounded border p-2 text-xs"><option value="">Sin campo adicional</option><option value="text">Texto</option><option value="date">Fecha</option><option value="number">Número</option></select>{question.conditionalInputs?.[c.id]&&langs.map(lang=><label key={lang} className="mt-2 block text-xs">Placeholder / etiqueta {lang.toUpperCase()}<input maxLength={160} value={question.conditionalInputs?.[c.id]?.placeholders[lang]??""} onChange={e=>{const current=question.conditionalInputs?.[c.id];if(current)patch({conditionalInputs:{...question.conditionalInputs,[c.id]:{...current,placeholders:{...current.placeholders,[lang]:e.target.value}}}});}} className="mt-1 w-full rounded border p-2" placeholder="Ej. Fecha de inicio"/></label>)}</details>}</div>})}</div>
          <button type="button" onClick={()=>{setConfig(prev=>({questions:prev.questions.filter(q=>q.blockId!==active)}));setDirty(true);}} className="text-sm font-semibold text-[#007D92]">Restablecer opciones del bloque</button>
        </fieldset>}
        <p className="text-xs leading-relaxed text-slate-500">Las categorías principales conservan su selector automático. Cada pregunta admite únicamente opciones compatibles con su taxonomía; no se modifica el bloque original. Las opciones administrativas o ambiguas se excluyen; las invisibles de bloques públicos solo se incorporan si se seleccionan expresamente.</p>
      </aside>}
    </div>}
  </section>;
}
