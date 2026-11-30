import type { Metadata } from "next";
import { absoluteUrl, DEFAULT_OG_IMAGE } from "@/app/lib/siteUrl";

export const metadata: Metadata = {
  title: "Quiénes somos | TravelGrin",
  description:
    "Conocé TravelGrin: la plataforma que conecta viajeros con propósito con oportunidades educativas, laborales, migratorias y servicios para preparar su viaje.",
  alternates: { canonical: "/quienes-somos" },
  openGraph: {
    title: "Quiénes somos | TravelGrin",
    description:
      "Conocé cómo funciona TravelGrin y cómo conectamos viajeros con oportunidades internacionales y prestaciones clave.",
    url: absoluteUrl("/quienes-somos"),
    type: "website",
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: "TravelGrin" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Quiénes somos | TravelGrin",
    description:
      "Conocé cómo funciona TravelGrin y cómo conectamos viajeros con oportunidades internacionales y prestaciones clave.",
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function QuienesSomosLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

