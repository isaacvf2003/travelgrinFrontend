const COUNTRY_CODE_3: Record<string, string> = {
  argentina: "arg",
  ar: "arg",
  espana: "esp",
  spain: "esp",
  es: "esp",
  italia: "ita",
  italy: "ita",
  it: "ita",
  brasil: "bra",
  brazil: "bra",
  br: "bra",
  uruguay: "uru",
  uy: "uru",
  chile: "chl",
  cl: "chl",
  paraguay: "pry",
  py: "pry",
  bolivia: "bol",
  bo: "bol",
  peru: "per",
  pe: "per",
  colombia: "col",
  co: "col",
  mexico: "mex",
  mx: "mex",
  ecuador: "ecu",
  ec: "ecu",
  venezuela: "ven",
  ve: "ven",
  "costa rica": "cri",
  cr: "cri",
  panama: "pan",
  pa: "pan",
  guatemala: "gtm",
  gt: "gtm",
  cuba: "cub",
  cu: "cub",
  "republica dominicana": "dom",
  "dominican republic": "dom",
  do: "dom",
  "estados unidos": "usa",
  "united states": "usa",
  "united states of america": "usa",
  eeuu: "usa",
  usa: "usa",
  us: "usa",
  canada: "can",
  ca: "can",
  portugal: "prt",
  pt: "prt",
  francia: "fra",
  france: "fra",
  fr: "fra",
  alemania: "deu",
  germany: "deu",
  de: "deu",
  "reino unido": "gbr",
  "united kingdom": "gbr",
  inglaterra: "gbr",
  uk: "gbr",
  gb: "gbr",
  irlanda: "irl",
  ireland: "irl",
  ie: "irl",
  australia: "aus",
  au: "aus",
  "nueva zelanda": "nzl",
  "new zealand": "nzl",
  nz: "nzl",
  suiza: "che",
  switzerland: "che",
  ch: "che",
  "paises bajos": "nld",
  netherlands: "nld",
  holanda: "nld",
  nl: "nld",
  belgica: "bel",
  belgium: "bel",
  be: "bel",
  austria: "aut",
  at: "aut",
  suecia: "swe",
  sweden: "swe",
  se: "swe",
  noruega: "nor",
  norway: "nor",
  no: "nor",
  dinamarca: "dnk",
  denmark: "dnk",
  dk: "dnk",
  finlandia: "fin",
  finland: "fin",
  fi: "fin",
  polonia: "pol",
  poland: "pol",
  pl: "pol",
  grecia: "grc",
  greece: "grc",
  gr: "grc",
  turquia: "tur",
  turkey: "tur",
  tr: "tur",
  japon: "jpn",
  japan: "jpn",
  jp: "jpn",
  china: "chn",
  cn: "chn",
  "corea del sur": "kor",
  "south korea": "kor",
  kr: "kor",
  india: "ind",
  in: "ind",
  singapur: "sgp",
  singapore: "sgp",
  sg: "sgp",
  tailandia: "tha",
  thailand: "tha",
  th: "tha",
  sudafrica: "zaf",
  "south africa": "zaf",
  za: "zaf",
  marruecos: "mar",
  morocco: "mar",
  ma: "mar",
  egipto: "egy",
  egypt: "egy",
  eg: "egy",
  andorra: "and",
  ad: "and",
  malta: "mlt",
  mt: "mlt",
  croacia: "hrv",
  croatia: "hrv",
  hr: "hrv",
  hungria: "hun",
  hungary: "hun",
  hu: "hun",
  "republica checa": "cze",
  chequia: "cze",
  czechia: "cze",
  cz: "cze",
  "emiratos arabes unidos": "are",
  "united arab emirates": "are",
  dubai: "are",
  ae: "are",
  israel: "isr",
  il: "isr",
  rusia: "rus",
  russia: "rus",
  ru: "rus",
  global: "glb",
  internacional: "glb",
  "todos los paises": "glb",
};

function normalizeCountryInput(value: unknown): string {
  return String(value ?? "")
    .replace(/^[A-Za-z]{2}\s+/, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveDestinationCountrySlug3(country?: string | null, fields?: Record<string, unknown> | null): string {
  const candidates: string[] = [];
  if (country) candidates.push(String(country));
  if (fields && typeof fields === "object") {
    const hqs = Array.isArray((fields as Record<string, unknown>).headquarterLocations)
      ? ((fields as Record<string, unknown>).headquarterLocations as Array<Record<string, unknown>>)
      : [];
    for (const hq of hqs) {
      if (hq?.country) candidates.push(String(hq.country));
    }
    if ((fields as Record<string, unknown>).destinationCountry) {
      candidates.push(String((fields as Record<string, unknown>).destinationCountry));
    }
  }

  for (const raw of candidates) {
    const firstPart = raw.split(/[,/;]+/)[0] ?? raw;
    const norm = normalizeCountryInput(firstPart);
    if (!norm) continue;
    if (COUNTRY_CODE_3[norm]) return COUNTRY_CODE_3[norm];
    for (const [key, code] of Object.entries(COUNTRY_CODE_3)) {
      if (key.length > 2 && norm.includes(key)) return code;
    }
    const letters = norm.replace(/[^a-z]/g, "");
    if (letters.length >= 3) return letters.slice(0, 3);
    if (letters.length > 0) return letters;
  }

  return "glb";
}

export type PublicationCodeInput = {
  id?: string | null;
  codeNumber?: number | null;
  primaryGroupKey?: string | null;
  country?: string | null;
  fields?: Record<string, unknown> | null;
};

/**
 * Formats a human-readable, unique publication identifier:
 *   - Normal publication: PU-<codeNumber>-<country3>  (e.g. PU-1-arg)
 *   - Prestación:         PR-<codeNumber>-<country3>  (e.g. PR-2-esp)
 * Falls back gracefully to a short stable hash of `id` if `codeNumber` is missing.
 */
export function formatPublicationCode(item: PublicationCodeInput | null | undefined): string {
  if (!item) return "PU-0-glb";
  const prefix = String(item.primaryGroupKey ?? "").trim().toLowerCase() === "prestacion" ? "PR" : "PU";
  const countryCode = resolveDestinationCountrySlug3(item.country ?? null, item.fields ?? null);
  const num = Number(item.codeNumber);
  if (Number.isInteger(num) && num > 0) {
    return `${prefix}-${num}-${countryCode}`;
  }
  const fallback = String(item.id ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-5)
    .toUpperCase() || "0";
  return `${prefix}-${fallback}-${countryCode}`;
}

