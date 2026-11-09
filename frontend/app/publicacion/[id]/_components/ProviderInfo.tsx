"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/app/hooks/useTranslation";
import { pickI18nText, type I18nRecord } from "@/app/lib/i18nContent";
import RichText from "@/components/RichText";

type ProviderInfoProps = {
  name?: string | null;
  value?: I18nRecord | null;
  rating?: number | null;
  reviewCount?: number | null;
  commentsUrl?: string | null;
  startYear?: string | null;
  activity?: string | null;
  providerType?: string | null;
  activityList?: string[];
  providerTypeList?: string[];
  origin?: string | null;
  logo?: string | null;
  headquartersInfo?: string | null;
  headquarterLocations?: Array<{ country: string; city: string; mapUrl: string }>;
  website?: string | null;
};

const COUNTRY_FLAG_MAP: Record<string, string> = {
  ar: "🇦🇷",
  argentina: "🇦🇷",
  cl: "🇨🇱",
  chile: "🇨🇱",
  uy: "🇺🇾",
  uruguay: "🇺🇾",
  py: "🇵🇾",
  paraguay: "🇵🇾",
  br: "🇧🇷",
  brasil: "🇧🇷",
  brazil: "🇧🇷",
  pe: "🇵🇪",
  peru: "🇵🇪",
  bo: "🇧🇴",
  bolivia: "🇧🇴",
  co: "🇨🇴",
  colombia: "🇨🇴",
  mx: "🇲🇽",
  mexico: "🇲🇽",
  es: "🇪🇸",
  espana: "🇪🇸",
  it: "🇮🇹",
  italia: "🇮🇹",
  fr: "🇫🇷",
  francia: "🇫🇷",
  de: "🇩🇪",
  alemania: "🇩🇪",
  us: "🇺🇸",
  ca: "🇨🇦",
  canada: "🇨🇦",
};

function flagFromAlpha2Code(alpha2Code: string) {
  const code = alpha2Code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((char) => 127397 + char.charCodeAt(0)));
}

function getCountryFlag(country: string) {
  const raw = String(country ?? "").trim();
  const normalized = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
  const tokenized = raw.split(/\s+/).map((token) =>
    token
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim()
  );
  const candidates = [normalized, ...tokenized].filter(Boolean);
  for (const key of candidates) {
    const fromCode = flagFromAlpha2Code(key);
    if (fromCode) return fromCode;
    if (COUNTRY_FLAG_MAP[key]) return COUNTRY_FLAG_MAP[key];
  }
  return "";
}

const COUNTRY_CODE_MAP: Record<string, string> = {
  ar: "AR",
  argentina: "AR",
  cl: "CL",
  chile: "CL",
  uy: "UY",
  uruguay: "UY",
  py: "PY",
  paraguay: "PY",
  br: "BR",
  brasil: "BR",
  brazil: "BR",
  pe: "PE",
  peru: "PE",
  bo: "BO",
  bolivia: "BO",
  co: "CO",
  colombia: "CO",
  mx: "MX",
  mexico: "MX",
  es: "ES",
  espana: "ES",
  it: "IT",
  italia: "IT",
  fr: "FR",
  francia: "FR",
  de: "DE",
  alemania: "DE",
  us: "US",
  ca: "CA",
  canada: "CA",
};

function getCountryCode(country: string) {
  const raw = String(country ?? "").trim();
  const normalized = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
  const tokenized = raw.split(/\s+/).map((token) =>
    token
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim()
  );
  const candidates = [normalized, ...tokenized].filter(Boolean);
  for (const key of candidates) {
    const code = key.toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) return code;
    if (COUNTRY_CODE_MAP[key]) return COUNTRY_CODE_MAP[key];
  }
  return "";
}

