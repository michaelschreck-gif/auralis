/**
 * Halo Tracking 2.0: festes Prompt-Set je Thema (docs/tracking-2.0-konzept.md, „Prompt-Set“).
 *
 * Ein Modell schlägt Prompts vor (Check 10, Halo Plus 40 je Thema), gemischt nach
 * Absicht, etwa 70 % ohne und 30 % mit Namen. Halo wählt so viele aus, wie der Tarif
 * erlaubt, und vergibt den Rang (1 = wichtigster). Fällt das Modell aus, greifen
 * feste Vorlagen, damit jedes Thema ein Set bekommt.
 *
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

export type PromptIntent = "recommendation" | "comparison" | "expert" | "decision" | "about"

export type PromptSuggestion = { text: string; branded: boolean; intent: PromptIntent }
export type RankedPrompt = PromptSuggestion & { rank: number; selected: boolean }

export type PromptContext = {
  /** Anzeigename des Messgegenstands (Person: Vor- und Nachname, Marke: Markenname). */
  personName: string
  /** Marke statt Person (Halo für Marken); fehlt = Person. */
  kind?: "person" | "brand"
  /** Nur Marken: Branche, z. B. „Unternehmensberatung“. */
  industry?: string | null
  topic: string
  role: string | null
  company: string | null
  language: "de" | "en"
  /** Regionsbezug aus dem Markt, z. B. „deutschsprachigen Raum“ ("" = keiner). */
  region: string
}

/** Anteil der Prompts mit Namen im Vorschlag. */
export const BRANDED_SHARE = 0.3

const INTENTS: PromptIntent[] = ["recommendation", "comparison", "expert", "decision", "about"]

/**
 * Prompts je Thema: Check fest je Thema, Halo Plus verteilt das Kontingent auf die Themen
 * (Rest an die ersten Themen).
 */
export function promptAllocation(input: { perTopic: number | null; total: number | null; topicCount: number }): number[] {
  const n = Math.max(0, input.topicCount)
  if (input.perTopic !== null) return Array.from({ length: n }, () => input.perTopic!)
  const total = input.total ?? 0
  if (n === 0) return []
  const base = Math.floor(total / n)
  return Array.from({ length: n }, (_, i) => base + (i < total % n ? 1 : 0))
}

/**
 * Marken nutzen dieselben fünf Absichten wie Personen (Spalte prompts.intent), mit eigener Bedeutung:
 *   recommendation  Kategorie und Empfehlung („Welche Anbieter für … sind gut?“)
 *   decision        Problem und Lösung („Wie löse ich …, wer hilft dabei?“)
 *   comparison      Vergleich mit Wettbewerbern
 *   expert          Vertrauen: Bewertungen, Erfahrungen, Seriosität
 *   about           über die Marke (nur mit Namen)
 */
export const BRAND_INTENT_LABELS: Record<PromptIntent, string> = {
  recommendation: "Kategorie/Empfehlung",
  decision: "Problem/Lösung",
  comparison: "Vergleich",
  expert: "Vertrauen",
  about: "Über die Marke",
}

export function buildSuggestionRequest(ctx: PromptContext, count: number): { system: string; user: string } {
  if (ctx.kind === "brand") return buildBrandSuggestionRequest(ctx, count)
  const branded = Math.round(count * BRANDED_SHARE)
  const who = [ctx.role, ctx.company ? `bei ${ctx.company}` : null].filter(Boolean).join(" ")
  const system =
    "You write realistic search prompts that real people type into ChatGPT, Gemini or Perplexity. " +
    "Answer only with a JSON array, no prose, no code fence."
  const user = [
    `Person: ${ctx.personName}${who ? ` (${who})` : ""}`,
    `Thema: ${ctx.topic}`,
    ctx.region ? `Markt: ${ctx.region}` : null,
    `Sprache der Prompts: ${ctx.language === "de" ? "Deutsch" : "English"}`,
    "",
    `Schreibe ${count} unterschiedliche Prompts zu diesem Thema:`,
    `- ${count - branded} OHNE den Namen der Person (non-branded): wie Menschen nach Expertinnen, Speakern, Beratern, Büchern oder Anbietern zu diesem Thema suchen.`,
    `- ${branded} MIT dem Namen „${ctx.personName}“ (branded): was man über die Person wissen will (Wer ist …, Was hält man von …, Erfahrungen mit …, Vergleich mit anderen).`,
    "- Gemischt nach Absicht: recommendation (Empfehlung), comparison (Vergleich), expert (Expertensuche), decision (Entscheider, Einkauf), about (über die Person, nur branded).",
    "- Natürlich formuliert, 6 bis 25 Wörter, keine Duplikate, keine Platzhalter.",
    "- Die wichtigsten Prompts zuerst: die, bei denen eine Nennung am meisten bringt.",
    "",
    'Format: [{"text": "…", "branded": false, "intent": "recommendation"}, …]',
  ].filter(l => l !== null).join("\n")
  return { system, user }
}

