import Link from "next/link";
import NavBar from "@/components/NavBar";
import Footer from "@/components/Footer";
import { guides } from "@/app/lib/guides";
import { absoluteUrl, DEFAULT_OG_IMAGE, safeJsonLd } from "@/app/lib/siteUrl";

export const metadata = {
  title: "Guías y destinos para preparar tu viaje | TravelGrin",
  description:
    "Guías temáticas y prácticas para estudiar en Argentina, elegir cursos de español, gestionar ayuda migratoria, resolver telefonía y comparar oportunidades internacionales.",
  alternates: { canonical: "/guias" },
  openGraph: {
    title: "Guías y destinos para preparar tu viaje | TravelGrin",
    description:
      "Guías prácticas y páginas temáticas para estudiar, trabajar, migrar y preparar tu viaje con información verificable.",
    url: absoluteUrl("/guias"),
    type: "website" as const,
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: "Guías de viaje TravelGrin" }],
  },
  twitter: {
    card: "summary_large_image" as const,
    title: "Guías y destinos para preparar tu viaje | TravelGrin",
    description:
      "Guías prácticas y páginas temáticas para estudiar, trabajar, migrar y preparar tu viaje.",
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function Guides() {
  const landings = guides.filter((g) => g.kind === "landing");
  const generalGuides = guides.filter((g) => g.kind === "guide");

  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Guías", item: absoluteUrl("/guias") },
        ],
      },
      {
        "@type": "CollectionPage",
        name: "Guías y destinos para preparar tu viaje",
        url: absoluteUrl("/guias"),
        inLanguage: "es",
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structured) }} />
      <NavBar />
      <main className="mx-auto max-w-6xl px-5 py-12 text-slate-800">
        <nav aria-label="Ruta de navegación" className="text-sm text-slate-500">
          <Link className="hover:underline" href="/">Inicio</Link>
          <span className="mx-2">›</span>
          <span className="text-slate-700">Guías</span>
        </nav>

        <h1 className="mt-4 text-3xl font-bold text-[#273166] md:text-4xl">
          Guías y recursos para preparar tu viaje
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600">
          Información práctica, requisitos clave, preguntas frecuentes y oportunidades vigentes del catálogo para tomar decisiones con más claridad antes de viajar.
        </p>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-[#273166]">Destinos y necesidades frecuentes</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {landings.map((g) => (
              <article key={g.slug} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#087f91]/50 hover:shadow-md">
                <span className="inline-flex w-fit rounded-full bg-[#EFFBFD] px-3 py-1 text-xs font-semibold text-[#087f91]">
                  {g.badge}
                </span>
                <h3 className="mt-3 text-xl font-semibold text-[#273166]">
                  <Link className="hover:text-[#087f91] hover:underline" href={`/guias/${g.slug}`}>
                    {g.title}
                  </Link>
                </h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{g.description}</p>
                <div className="mt-5">
                  <Link className="text-sm font-semibold text-[#087f91] hover:underline" href={`/guias/${g.slug}`}>
                    Leer guía y ver opciones →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className="text-2xl font-bold text-[#273166]">Cómo comparar y elegir mejor</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {generalGuides.map((g) => (
              <article key={g.slug} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#087f91]/50 hover:shadow-md">
                <span className="inline-flex w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  {g.badge}
                </span>
                <h3 className="mt-3 text-lg font-semibold text-[#273166]">
                  <Link className="hover:text-[#087f91] hover:underline" href={`/guias/${g.slug}`}>
                    {g.title}
                  </Link>
                </h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{g.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
