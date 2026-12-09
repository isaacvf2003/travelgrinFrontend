"use client";
import dynamic from "next/dynamic";
const ProviderFormEditor = dynamic(() => import("./ProviderFormEditor"), {loading: () => <p>Cargando editor…</p>});

export function ConfigSection() { return <ProviderFormEditor />; }

export function ContactSection() {
  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
      <h2 className="text-2xl font-semibold text-slate-900">Contacto / Sugerencias</h2>
      <p className="mt-2 text-sm text-slate-600">Canal para sugerencias internas y contacto del equipo administrativo.</p>
    </section>
  );
}

