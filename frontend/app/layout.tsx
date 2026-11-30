import { DEFAULT_OG_IMAGE, SITE_URL } from "./lib/siteUrl";
import type { Metadata } from "next";

import "./globals.css";
import { CountryProvider } from "./context/CountryProvider";
import { Toaster } from "react-hot-toast";
import { LanguageProvider } from "./context/LanguageContext";
import GlobalActionModals from "@/components/GlobalActionModals";
import FeedbackFloatingButton from "@/components/FeedbackFloatingButton";
import ScrollToTop from "@/components/ScrollToTop";
import CookieConsentBanner from "@/components/CookieConsentBanner";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "TravelGrin (Pruebas) - Viajar por oportunidades | Conecta con el mundo",
  description:
    "Encontrá oportunidades para estudiar, trabajar, emprender y preparar tu viaje. Compará publicaciones y servicios según tu destino y tus necesidades.",
  keywords:
    "viajes con propósito, oportunidades internacionales, visas y migraciones, estudiar en el extranjero, trabajo temporal exterior, voluntariado internacional, emprender en el extranjero, salud en el extranjero",
  authors: [{ name: "TravelGrin" }],
  creator: "TravelGrin",
  publisher: "TravelGrin",
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    title: "TravelGrin - Viajar por oportunidades",
    description:
      "Encontrá oportunidades para estudiar, trabajar, emprender y preparar tu viaje.",
    url: SITE_URL,
    siteName: "TravelGrin",
    type: "website",
    locale: "es_ES",
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "TravelGrin - Viajar por oportunidades",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TravelGrin - Viajar por oportunidades",
    description:
      "Encontrá oportunidades para estudiar, trabajar, emprender y preparar tu viaje.",
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head />

      <body
        suppressHydrationWarning
        className="antialiased"
        style={{ backgroundColor: "#F9F9F9" }}
      >
        <LanguageProvider>
          <CountryProvider>
            <ScrollToTop />
            {children}
            <GlobalActionModals />
            <FeedbackFloatingButton />
            <CookieConsentBanner />
            <Toaster
              containerClassName="z-[99999999999]"
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: "#363636",
                  color: "#fff",
                  zIndex: 99999999999,
                },
              }}
            />
          </CountryProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
