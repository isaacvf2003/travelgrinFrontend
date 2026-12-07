"use client";
import React, { useEffect, useState } from "react";
import ButtonSolid from "../ButtonSolid";
import Image from "next/image";
import { Compass } from "lucide-react";
import { useCountry } from "@/app/context/CountryProvider";
import { useTranslation } from "@/app/hooks/useTranslation";
import { unpackPublicationList } from "@/app/lib/publicationListMedia";

function hasNonEmptyI18n(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return Object.values(value as Record<string, unknown>).some((v) => String(v ?? "").trim().length > 0);
}

function countPrestacionResourceCards(item: { fields?: unknown }): number {
  const fields = (item?.fields && typeof item.fields === "object" ? item.fields : {}) as Record<string, unknown>;
  const resources = Array.isArray(fields.prestationResources) ? fields.prestationResources : [];
  let count = 0;
  for (const entry of resources) {
    if (!entry || typeof entry !== "object") continue;
    const data = entry as Record<string, unknown>;
    const title = String(data.title ?? "").trim();
    const subtitle = String(data.subtitle ?? "").trim();
    const image = String(data.image ?? "").trim();
    const checkItems = Array.isArray(data.checkItems)
      ? data.checkItems.filter((it) => String(it ?? "").trim().length > 0)
      : [];
    const buttons = Array.isArray(data.buttons)
      ? data.buttons.filter((btn) => {
          if (!btn || typeof btn !== "object") return false;
          const b = btn as Record<string, unknown>;
          return Boolean(String(b.label ?? "").trim() && String(b.url ?? "").trim());
        })
      : [];
    const isValidCard =
      Boolean(title) ||
      hasNonEmptyI18n(data.titleI18n) ||
      Boolean(subtitle) ||
      hasNonEmptyI18n(data.subtitleI18n) ||
      Boolean(image) ||
      hasNonEmptyI18n(data.imageI18n) ||
      checkItems.length > 0 ||
      buttons.length > 0 ||
      Boolean(String(data.colorNoteTitle ?? "").trim()) ||
      hasNonEmptyI18n(data.colorNoteTitleI18n) ||
      Boolean(String(data.colorNoteText ?? "").trim()) ||
      hasNonEmptyI18n(data.colorNoteTextI18n);
    if (isValidCard) count += 1;
  }
  return count;
}

