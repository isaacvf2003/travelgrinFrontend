type Locale = "es" | "en" | "pt" | "it";

const passportCopy = {
  es: { title: "¿Te reciben si vienes de otro país?", all: "Sí, se aceptan todos los pasaportes.", only: "Se aceptan pasaportes de", except: "Se aceptan todos los pasaportes excepto los de" },
  en: { title: "Are you welcome if you come from another country?", all: "Yes, all passports are accepted.", only: "Passports accepted from", except: "All passports are accepted except those from" },
  pt: { title: "Você é recebido se vier de outro país?", all: "Sim, todos os passaportes são aceitos.", only: "São aceitos passaportes de", except: "São aceitos todos os passaportes, exceto os de" },
  it: { title: "Ti accolgono se vieni da un altro Paese?", all: "Sì, sono accettati tutti i passaporti.", only: "Sono accettati i passaporti di", except: "Sono accettati tutti i passaporti, tranne quelli di" },
} satisfies Record<Locale, Record<string,string>>;

export function passportDescription(
  description: string, locale: Locale, mode: "" | "all" | "only" | "except", countries: string[],
): string {
  const copy = passportCopy[locale];
  if (!mode || (mode !== "all" && !countries.length)) return description;
  const answer = mode === "all" ? copy.all : `${copy[mode]} ${countries.join(", ")}.`;
  const line = `🌍 **${copy.title}** ${answer}`;
  const lines = description.split(/\r?\n/);
  const current = lines.findIndex(value => /^\s*(?:\*\*)?🌍/u.test(value) || comparable(value).includes(comparable(copy.title)));
  if (current >= 0) lines[current] = line;
  else {
    const position = lines.findIndex(value => /^\s*(?:\*\*)?[📄🎁🚫💬]/u.test(value));
    if (position < 0) return description;
    lines.splice(position, 0, line);
  }
  return lines.join("\n");
}

const comparable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();

const detailLabels = {
  es: { audience: "¿Para quién?", requirements: "Qué debes tener:", included: "Qué incluye:", excluded: "No incluye:" },
  en: { audience: "Who is it for?", requirements: "What you need:", included: "What's included:", excluded: "What's not included:" },
  pt: { audience: "Para quem?", requirements: "O que você precisa:", included: "O que inclui:", excluded: "O que não inclui:" },
  it: { audience: "Per chi?", requirements: "Cosa ti serve:", included: "Cosa include:", excluded: "Cosa non include:" },
} as const;

export function completeDraftDetails(
  description: string, locale: Locale, details: Record<keyof typeof detailLabels.es, string> & { summary?: [string, string, string] },
): string {
  const emoji = { audience: "👤", requirements: "📄", included: "🎁", excluded: "🚫" } as const;
  const missing = /^(?:no (?:especificad[oa]|lo indica|indica|informado)|a confirmar(?: con el oferente)?|sin datos|not (?:specified|stated|indicated|provided)|nao (?:especificad[oa]|informad[oa]|indica)|non (?:specificat[oa]|indicat[oa]))[.!]?$/;
  const lines = description.split(/\r?\n/);
  if (!lines.some(line => /^(?:\*\*)?\s*[📌💡🌍📄🎁🚫💬]/u.test(line.trim()))) return description;

  if (locale === "es") lines[0] = lines[0].replace(/^\*\*🧭\s*Subt[ií]tulo:\s*/u, "🧭 **");
  const summaryIndex = lines.findIndex(line => line.trim().startsWith("📌"));
  if (summaryIndex >= 0 && details.summary) {
    const line = lines[summaryIndex];
    const end = line.lastIndexOf("**") + 2;
    const parts = line.slice(end).trim().split(/\s+·\s+/);
    if (end > 1 && parts.length === 3) {
      lines[summaryIndex] = line.slice(0, end) + " " + parts.map((part,index)=>details.summary?.[index] || part).join(" · ");
    }
  }

  for (const key of Object.keys(emoji) as (keyof typeof emoji)[]) {
    const index = lines.findIndex(line => line.trim().replace(/^\*\*/, "").startsWith(emoji[key]));
    const detail = details[key].trim();
    const replacement = `${emoji[key]} **${detailLabels[locale][key]}** ${detail.replace(/\s+/g, " ")}`;
    if (index >= 0) {
      const lastBold = lines[index].lastIndexOf("**");
      const current = lastBold < 0 ? lines[index] : lines[index].slice(lastBold + 2);
      if (lastBold < 0 || (current.trim() && !missing.test(comparable(current).replace(/^:\s*/, "")))) continue;
      if (detail) lines[index] = replacement;
      else if (key === "included") lines.splice(index, 1);
    } else if (detail) {
      const nextIndex = lines.findIndex(line => line.trim().startsWith("💬"));
      if (nextIndex >= 0) lines.splice(nextIndex, 0, replacement);
    }
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

export function providerExtraNotes(value: unknown, selected: string[] = []): string {
  if (typeof value !== "string") return "";
  const labels = new Set(selected.map(comparable));
  return value.split(/\r?\n/).filter(line => {
    const plain = comparable(line.replace(/<\/?p\b[^>]*>/gi, "").replace(/\*\*/g, "").replace(/[.!]$/, ""));
    if (!plain || /^(?:no especificad[oa]|no lo indica|a confirmar con el oferente|sin datos|not specified|nao especificado|non specificato)$/.test(plain)) return false;
    return !plain.split(",").every(label => labels.has(label.trim()));
  }).join("\n").trim();
}
