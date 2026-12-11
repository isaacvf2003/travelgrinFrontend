type Locale = "es" | "en" | "pt" | "it";

const passportCopy = {
  es: { title: "¿Te reciben si vienes de otro país?", all: "Sí, se aceptan todos los pasaportes.", only: "Se aceptan pasaportes de", except: "Se aceptan todos los pasaportes excepto los de" },
  en: { title: "Are you welcome if you come from another country?", all: "Yes, all passports are accepted.", only: "Passports accepted from", except: "All passports are accepted except those from" },
  pt: { title: "Você é recebido se vier de outro país?", all: "Sim, todos os passaportes são aceitos.", only: "São aceitos passaportes de", except: "São aceitos todos os passaportes, exceto os de" },
  it: { title: "Ti accolgono se vieni da un altro Paese?", all: "Sì, sono accettati tutti i passaporti.", only: "Sono accettati i passaporti di", except: "Sono accettati tutti i passaporti, tranne quelli di" },
} satisfies Record<Locale, Record<string,string>>;

export function passportDescription(
  description: string, locale: Locale, mode: "" | "all" | "only" | "except", countries: string[], unverified: boolean,
): string {
  const copy = passportCopy[locale];
  if (!mode || unverified || (mode !== "all" && !countries.length)) return description;
  const answer = mode === "all" ? copy.all : `${copy[mode]} ${countries.join(", ")}.`;
  return description.replace(/^([ \t]*🌍[^\r\n]*)/mu, `🌍 **${copy.title}** ${answer}`);
}

const comparable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();

export function providerExtraNotes(value: unknown, selected: string[] = []): string {
  if (typeof value !== "string") return "";
  const labels = new Set(selected.map(comparable));
  return value.split(/\r?\n/).filter(line => {
    const plain = comparable(line.replace(/<\/?p\b[^>]*>/gi, "").replace(/\*\*/g, "").replace(/[.!]$/, ""));
    if (!plain || /^(?:no especificad[oa]|no lo indica|a confirmar con el oferente|sin datos|not specified|nao especificado|non specificato)$/.test(plain)) return false;
    return !plain.split(",").every(label => labels.has(label.trim()));
  }).join("\n").trim();
}
