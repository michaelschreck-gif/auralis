/**
 * Halo Tracking 2.0: Ton einer KI-Antwort über eine Person, bewertet von einem
 * günstigen Modell mit festem Prüfschema (Konzept: „Sentiment“). Die Wortliste
 * aus lib/auralis/analyzer.ts bleibt Ersatz, falls das Modell ausfällt.
 *
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

export type JudgedSentiment = { sentiment: "positive" | "neutral" | "negative"; reason: string }

/** Längere Antworten werden gekürzt: die Bewertung braucht die Stellen über die Person, nicht alles. */
export const SENTIMENT_MAX_CHARS = 6000

export function buildSentimentRequest(personName: string, answer: string): { system: string; user: string } {
  const system = [
    "You rate how an AI answer portrays one specific person. Use this fixed rubric:",
    "- positive: the person is recommended, praised, described as leading, credible or notable.",
    "- neutral: the person is only listed, described factually, or mentioned without judgement.",
    "- negative: the person is criticised, described as controversial, outdated, unreliable or linked to a scandal.",
    "Judge only statements about this person, not about the topic or other people.",
    'Reply with JSON only: {"sentiment": "positive" | "neutral" | "negative", "reason": "<one short sentence in the language of the answer>"}',
  ].join("\n")
  const text = answer.length > SENTIMENT_MAX_CHARS ? `${answer.slice(0, SENTIMENT_MAX_CHARS)} …` : answer
  return { system, user: `Person: ${personName}\n\nAnswer:\n"""\n${text}\n"""` }
}

export function parseSentiment(raw: string): JudgedSentiment | null {
  const start = raw.indexOf("{")
  const end = raw.lastIndexOf("}")
  if (start === -1 || end <= start) return null
  try {
    const data = JSON.parse(raw.slice(start, end + 1)) as { sentiment?: unknown; reason?: unknown }
    const s = data.sentiment
    if (s !== "positive" && s !== "neutral" && s !== "negative") return null
    const reason = typeof data.reason === "string" ? data.reason.replace(/\s+/g, " ").trim().slice(0, 300) : ""
    return { sentiment: s, reason }
  } catch {
    return null
  }
}
