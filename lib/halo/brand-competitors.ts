/**
 * Halo für Marken (Etappe M1): Wettbewerber einer Marke.
 *
 * Das Hilfsmodell schlägt Wettbewerber je Kategorie vor. Gespeichert in der Tabelle
 * `competitors` werden nur die, die der Nutzer bestätigt (Oberfläche in M2). Solange keine
 * bestätigt sind, rechnet die Messung den Share of Voice gegen die Vorschläge und merkt sie
 * sich in tracking_measurements.extras (competitorSource = "suggested").
 *
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

export type CompetitorContext = {
  brandName: string
  /** Eigene Namen (Markenname, Schreibweisen, Domain): fallen aus den Vorschlägen. */
  ownNames: string[]
  topic: string
  industry: string | null
  language: "de" | "en"
  region: string
}

/** Höchstens so viele Wettbewerber je Kategorie. */
export const MAX_COMPETITORS = 8

export function buildCompetitorRequest(ctx: CompetitorContext, count = MAX_COMPETITORS): { system: string; user: string } {
  const system =
    "You know the market landscape of companies and brands. Answer only with a JSON array of strings, no prose, no code fence."
  const user = [
    `Marke/Unternehmen: ${ctx.brandName}${ctx.industry ? ` (${ctx.industry})` : ""}`,
    `Kategorie: ${ctx.topic}`,
    ctx.region ? `Markt: ${ctx.region}` : null,
    "",
    `Nenne bis zu ${count} direkte Wettbewerber dieser Marke in dieser Kategorie und diesem Markt:`,
    "- echte, existierende Marken oder Unternehmen, die Kundinnen und Kunden als Alternative in Betracht ziehen",
    "- nur der gebräuchliche Markenname, ohne Rechtsform (kein „GmbH“), ohne Erklärung",
    `- nicht ${ctx.brandName} selbst`,
    "- die bekanntesten zuerst",
    "",
    'Format: ["Marke A", "Marke B", …]',
  ].filter(l => l !== null).join("\n")
  return { system, user }
}

const LEGAL_FORMS = /\s+(gmbh(\s*&\s*co\.?\s*kg)?|ag|se|kg|ug(\s*\(haftungsbeschränkt\))?|inc\.?|ltd\.?|llc|plc|s\.?a\.?|sarl|bv|nv)$/i

/** Markenname ohne Rechtsform und überflüssige Zeichen. */
export function cleanCompetitorName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().replace(/^["'„“]+|["'“”]+$/g, "").replace(LEGAL_FORMS, "").trim()
}

/** Liest die Modellantwort; eigene Namen, Duplikate und Unbrauchbares fallen weg. */
export function parseCompetitors(raw: string, ownNames: string[], max = MAX_COMPETITORS): string[] {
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
  const own = new Set(ownNames.map(n => n.toLowerCase()))
  const out: string[] = []
  for (const item of data) {
    const value = typeof item === "string" ? item : item && typeof item === "object" ? (item as { name?: unknown }).name : null
    if (typeof value !== "string") continue
    const name = cleanCompetitorName(value)
    if (name.length < 2 || name.length > 80) continue
    const key = name.toLowerCase()
    if (own.has(key) || out.some(o => o.toLowerCase() === key)) continue
    out.push(name)
    if (out.length >= max) break
  }
  return out
}

/**
 * Gegen wen der Share of Voice gerechnet wird: bestätigte Wettbewerber (Tabelle competitors),
 * sonst die Vorschläge des Modells.
 */
export function competitorsForMeasurement(
  confirmed: string[],
  suggested: string[],
): { names: string[]; source: "confirmed" | "suggested" | "none" } {
  if (confirmed.length > 0) return { names: confirmed, source: "confirmed" }
  if (suggested.length > 0) return { names: suggested, source: "suggested" }
  return { names: [], source: "none" }
}
