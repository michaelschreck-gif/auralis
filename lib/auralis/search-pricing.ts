// lib/auralis/search-pricing.ts
// Preise der Modelle mit Websuche (Halo Tracking 2.0), für die Kosten je Antwort.
//
// Stand 2026-12-01, aus den offiziellen Preisseiten:
//   OpenAI      developers.openai.com/api/docs/pricing  (Web-Search-Tool $10 / 1.000 Aufrufe,
//               Suchinhalt als Eingabe-Tokens zum Modellpreis)
//   Gemini      aistudio.google.com/docs/pricing  (Grounding Gemini 3+: 5.000 Anfragen/Monat
//               frei, danach $14 / 1.000; hier ohne Freikontingent gerechnet)
//   Perplexity  docs.perplexity.ai/docs/agent-api/models  (web_search $2,50 / 1.000; die API
//               meldet die Kosten zusätzlich selbst in usage.cost.total_cost)
//   Anthropic   platform.claude.com/docs/en/about-claude/pricing  (Websuche $10 / 1.000)
// Bei Preisänderungen nur hier anpassen.
// Reine Funktionen, keine Imports.

export type SearchModelPrice = {
  /** USD je 1 Mio. Eingabe-Tokens (inkl. Suchinhalt, soweit der Anbieter ihn so abrechnet). */
  inputPerM: number
  /** USD je 1 Mio. Ausgabe-Tokens (inkl. Denk-Tokens). */
  outputPerM: number
  /** USD je ausgeführter Suche. */
  perSearch: number
}

export const SEARCH_MODEL_PRICES: Record<string, SearchModelPrice> = {
  "gpt-6-luna":            { inputPerM: 0.10, outputPerM: 0.50, perSearch: 0.010 },
  "gpt-5.6-luna":          { inputPerM: 0.20, outputPerM: 1.20, perSearch: 0.010 },
  "gpt-5-mini":            { inputPerM: 0.25, outputPerM: 2.00, perSearch: 0.010 },
  "gemini-3.5-flash-lite": { inputPerM: 0.30, outputPerM: 2.50, perSearch: 0.014 },
  // Steigt am 01.01.2027 auf $1,50 / $7,50.
  "gemini-3.8-flash":      { inputPerM: 0.75, outputPerM: 3.75, perSearch: 0.014 },
  "perplexity/sonar":      { inputPerM: 0.25, outputPerM: 2.50, perSearch: 0.0025 },
  "claude-haiku-5-5":      { inputPerM: 0.10, outputPerM: 0.50, perSearch: 0.010 },
}

export type SearchUsage = { input: number; output: number }

/**
 * Kosten einer Antwort in USD. Unbekanntes Modell → null (statt einer
 * falschen 0). Meldet der Anbieter die Kosten selbst, zählen diese.
 */
export function searchCostUsd(
  model: string,
  usage: SearchUsage,
  searches: number,
  reportedCostUsd?: number | null,
): number | null {
  if (typeof reportedCostUsd === "number" && Number.isFinite(reportedCostUsd)) return reportedCostUsd
  const p = SEARCH_MODEL_PRICES[model]
  if (!p) return null
  return (usage.input * p.inputPerM + usage.output * p.outputPerM) / 1_000_000 + searches * p.perSearch
}
