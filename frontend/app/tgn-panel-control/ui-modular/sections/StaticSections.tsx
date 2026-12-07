"use client";

export function ConfigSection() {
  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
      <h2 className="text-2xl font-semibold text-slate-900">Configuración</h2>
      <p className="mt-2 text-sm text-slate-600">
        Esta sección replica la navegación del panel de control. Aquí podés seguir centralizando ajustes del admin.
      </p>
    </section>
  );
}

export function ContactSection() {
  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm sm:p-6">
      <h2 className="text-2xl font-semibold text-slate-900">Contacto / Sugerencias</h2>
      <p className="mt-2 text-sm text-slate-600">Canal para sugerencias internas y contacto del equipo administrativo.</p>
    </section>
  );
}