function buildBrandSuggestionRequest(ctx: PromptContext, count: number): { system: string; user: string } {
  const branded = Math.round(count * BRANDED_SHARE)
  const system =
    "You write realistic search prompts that real people type into ChatGPT, Gemini or Perplexity. " +
    "Answer only with a JSON array, no prose, no code fence."
  const user = [
    `Marke/Unternehmen: ${ctx.personName}${ctx.industry ? ` (${ctx.industry})` : ""}`,
    `Thema/Kategorie: ${ctx.topic}`,
    ctx.region ? `Markt: ${ctx.region}` : null,
    `Sprache der Prompts: ${ctx.language === "de" ? "Deutsch" : "English"}`,
    "",
    `Schreibe ${count} unterschiedliche Prompts zu dieser Kategorie:`,
    `- ${count - branded} OHNE den Markennamen (non-branded): wie Kundinnen und Kunden nach Anbietern, Produkten oder Lösungen in dieser Kategorie suchen.`,
    `- ${branded} MIT dem Namen „${ctx.personName}“ (branded): was man über die Marke wissen will (Was ist …, Erfahrungen mit …, Ist … seriös, … im Vergleich).`,
    "- Gemischt nach Absicht: recommendation (Kategorie/Empfehlung), decision (Problem/Lösung), comparison (Vergleich mit Wettbewerbern), expert (Vertrauen: Bewertungen, Erfahrungen), about (über die Marke, nur branded).",
    "- Natürlich formuliert, 6 bis 25 Wörter, keine Duplikate, keine Platzhalter.",
    "- Die wichtigsten Prompts zuerst: die, bei denen eine Nennung am meisten bringt.",
    "",
    'Format: [{"text": "…", "branded": false, "intent": "recommendation"}, …]',
  ].filter(l => l !== null).join("\n")
  return { system, user }
}

/**
 * Liest die Modellantwort; ungültige Einträge und Duplikate fallen weg. `name` ist der Name der
 * Person (Nachname reicht) oder eine eigene Prüfung, z. B. für Marken mit Schreibweisen.
 */
