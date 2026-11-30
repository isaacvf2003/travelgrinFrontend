import type { Metadata } from "next";
import { absoluteUrl, DEFAULT_OG_IMAGE } from "@/app/lib/siteUrl";

export const metadata: Metadata = {
  title: "Términos, condiciones y privacidad | TravelGrin",
  description:
    "Consultá los términos de uso, naturaleza del servicio y política de privacidad y tratamiento de datos de TravelGrin.",
  alternates: { canonical: "/term-condicion" },
  openGraph: {
    title: "Términos, condiciones y privacidad | TravelGrin",
    description:
      "Términos de uso y política de privacidad de la plataforma TravelGrin.",
    url: absoluteUrl("/term-condicion"),
    type: "website",
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: "TravelGrin" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Términos, condiciones y privacidad | TravelGrin",
    description:
      "Términos de uso y política de privacidad de la plataforma TravelGrin.",
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function TermCondicionLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