function getCanonicalProvinceKey(cityRaw: string, countryRaw: string): string {
  const city = String(cityRaw ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
  const country = String(countryRaw ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();

  if (!city) return `${country}|`;

  if (country.includes("argentina") || country === "ar") {
    if (/^(cordoba|rio cuarto|villa maria|villa carlos paz|carlos paz|san francisco|alta gracia|jesus maria)$/.test(city)) return "ar:cordoba";
    if (/^(rosario|santa fe|rafaela|venado tuerto|reconquista)$/.test(city)) return "ar:santa_fe";
    if (/^(mendoza|gran mendoza|godoy cruz|guaymallen|las heras|lujan de cuyo|maipu|san rafael|general alvear|malargue|tunuyan|tupungato)$/.test(city)) return "ar:mendoza";
    if (/^(buenos aires|caba|capital federal|ciudad autonoma de buenos aires|la plata|mar del plata|bahia blanca|tandil|pilar|escobar|tigre|san isidro|san nicolas|pergamino|junin|zarate|campana|vicente lopez|olivos|quilmes|moron|avellaneda|lanus|lomas de zamora)$/.test(city)) return "ar:buenos_aires";
    if (/^(tucuman|san miguel de tucuman|yerba buena|tafi viejo)$/.test(city)) return "ar:tucuman";
    if (/^(salta|cafayate|oran|tartagal)$/.test(city)) return "ar:salta";
    if (/^(jujuy|san salvador de jujuy|tilcara|humahuaca)$/.test(city)) return "ar:jujuy";
    if (/^(misiones|posadas|puerto iguazu|iguazu|obera|eldorado)$/.test(city)) return "ar:misiones";
    if (/^(corrientes|goya|paso de los libres)$/.test(city)) return "ar:corrientes";
    if (/^(chaco|resistencia|saenz pena)$/.test(city)) return "ar:chaco";
    if (/^(entre rios|parana|concordia|gualeguaychu|concepcion del uruguay)$/.test(city)) return "ar:entre_rios";
    if (/^(neuquen|san martin de los andes|villa la angostura|zapala)$/.test(city)) return "ar:neuquen";
    if (/^(rio negro|san carlos de bariloche|bariloche|viedma|cipolletti|general roca)$/.test(city)) return "ar:rio_negro";
    if (/^(chubut|comodoro rivadavia|puerto madryn|trelew|esquel|rawson)$/.test(city)) return "ar:chubut";
    if (/^(santa cruz|rio gallegos|el calafate|calafate|caleta olivia)$/.test(city)) return "ar:santa_cruz";
    if (/^(tierra del fuego|ushuaia|rio grande)$/.test(city)) return "ar:tierra_del_fuego";
    if (/^(san juan|rawson san juan|rivadavia san juan)$/.test(city)) return "ar:san_juan";
    if (/^(san luis|villa mercedes|merlo)$/.test(city)) return "ar:san_luis";
    if (/^(la rioja|chilecito)$/.test(city)) return "ar:la_rioja";
    if (/^(catamarca|san fernando del valle de catamarca)$/.test(city)) return "ar:catamarca";
    if (/^(santiago del estero|la banda|termas de rio hondo)$/.test(city)) return "ar:santiago_del_estero";
    if (/^(la pampa|santa rosa|general pico)$/.test(city)) return "ar:la_pampa";
    if (/^(formosa|clorinda)$/.test(city)) return "ar:formosa";
  }

  if (country.includes("chile") || country === "cl") {
    if (/^(valparaiso|vina del mar)$/.test(city)) return "cl:valparaiso";
    if (/^(la serena|coquimbo)$/.test(city)) return "cl:coquimbo";
  }

  if (country.includes("uruguay") || country === "uy") {
    if (/^(punta del este|maldonado)$/.test(city)) return "uy:maldonado";
  }

  return `${country}|${city}`;
}

export default function ProviderInfo({
  name,
  value,
  rating,
  reviewCount,
  commentsUrl,
  startYear,
  activity,
  providerType,
  activityList = [],
  providerTypeList = [],
  origin,
  logo,
  headquartersInfo,
  headquarterLocations = [],
  website,
}: ProviderInfoProps) {
  const { t, locale } = useTranslation();
  const [logoFailed, setLogoFailed] = useState(false);
  const [currentLogo, setCurrentLogo] = useState(logo || "");
  const [showAllLocations, setShowAllLocations] = useState(false);

  const dedupedHeadquarterLocations = (() => {
    const seenProvinces = new Set<string>();
    const list: Array<{ country: string; city: string; mapUrl: string }> = [];
    for (const loc of headquarterLocations) {
      const provKey = getCanonicalProvinceKey(loc.city, loc.country);
      if (seenProvinces.has(provKey)) continue;
      seenProvinces.add(provKey);
      list.push(loc);
    }
    return list;
  })();

  const visibleHeadquarterLocations = showAllLocations
    ? dedupedHeadquarterLocations
    : dedupedHeadquarterLocations.slice(0, 5);

  useEffect(() => {
    setCurrentLogo(logo || "");
    setLogoFailed(false);
  }, [logo]);

  const handleLogoError = () => {
    if (!logoFailed && website) {
      try {
        const host = new URL(website).hostname.replace(/^www\./, "");
        if (host) {
          setCurrentLogo(`https://www.google.com/s2/favicons?domain=${host}&sz=128`);
          setLogoFailed(true);
          return;
        }
      } catch {}
    }
    setLogoFailed(true);
  };
  const description = pickI18nText(value ?? null, locale, t("oferente_info_descripcion"));
  const safeRating = Number.isFinite(Number(rating)) && Number(rating) > 0 ? Number(rating) : null;
  const roundedRating = safeRating != null ? Math.round(safeRating * 2) / 2 : null;
  const ratingLabel = safeRating != null ? Number(safeRating.toFixed(1)).toLocaleString(locale) : "0";
  const commentCount = Number.isFinite(Number(reviewCount)) && Number(reviewCount) > 0 ? Number(reviewCount) : 0;
  const hasRating = safeRating != null && safeRating > 0;
  const hasComments = commentCount > 0;
  const validCommentsUrl = commentsUrl && /^https?:\/\//i.test(commentsUrl) ? commentsUrl : null;
  const showFeedbackRow = hasRating || hasComments;

  const cleanStartYear = (() => {
    if (!startYear) return null;
    const str = String(startYear).trim();
    if (!str || str === "0" || str === "0000" || Number(str) === 0 || isNaN(Number(str))) return null;
    return str;
  })();

  const stars = Array.from({ length: 5 }, (_, idx) => {
    if (roundedRating == null) return "empty";
    if (roundedRating >= idx + 1) return "full";
    if (roundedRating >= idx + 0.5) return "half";
    return "empty";
  });

  const normalizedActivityList = (activityList ?? []).map((entry) => String(entry ?? "").trim()).filter(Boolean);
  const normalizedTypeList = (providerTypeList ?? []).map((entry) => String(entry ?? "").trim()).filter(Boolean);
  const activityDisplay = normalizedActivityList.length ? normalizedActivityList.join(", ") : (activity ?? "");
  const providerTypeDisplay = normalizedTypeList.length ? normalizedTypeList.join(", ") : (providerType ?? "");

  const rawClean = String(name ?? "")
    .replace(/^Informaci[oó]n\s+de\s+/i, "")
    .trim();
  const cleanName = rawClean.split(/\s*[-–—|]\s*/)[0].trim();
  const headerTitle = cleanName ? `Información de ${cleanName}` : t("oferente_info_titulo");

  return (
    <div className="rounded-3xl border border-gray-200 bg-white p-5">
      <div className="flex items-center gap-3">
        {currentLogo && (!logoFailed || currentLogo.includes("google.com/s2/favicons")) ? (
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentLogo}
              alt={cleanName || t("oferente_info_titulo")}
              referrerPolicy="no-referrer"
              onError={handleLogoError}
              className="h-full w-full object-contain rounded-full"
            />
          </div>
        ) : null}
        <div className="min-w-0">
          <h3 className="text-xl font-semibold text-gray-900 leading-snug break-words">{headerTitle}</h3>
        </div>
      </div>
      <RichText value={description} className="mt-1.5 text-base leading-7 text-gray-700" />

      {showFeedbackRow ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[#2C3E50]">
          {hasRating ? (
            <>
              <span className="font-semibold">{t("oferente_valoracion")}</span>
              <div className="flex items-center gap-1">
                {stars.map((s, idx) => (
                  <span key={`${s}-${idx}`} className={s === "full" ? "text-[#F4C542]" : s === "half" ? "text-[#F4C542]" : "text-gray-300"}>
                    ★
                  </span>
                ))}
              </div>
              <span className="font-semibold text-slate-700">{ratingLabel}</span>
            </>
          ) : null}
          {hasComments ? (
            validCommentsUrl ? (
              <a className="text-[#2B7CAB] underline" href={validCommentsUrl} target="_blank" rel="noreferrer">
                {t("oferente_comentarios")}: {commentCount}
              </a>
            ) : (
              <span>{t("oferente_comentarios")}: {commentCount}</span>
            )
          ) : null}
        </div>
      ) : null}

      {(cleanStartYear || activityDisplay || providerTypeDisplay || origin) ? (
        <div className="mt-3 space-y-1.5 text-sm text-[#2C3E50]">
          {cleanStartYear ? (
            <div>
              <span className="font-semibold">{t("oferente_inicio_actividad")}:</span> {cleanStartYear}
            </div>
          ) : null}
          {activityDisplay ? (
            <div>
              <span className="font-semibold">{t("oferente_actividad")}:</span> {activityDisplay}
            </div>
          ) : null}
          {providerTypeDisplay ? (
            <div>
              <span className="font-semibold">{t("oferente_tipo")}:</span> {providerTypeDisplay}
            </div>
          ) : null}
          {origin ? (
            <div>
              <span className="font-semibold">{t("oferente_origen")}:</span> {origin}
            </div>
          ) : null}
        </div>
      ) : null}

      {(dedupedHeadquarterLocations.length || headquartersInfo) ? (
        <div className="mt-3 space-y-2 text-sm text-[#2C3E50]">
          <div className="font-semibold">{t("sede_oficinas")}</div>
          {dedupedHeadquarterLocations.length ? (
            <div className="space-y-2">
              {visibleHeadquarterLocations.map((loc, idx) => {
                const label = [loc.city, loc.country].filter(Boolean).join(" · ");
                return (
                  <div key={`hq-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 px-3 py-2">
                    <span className="inline-flex items-center gap-2">
                      {getCountryCode(loc.country) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`https://flagcdn.com/20x15/${getCountryCode(loc.country).toLowerCase()}.png`}
                          alt={loc.country}
                          className="h-[12px] w-[16px] rounded-[2px] object-cover"
                        />
                      ) : null}
                      <span>{label || loc.country}</span>
                    </span>
                    {loc.mapUrl ? (
                      <a className="text-[#2B7CAB] underline" href={loc.mapUrl} target="_blank" rel="noreferrer">
                        {t("ver_mapa")}
                      </a>
                    ) : null}
                  </div>
                );
              })}
              {dedupedHeadquarterLocations.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllLocations((prev) => !prev)}
                  className="mt-1 inline-flex w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-[#0B6B7A] transition hover:bg-[#EFFBFD] hover:border-[#BDECF2]"
                >
                  {showAllLocations
                    ? "Mostrar menos sedes"
                    : `Mostrar más sedes (+${dedupedHeadquarterLocations.length - 5})`}
                </button>
              ) : null}
            </div>
          ) : null}
          {headquartersInfo ? <div className="text-xs text-gray-600">{headquartersInfo}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
