"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Locale = "es" | "en" | "pt" | "it";
const labels = {
  es: ["Computadora", "Tablet", "Móvil"],
  en: ["Desktop", "Tablet", "Mobile"],
  pt: ["Computador", "Tablet", "Celular"],
  it: ["Computer", "Tablet", "Cellulare"],
} as const;

/** An actual viewport lets the publication components use their normal media queries. */
export default function PreviewViewport({ children, locale, initialDevice }: { children: ReactNode; locale: Locale; initialDevice?: "desktop"|"tablet"|"mobile" }) {
  const [device, setDevice] = useState<0 | 1 | 2>(initialDevice==="mobile"?2:initialDevice==="tablet"?1:0);
  useEffect(()=>{if(initialDevice)setDevice(initialDevice==="mobile"?2:initialDevice==="tablet"?1:0);},[initialDevice]);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const widths = [1280, 768, 390] as const;
  const frameContainer = useRef<HTMLDivElement>(null);
  const initialSizeSelected = useRef(false);
  const [availableWidth, setAvailableWidth] = useState(0);
  useEffect(()=>{
    const element=frameContainer.current;
    if(!element)return;
    const measure=()=>{
      const width=element.clientWidth;
      setAvailableWidth(width);
      if(width>0&&!initialSizeSelected.current){
        initialSizeSelected.current=true;
        if(!initialDevice&&width<600)setDevice(2);
      }
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    return ()=>observer.disconnect();
  },[initialDevice]);
  const scale=availableWidth>0?Math.min(1,availableWidth/widths[device]):1;
  const frameHeight=Math.min(1600,Math.max(580,520/scale));
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2" role="group" aria-label={labels[locale].join(" / ")}>
      {labels[locale].map((label, index) => <button type="button" key={label} aria-pressed={device === index} onClick={() => setDevice(index as 0 | 1 | 2)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${device === index ? "border-[#0B8FA3] bg-[#EAF9FB] text-[#007D92]" : "border-slate-200 bg-white text-[#273166]"}`}>{label}</button>)}
    </div>
    <div className="rounded-2xl border border-slate-200 bg-slate-100 p-2"><div ref={frameContainer} className="w-full min-w-0 overflow-hidden"><div className="relative mx-auto overflow-hidden rounded-xl" style={{width:widths[device]*scale,height:frameHeight*scale}}>
      <iframe title={labels[locale][device]} className="absolute left-0 top-0 block border-0 bg-white" style={{ width: widths[device], height: frameHeight, maxWidth: "none", transform: `scale(${scale})`, transformOrigin:"top left" }} srcDoc="<!doctype html><html><head><meta name='viewport' content='width=device-width, initial-scale=1'></head><body></body></html>" onLoad={event => {
        const doc = event.currentTarget.contentDocument;
        if (!doc) return;
        document.querySelectorAll('link[rel="stylesheet"], style').forEach(node => doc.head.appendChild(node.cloneNode(true)));
        doc.body.className = "bg-[#f6f8fa] text-slate-900";
        setBody(doc.body);
      }}/>
    </div></div></div>
    {body && createPortal(children, body)}
  </div>;
}