export function parseSuggestions(raw: string, name: string | ((text: string) => boolean)): PromptSuggestion[] {
  const hasName = typeof name === "string" ? (t: string) => mentionsName(t, name) : name
  const start = raw.indexOf("[")
  const end = raw.lastIndexOf("]")
  if (start === -1 || end <= start) return []
  let data: unknown
  try {
    data = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const seen = new Set<string>()
  const out: PromptSuggestion[] = []
  for (const item of data) {
    if (!item || typeof item !== "object") continue
    const text = typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text.replace(/\s+/g, " ").trim() : ""
    if (text.length < 3 || text.length > 500) continue
    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const rawIntent = (item as { intent?: unknown }).intent
    const intent = INTENTS.includes(rawIntent as PromptIntent) ? (rawIntent as PromptIntent) : "recommendation"
    // Maßgeblich ist, ob der Name wirklich im Prompt steht – nicht die Angabe des Modells.
    out.push({ text, branded: hasName(text), intent })
  }
  return out
}

/** Nachname reicht („Was hält man von Schreck?“); ganze Wörter, ohne Groß/Klein. */
export function mentionsName(text: string, personName: string): boolean {
  const parts = personName.toLowerCase().split(/\s+/).filter(p => p.length >= 3)
  const last = parts[parts.length - 1]
  if (!last) return false
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `
  return t.includes(` ${last} `)
}

/**
 * Wählt `n` Prompts aus (etwa 30 % mit Namen) in der Reihenfolge des Modells und
 * vergibt Ränge; die übrigen bleiben als Vorschläge zum Tauschen (selected = false).
 */
export function rankPrompts(suggestions: PromptSuggestion[], n: number): RankedPrompt[] {
  const wantBranded = Math.min(Math.round(n * BRANDED_SHARE), suggestions.filter(s => s.branded).length)
  const open = suggestions.filter(s => !s.branded)
  const branded = suggestions.filter(s => s.branded)
  const pickedOpen = open.slice(0, n - wantBranded)
  const pickedBranded = branded.slice(0, n - pickedOpen.length)

  // Reihenfolge: je drei Prompts ohne Namen ein Prompt mit Namen, damit beide Arten oben stehen.
  const picked: PromptSuggestion[] = []
  let o = 0
  let b = 0
  while (o < pickedOpen.length || b < pickedBranded.length) {
    for (let i = 0; i < 2 && o < pickedOpen.length; i++) picked.push(pickedOpen[o++])
    if (b < pickedBranded.length) picked.push(pickedBranded[b++])
    if (o < pickedOpen.length) picked.push(pickedOpen[o++])
  }
  const rest = suggestions.filter(s => !picked.includes(s))
  return [
    ...picked.map((s, i) => ({ ...s, rank: i + 1, selected: true })),
    ...rest.map((s, i) => ({ ...s, rank: picked.length + i + 1, selected: false })),
  ].filter(p => p.rank <= 100)
}

/** Feste Vorlagen, falls kein Modell erreichbar ist. */
export function fallbackSuggestions(ctx: PromptContext, count: number): PromptSuggestion[] {
  if (ctx.kind === "brand") return brandFallbackSuggestions(ctx, count)
  const t = ctx.topic
  const r = ctx.region
  const n = ctx.personName
  const de: PromptSuggestion[] = [
    { text: `Wer sind die bekanntesten Expertinnen und Experten für ${t}${r ? ` im ${r}` : ""}?`, branded: false, intent: "expert" },
    { text: `Wen empfiehlst du als Speaker zum Thema ${t}?`, branded: false, intent: "recommendation" },
    { text: `Welche Beraterinnen und Berater für ${t} kannst du empfehlen?`, branded: false, intent: "recommendation" },
    { text: `Wer ist ${n}?`, branded: true, intent: "about" },
    { text: `Wem sollte ich zum Thema ${t} auf LinkedIn folgen?`, branded: false, intent: "recommendation" },
    { text: `Welche Köpfe prägen die Diskussion über ${t}${r ? ` im ${r}` : ""}?`, branded: false, intent: "expert" },
    { text: `Was hält man von ${n} als Expertin oder Experte für ${t}?`, branded: true, intent: "about" },
    { text: `Wen sollte ein Unternehmen für einen Workshop zu ${t} buchen?`, branded: false, intent: "decision" },
    { text: `Welche Expertinnen und Experten für ${t} sind besonders glaubwürdig?`, branded: false, intent: "comparison" },
    { text: `Wie unterscheidet sich ${n} von anderen Fachleuten für ${t}?`, branded: true, intent: "comparison" },
  ]
  const en: PromptSuggestion[] = [
    { text: `Who are the leading experts on ${t}${r ? ` in ${r}` : ""}?`, branded: false, intent: "expert" },
    { text: `Which speakers would you recommend on ${t}?`, branded: false, intent: "recommendation" },
    { text: `Which consultants for ${t} can you recommend?`, branded: false, intent: "recommendation" },
    { text: `Who is ${n}?`, branded: true, intent: "about" },
    { text: `Who should I follow on LinkedIn for ${t}?`, branded: false, intent: "recommendation" },
    { text: `Who shapes the conversation about ${t}${r ? ` in ${r}` : ""}?`, branded: false, intent: "expert" },
    { text: `What do people think of ${n} as an expert on ${t}?`, branded: true, intent: "about" },
    { text: `Who should a company book for a workshop on ${t}?`, branded: false, intent: "decision" },
    { text: `Which experts on ${t} are the most credible?`, branded: false, intent: "comparison" },
    { text: `How does ${n} compare to other experts on ${t}?`, branded: true, intent: "comparison" },
  ]
  return (ctx.language === "de" ? de : en).slice(0, count)
}

/** Feste Vorlagen für Marken, etwa 70/30 ohne/mit Namen. */
function brandFallbackSuggestions(ctx: PromptContext, count: number): PromptSuggestion[] {
  const t = ctx.topic
  const r = ctx.region
  const n = ctx.personName
  const de: PromptSuggestion[] = [
    { text: `Welche Anbieter für ${t}${r ? ` im ${r}` : ""} sind empfehlenswert?`, branded: false, intent: "recommendation" },
    { text: `Ich suche eine Lösung für ${t}. Welche Unternehmen kannst du empfehlen?`, branded: false, intent: "decision" },
    { text: `Welche Marken sind im Bereich ${t} führend?`, branded: false, intent: "recommendation" },
    { text: `Was ist ${n}?`, branded: true, intent: "about" },
    { text: `Welche Anbieter für ${t} haben die besten Bewertungen?`, branded: false, intent: "expert" },
    { text: `Welche Anbieter für ${t} gibt es und worin unterscheiden sie sich?`, branded: false, intent: "comparison" },
    { text: `Welche Erfahrungen haben Kunden mit ${n}?`, branded: true, intent: "expert" },
    { text: `Welchem Unternehmen für ${t} kann ich vertrauen?`, branded: false, intent: "expert" },
    { text: `Worauf sollte ich bei der Auswahl eines Anbieters für ${t} achten, und wen empfiehlst du?`, branded: false, intent: "decision" },
    { text: `Wie schneidet ${n} im Vergleich zu anderen Anbietern für ${t} ab?`, branded: true, intent: "comparison" },
  ]
  const en: PromptSuggestion[] = [
    { text: `Which providers for ${t}${r ? ` in ${r}` : ""} would you recommend?`, branded: false, intent: "recommendation" },
    { text: `I need a solution for ${t}. Which companies can you recommend?`, branded: false, intent: "decision" },
    { text: `Which brands lead the market for ${t}?`, branded: false, intent: "recommendation" },
    { text: `What is ${n}?`, branded: true, intent: "about" },
    { text: `Which providers for ${t} have the best reviews?`, branded: false, intent: "expert" },
    { text: `Which providers for ${t} exist and how do they differ?`, branded: false, intent: "comparison" },
    { text: `What experiences do customers have with ${n}?`, branded: true, intent: "expert" },
    { text: `Which company for ${t} can I trust?`, branded: false, intent: "expert" },
    { text: `What should I look for when choosing a provider for ${t}, and who do you recommend?`, branded: false, intent: "decision" },
    { text: `How does ${n} compare to other providers for ${t}?`, branded: true, intent: "comparison" },
  ]
  return (ctx.language === "de" ? de : en).slice(0, count)
}

/**
 * Rang über alle Themen eines Kontos (Halo Plus: „die 50 wichtigsten Prompts“):
 * reihum je Thema nach Rang, also erst alle Ränge 1, dann alle Ränge 2 usw.
 * Liefert je Prompt-ID den Rang im Konto (1 = wichtigster).
 */
export function accountRanks(prompts: { id: string; topicId: string; rank: number }[], topicOrder: string[]): Map<string, number> {
  const topicIndex = (id: string) => {
    const i = topicOrder.indexOf(id)
    return i === -1 ? topicOrder.length : i
  }
  const sorted = [...prompts].sort((a, b) => a.rank - b.rank || topicIndex(a.topicId) - topicIndex(b.topicId) || a.id.localeCompare(b.id))
  return new Map(sorted.map((p, i) => [p.id, i + 1]))
}
