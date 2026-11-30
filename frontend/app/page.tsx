import Link from "next/link";
import Hero from "@/components/Hero";
import NavBar from "@/components/NavBar";
import SearchDestination from "@/components/SearchDestination";
import { Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import Footer from "@/components/Footer";
import dynamic from "next/dynamic";
import FeaturedPaymentFlash from "@/components/FeaturedPaymentFlash";
import ActiveDestinationCountriesStrip from "@/components/ActiveDestinationCountriesStrip";
import Phrase from "@/components/Phrase";
import { absoluteUrl, safeJsonLd, SITE_LOGO_URL, SITE_URL } from "@/app/lib/siteUrl";

const TravelTypes = dynamic(() => import("@/components/TravelTypes"), {
  loading: () => <section className="mt-10 h-80 w-full animate-pulse rounded-3xl bg-slate-200/70" />,
});
const FeaturedPublicationsSection = dynamic(() => import("@/components/FeaturedPublicationsSection"), {
  loading: () => <section className="mt-8 h-72 w-full animate-pulse rounded-3xl bg-slate-200/70" />,
});
const CardsDemandante = dynamic(() => import("@/components/CardsDemandante"), {
  loading: () => <section className="mt-8 h-80 w-full animate-pulse rounded-3xl bg-slate-200/70" />,
});
const HomeHowItWorksSection = dynamic(() => import("@/components/HomeHowItWorksSection"), {
  loading: () => <section className="mt-8 h-96 w-full animate-pulse rounded-3xl bg-slate-200/70" />,
});
const TravelgrinFAQ = dynamic(() => import("@/components/Questions"), {
  loading: () => <section className="mx-auto mt-8 h-72 max-w-6xl animate-pulse rounded-3xl bg-slate-200/70" />,
});

export const metadata = { alternates: { canonical: "/" } };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,

  // Also supported but less commonly used
  // interactiveWidget: 'resizes-visual',
};




export default function Home() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "TravelGrin",
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: SITE_LOGO_URL,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "TravelGrin",
        url: SITE_URL,
        inLanguage: "es",
        publisher: { "@id": `${SITE_URL}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${absoluteUrl("/buscar")}?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }} />
    <Suspense fallback={null}>
      <FeaturedPaymentFlash />
    </Suspense>
    <div id="home">
      <NavBar  />
      </div>
      <main className="overflow-x-hidden">
        
        <div className="hero-320 xl:max-w-6xl max-w-[730px] lg:max-w-[990px] mx-auto">
          <section className="-mx-4 sm:-mx-5 md:-mx-6 lg:mx-0">
            <Hero />
          </section>
          <section className="px-4 md:px-0">
            <SearchDestination />
          </section>
          <ActiveDestinationCountriesStrip />
          <section id="categories" className="px-4 sm:px-5 md:px-6 lg:px-0">
            <TravelTypes />
          </section>
          <section>
            <FeaturedPublicationsSection />
          </section>
          <section className="px-4 md:px-0">
            <CardsDemandante />
          </section>
          <HomeHowItWorksSection />
          <section className="px-4 md:px-0">
            <Phrase />
          </section>
        </div>
        {/* Sección de guías oculta temporalmente hasta definirla con el admin (las rutas /guias y /guias/[slug] siguen activas)
        <section className="mx-auto max-w-6xl px-5 py-10">
          <h2 className="text-2xl font-bold text-[#273166]">Prepará tu viaje con más información</h2>
          <p className="mt-3 text-slate-600">
            Compará oportunidades, programas de estudios, trámites migratorios y servicios antes de elegir.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link className="rounded-full border border-[#BDECF2] bg-[#EFFBFD] px-4 py-2 text-sm font-medium text-[#0B6B7A] hover:bg-[#ddf7fa]" href="/guias/estudiar-en-argentina">
              Estudiar en Argentina
            </Link>
            <Link className="rounded-full border border-[#BDECF2] bg-[#EFFBFD] px-4 py-2 text-sm font-medium text-[#0B6B7A] hover:bg-[#ddf7fa]" href="/guias/cursos-de-espanol-en-buenos-aires">
              Cursos de español en Buenos Aires
            </Link>
            <Link className="rounded-full border border-[#BDECF2] bg-[#EFFBFD] px-4 py-2 text-sm font-medium text-[#0B6B7A] hover:bg-[#ddf7fa]" href="/guias/ayuda-migratoria-en-argentina">
              Ayuda migratoria en Argentina
            </Link>
            <Link className="rounded-full border border-[#BDECF2] bg-[#EFFBFD] px-4 py-2 text-sm font-medium text-[#0B6B7A] hover:bg-[#ddf7fa]" href="/guias/telefonia-e-internet-para-viajar">
              Telefonía e internet para viajar
            </Link>
            <Link className="rounded-full border border-[#BDECF2] bg-[#EFFBFD] px-4 py-2 text-sm font-medium text-[#0B6B7A] hover:bg-[#ddf7fa]" href="/guias/preparar-un-viaje-a-argentina">
              Preparar un viaje a Argentina
            </Link>
          </div>
          <Link className="mt-5 inline-block font-semibold text-[#087f91] underline" href="/guias">
            Ver todas las guías de viaje
          </Link>
        </section>
        */}
        <section id="preguntas-frecuentes">
          <TravelgrinFAQ/>
        </section>
        <footer>
          <Footer />
        </footer>
      </main>
    </>
  );
}
