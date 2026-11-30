import { notFound } from "next/navigation";
import Link from "next/link";
import NavBar from "@/components/NavBar";
import Footer from "@/components/Footer";
import { guides, type TravelGuide } from "@/app/lib/guides";
import { absoluteUrl, DEFAULT_OG_IMAGE, plainDescription, safeJsonLd } from "@/app/lib/siteUrl";
import { getBaseUrl } from "@/app/lib/baseUrl";
import { publicationPath } from "@/app/lib/publicationSlug";
import { unpackPublicationList } from "@/app/lib/publicationListMedia";
import { publicationMediaUrls } from "@/app/lib/publicationMediaUrls";
import type { Publication } from "@/app/lib/types";

export const revalidate = 600;

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = guides.find((g) => g.slug === slug);
  if (!guide) return { robots: { index: false } };
  return {
    title: `${guide.title} | TravelGrin`,
    description: guide.description,
    alternates: { canonical: `/guias/${slug}` },
    openGraph: {
      title: guide.title,
      description: guide.description,
      url: absoluteUrl(`/guias/${slug}`),
      type: "article" as const,
      images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: guide.title }],
    },
    twitter: {
      card: "summary_large_image" as const,
      title: guide.title,
      description: guide.description,
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

async function loadRelevantPublications(guide: TravelGuide): Promise<Publication[]> {
  try {
    const base = await getBaseUrl();
    const qs = new URLSearchParams({
      media: "compact",
      page: "1",
      perPage: "6",
      ...guide.catalogParams,
    });
    const res = await fetch(`${base}/api/publications?${qs.toString()}`, {
      next: { revalidate: 600, tags: ["publications"] },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const data = unpackPublicationList(await res.json()) as { items?: Publication[]; data?: Publication[] };
    const items = (data.items ?? data.data ?? []) as Publication[];
    return items.slice(0, 6).map((item) => publicationMediaUrls(item, base));
  } catch {
    return [];
  }
}

export default async function Guide({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = guides.find((g) => g.slug === slug);
  if (!guide) notFound();

  const relevantPublications = await loadRelevantPublications(guide);
  const relatedGuides = guide.relatedSlugs
    .map((relSlug) => guides.find((g) => g.slug === relSlug))
    .filter((entry): entry is TravelGuide => Boolean(entry));

  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Guías", item: absoluteUrl("/guias") },
          { "@type": "ListItem", position: 3, name: guide.title, item: absoluteUrl(`/guias/${slug}`) },
        ],
      },
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.description,
        image: DEFAULT_OG_IMAGE,
        inLanguage: "es",
        dateModified: guide.reviewedAt,
        mainEntityOfPage: absoluteUrl(`/guias/${slug}`),
        author: { "@type": "Organization", name: guide.editorialOwner, url: absoluteUrl("/") },
        publisher: { "@type": "Organization", name: "TravelGrin", url: absoluteUrl("/") },
      },
      ...(guide.faqs.length
        ? [
            {
              "@type": "FAQPage",
              mainEntity: guide.faqs.map((faq) => ({
                "@type": "Question",
                name: faq.question,
                acceptedAnswer: { "@type": "Answer", text: faq.answer },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(structured) }} />
      <NavBar />
      <main className="mx-auto max-w-4xl px-5 py-12 text-slate-800">
        <nav aria-label="Ruta de navegación" className="text-sm text-slate-500">
          <Link className="hover:underline" href="/">Inicio</Link>
          <span className="mx-2">›</span>
          <Link className="hover:underline" href="/guias">Guías</Link>
          <span className="mx-2">›</span>
          <span className="text-slate-700">{guide.title}</span>
        </nav>

        <article className="mt-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex rounded-full bg-[#EFFBFD] px-3 py-1 font-semibold text-[#087f91]">
              {guide.badge}
            </span>
            <span>Revisado el {new Date(guide.reviewedAt).toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" })}</span>
            <span>·</span>
            <span>{guide.editorialOwner}</span>
          </div>

          <h1 className="mt-4 text-3xl font-bold leading-tight text-[#273166] md:text-4xl">
            {guide.title}
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">{guide.description}</p>

          {guide.checklist.length ? (
            <section className="mt-8 rounded-2xl border border-[#BDECF2] bg-[#EFFBFD] p-6">
              <h2 className="text-lg font-bold text-[#0B6B7A]">{guide.checklistTitle}</h2>
              <ul className="mt-4 space-y-2.5 text-sm leading-6 text-slate-700">
                {guide.checklist.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#087f91]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {guide.sections.map((s) => (
            <section key={s.title} className="mt-8">
              <h2 className="text-xl font-bold text-[#273166] md:text-2xl">{s.title}</h2>
              <p className="mt-3 text-base leading-7 text-slate-700">{s.text}</p>
            </section>
          ))}
        </article>

        {relevantPublications.length ? (
          <section className="mt-12 border-t border-slate-200 pt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-[#273166]">Publicaciones relacionadas en el catálogo</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Opciones activas en TravelGrin que podés comparar y contactar directamente.
                </p>
              </div>
              <Link className="text-sm font-semibold text-[#087f91] hover:underline" href={guide.searchHref}>
                Ver todas en el buscador →
              </Link>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {relevantPublications.map((pub) => {
                const href = publicationPath(
                  pub.id,
                  pub.title,
                  pub.primaryGroupKey === "prestacion" ? "prestaciones" : "publicacion",
                );
                const locationText = [pub.city, pub.country].filter(Boolean).join(", ");
                return (
                  <article key={pub.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#087f91]/50 hover:shadow-md">
                    {pub.category ? (
                      <span className="text-xs font-semibold text-[#087f91]">{pub.category}</span>
                    ) : null}
                    <h3 className="mt-1.5 text-base font-bold text-[#273166]">
                      <Link className="hover:text-[#087f91] hover:underline" href={href}>
                        {pub.title}
                      </Link>
                    </h3>
                    {locationText ? (
                      <p className="mt-1 text-xs text-slate-500">{locationText}</p>
                    ) : null}
                    <p className="mt-2.5 flex-1 text-sm leading-relaxed text-slate-600">
                      {plainDescription(pub.description, 120)}
                    </p>
                    <Link className="mt-4 text-xs font-semibold text-[#087f91] hover:underline" href={href}>
                      Ver detalles →
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {guide.faqs.length ? (
          <section className="mt-12 border-t border-slate-200 pt-10">
            <h2 className="text-2xl font-bold text-[#273166]">Preguntas frecuentes</h2>
            <div className="mt-5 space-y-3">
              {guide.faqs.map((faq) => (
                <details key={faq.question} className="rounded-xl border border-slate-200 bg-white p-4">
                  <summary className="cursor-pointer text-base font-semibold text-slate-900">
                    {faq.question}
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-10 rounded-2xl bg-[#273166] p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold">¿Listo para explorar opciones reales?</h2>
            <p className="mt-1 text-sm text-white/80">
              Filtrá por tu país de pasaporte, ciudad, modalidad y presupuesto en el buscador.
            </p>
          </div>
          <Link
            className="mt-4 inline-block shrink-0 rounded-xl bg-[#08D9BD] px-6 py-3 text-sm font-bold text-[#0B2B30] transition hover:opacity-90 sm:mt-0"
            href={guide.searchHref}
          >
            Explorar publicaciones relacionadas
          </Link>
        </div>

        {relatedGuides.length ? (
          <aside className="mt-12 border-t border-slate-200 pt-8">
            <h2 className="text-lg font-bold text-[#273166]">Temas relacionados para seguir preparando tu viaje</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {relatedGuides.map((g) => (
                <li key={g.slug}>
                  <Link
                    className="block rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-[#273166] transition hover:border-[#087f91] hover:text-[#087f91]"
                    href={`/guias/${g.slug}`}
                  >
                    {g.title}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