export default function HeroCarousel() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const { t } = useTranslation();
  const [isMobile, setIsMobile] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [liveCounts, setLiveCounts] = useState<{ opportunities: number; prestaciones: number } | null>(null);
  const { hideCountryOnOpenModal, setHideCountryOnOpenModal } = useCountry();

  // Array de imágenes hero para desktop/tablet
  const heroImages = [
    "/hero1.webp",
    "/hero2.webp",
    "/hero3.webp",
    "/hero4.webp",
    "/hero5.webp",
  ];

  // Array de imágenes hero para mobile
  const heroImagesMobile = [
    "/hero-mobile-1.webp",
    "/hero-mobile-2.webp",
    "/hero-mobile-3.webp",
    "/hero-mobile-4.webp",
    "/hero-mobile-5.webp",
  ];

  // Asegurar que el componente se hidrate correctamente
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Detectar dispositivo móvil de forma simple y directa
  useEffect(() => {
    if (!isClient) return;

    const checkIsMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkIsMobile();
    window.addEventListener("resize", checkIsMobile);

    return () => window.removeEventListener("resize", checkIsMobile);
  }, [isClient]);

  // Auto-advance carousel
  useEffect(() => {
    if (!isClient) return;

    const currentImages = isMobile ? heroImagesMobile : heroImages;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % currentImages.length);
    }, 2000);

    return () => clearInterval(timer);
  }, [isClient, isMobile]);

  // Reset slide cuando cambia el tipo de dispositivo
  useEffect(() => {
    setCurrentSlide(0);
  }, [isMobile]);

  // Cargar contadores reales de oportunidades activas y total de tarjetas dentro de prestaciones activas
  useEffect(() => {
    let cancelled = false;
    const loadCounts = async () => {
      try {
        const [oppRes, prestRes] = await Promise.all([
          fetch("/api/publications?status=active&excludePrimaryGroupKey=prestacion&page=1&perPage=1"),
          fetch("/api/publications?status=active&primaryGroupKey=prestacion&media=compact&page=1&perPage=120"),
        ]);
        if (!oppRes.ok && !prestRes.ok) return;
        const [oppJson, prestRaw] = await Promise.all([
          oppRes.ok ? oppRes.json().catch(() => null) : null,
          prestRes.ok ? prestRes.json().catch(() => null) : null,
        ]);
        if (cancelled) return;

        const oppPayload = oppJson ? unpackPublicationList(oppJson) as { total?: number } : null;
        const opportunities = Number(oppPayload?.total ?? 0);

        let prestacionesCardsTotal = 0;
        if (prestRaw) {
          const firstPage = unpackPublicationList(prestRaw) as {
            items?: Array<{ fields?: unknown }>;
            totalPages?: number;
          };
          const allPrestacionItems: Array<{ fields?: unknown }> = Array.isArray(firstPage?.items)
            ? [...firstPage.items]
            : [];
          const totalPages = Math.max(1, Number(firstPage?.totalPages ?? 1));

          if (totalPages > 1) {
            const extraResponses = await Promise.all(
              Array.from({ length: totalPages - 1 }, (_, idx) =>
                fetch(`/api/publications?status=active&primaryGroupKey=prestacion&media=compact&page=${idx + 2}&perPage=120`)
                  .then((r) => (r.ok ? r.json().catch(() => null) : null))
                  .catch(() => null)
              )
            );
            if (cancelled) return;
            for (const raw of extraResponses) {
              if (!raw) continue;
              const pageData = unpackPublicationList(raw) as { items?: Array<{ fields?: unknown }> };
              if (Array.isArray(pageData?.items)) {
                allPrestacionItems.push(...pageData.items);
              }
            }
          }

          prestacionesCardsTotal = allPrestacionItems.reduce(
            (sum, item) => sum + countPrestacionResourceCards(item),
            0
          );
        }

        if (Number.isFinite(opportunities) && Number.isFinite(prestacionesCardsTotal)) {
          setLiveCounts({ opportunities, prestaciones: prestacionesCardsTotal });
        }
      } catch {
        // fallback silencioso
      }
    };
    loadCounts();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentImages = isClient && isMobile ? heroImagesMobile : heroImages;

  const handleHideCountryOnOpenModal = (hide: boolean) => {
    setHideCountryOnOpenModal?.(hide);
  };
  return (
    <div
      data-home-hero="true"
      className="max-w-[25rem] sm:max-w-[41rem] md:max-w-full mx-auto md:mx-0 relative mt-8 sm:w-full h-[820px] sm:h-[520px] lg:h-[620px] mb-12 overflow-hidden rounded-[36px]"
    >
      {/* Contenedor de imágenes con posicionamiento absoluto */}
      <div className="absolute inset-0">
        {currentImages.map((imageSrc, index) => (
          <div
            key={`${isClient && isMobile ? "mobile" : "desktop"}-${index}`}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              index === currentSlide ? "opacity-100" : "opacity-0"
            }`}
            style={{
              zIndex: index === currentSlide ? 2 : 1,
            }}
          >
            <Image
              src={imageSrc}
              alt={`Hero ${index + 1}`}
              fill
              className="w-full h-full object-cover"
              priority={index === 0}
              quality={80}
              sizes="(max-width: 768px) 100vw, 1152px"
              style={{
                objectPosition: isClient && isMobile ? "100% 100%" : "center center",
                transform: "translateZ(0)",
                WebkitTransform: "translateZ(0)",
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
              }}
            />
          </div>
        ))}
      </div>

      {/* Overlay */}
      {/* Overlay */}
      <div className="absolute inset-0 bg-opacity-20 z-3"></div>

      {/* Sombra blanca mobile - de arriba hacia abajo */}
      <div className="md:hidden relative z-4">
        <div className="absolute -top-1 left-0 right-0 h-[600px] bg-gradient-to-b from-white/100 via-white/100 to-transparent"></div>
      </div>

      {/* Sombra blanca desktop - de izquierda a derecha */}
      <div className="hidden md:block absolute inset-0 z-5">
        <div className="absolute top-0 left-0 bottom-0 w-[50rem] bg-gradient-to-r from-white/100 via-white/80 to-transparent"></div>
      </div>

      {/* Content */}
      <div className="relative z-5 h-full flex sm:items-center items-start pt-12">
        <div className="max-w-7xl mx-auto px-6 w-full">
          <div className="items-center">
            <div className="text-white">
              <h1
                style={{
                  color: "#273166",
                  fontFamily: "var(--font-montserrat-alternates) !important",
                }}
                className="text-[2rem] sm:text-[2.15rem] lg:text-5xl font-bold leading-tight mb-6 whitespace-pre-line"
              >
                {t("heroTitle")}
              </h1>

              <p
                style={{ color: "#323232" }}
                className="text-[14px] sm:text-[15px] lg:text-lg mb-8 md:max-w-[27rem]"
              >
                {t("tienes_una_idea")}
              </p>

              {/* Contador dinámico de oportunidades y prestaciones */}
              <div className="mb-8 inline-flex max-w-full items-center gap-2 rounded-2xl border border-[#273166]/15 bg-white/85 px-3.5 py-2 shadow-sm backdrop-blur-sm">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#15A4AE]/15 text-[#15A4AE]">
                  <Compass className="h-4 w-4" />
                </span>
                <span className="text-[12px] sm:text-sm leading-snug font-medium" style={{ color: "#273166" }}>
                  {liveCounts ? (
                    <>
                      {t("hero_counter_prefix")}{" "}
                      <strong className="font-bold text-[#15A4AE]">{t("hero_counter_prefix") === "Conecta con más de" ? "" : "+"}{liveCounts.opportunities.toLocaleString("es-AR")}</strong>{" "}
                      {t("hero_counter_opportunities")} {t("hero_counter_and")}{" "}
                      <strong className="font-bold text-[#273166]">+{liveCounts.prestaciones.toLocaleString("es-AR")}</strong>{" "}
                      {t("hero_counter_prestaciones")}
                    </>
                  ) : (
                    t("hero_counter_fallback")
                  )}
                </span>
              </div>

              {/* Botones de acción */}
              <div className="flex flex-col sm:flex-row gap-4">
                <ButtonSolid
                  title={t("viajar_por_un_cambio")}
                  hexButton="#15A4AE"
                  redirectTo="/buscar"
                  classStyle="w-[15rem] md:w-auto text-[14px] sm:text-sm lg:text-lg bg-teal-500 hover:bg-teal-600 text-white lg:px-12 py-3 rounded-lg font-medium transition-colors"
                  isHeaderButton
                  setHideCountryOnOpenModal={handleHideCountryOnOpenModal}
                />
                <ButtonSolid
                  title={t("ofrecer_mi_servicio")}
                  hexButton="#273166"
                  classStyle="w-[15rem] md:w-auto text-[14px] sm:text-sm lg:text-lg bg-blue-900 hover:bg-blue-800 text-white lg:px-8 py-3 rounded-lg font-medium transition-colors"
                  isHeaderButton
                  setHideCountryOnOpenModal={handleHideCountryOnOpenModal}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dots indicadores */}
      <div className="absolute bottom-6 lg:bottom-3 left-1/2 transform -translate-x-1/2 flex space-x-3 z-6">
        {currentImages.map((_, index) => (
          <div
            key={`dot-${isMobile ? "mobile" : "desktop"}-${index}`}
            className={`w-3 h-3 rounded-full transition-all duration-300 cursor-pointer ${
              index === currentSlide
                ? "bg-white md:bg-gray-700 scale-110"
                : "bg-white/50 md:bg-gray-600/80 hover:bg-white/70 md:hover:bg-gray-500"
            }`}
            onClick={() => setCurrentSlide(index)}
          />
        ))}
      </div>
    </div>
  );
}
