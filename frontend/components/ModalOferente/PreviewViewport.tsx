"use client";

import { useEffect, useState, type ReactNode } from "react";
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
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2" role="group" aria-label={labels[locale].join(" / ")}>
      {labels[locale].map((label, index) => <button type="button" key={label} aria-pressed={device === index} onClick={() => setDevice(index as 0 | 1 | 2)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${device === index ? "border-[#0B8FA3] bg-[#EAF9FB] text-[#007D92]" : "border-slate-200 bg-white text-[#273166]"}`}>{label}</button>)}
    </div>
    <div className="overflow-auto rounded-2xl border border-slate-200 bg-slate-100 p-2">
      <iframe title={labels[locale][device]} className="mx-auto block rounded-xl border-0 bg-white" style={{ width: widths[device], height: 760, maxWidth: "none" }} srcDoc="<!doctype html><html><head><meta name='viewport' content='width=device-width, initial-scale=1'></head><body></body></html>" onLoad={event => {
        const doc = event.currentTarget.contentDocument;
        if (!doc) return;
        document.querySelectorAll('link[rel="stylesheet"], style').forEach(node => doc.head.appendChild(node.cloneNode(true)));
        doc.body.className = "bg-[#f6f8fa] text-slate-900";
        setBody(doc.body);
      }}/>
    </div>
    {body && createPortal(children, body)}
  </div>;
}
