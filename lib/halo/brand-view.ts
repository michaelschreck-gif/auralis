/**
 * Halo für Marken, Etappe M2: Kennzahlen der Score-Seite einer Marke.
 * Share of Voice über alle aktiven Themen, Ambassadors, offene Wettbewerber-Vorschläge
 * und regelbasierte nächste Schritte. Reine Funktionen, keine Datenbank.
 */

import { findNameIndex } from "./subject-names"

export type SovAnswer = { error: string | null; branded: boolean; mentioned: boolean; competitors_mentioned: string[] }

export type ShareOfVoice = {
  /** Eigene Nennungen / (eigene + Wettbewerber-Nennungen) in %, null ohne Nennungen. */
  share: number | null
  own: number
  /** Antworten auf Prompts ohne Markennamen. */
  answers: number
  competitors: { name: string; mentions: number; share: number }[]
}

/**
 * Share of Voice wie in der Messung (lib/halo/tracking-score.ts → topicExtras), aber über die
 * jüngsten Messungen aller Themen zusammen: nur Prompts ohne Namen, nur Antworten ohne Fehler.
 */
export function shareOfVoice(answers: SovAnswer[], confirmed: string[] = []): ShareOfVoice {
  const open = answers.filter(a => !a.error && !a.branded)
  const counts = new Map<string, number>()
  for (const name of confirmed) counts.set(name, 0)
  for (const a of open) for (const c of a.competitors_mentioned) counts.set(c, (counts.get(c) ?? 0) + 1)
  const own = open.filter(a => a.mentioned).length
  const total = own + [...counts.values()].reduce((x, y) => x + y, 0)
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
  return {
    share: total > 0 ? pct(own) : null,
    own,
    answers: open.length,
    competitors: [...counts.entries()]
      .map(([name, mentions]) => ({ name, mentions, share: pct(mentions) }))
      .sort((a, b) => b.mentions - a.mentions || a.name.localeCompare(b.name)),
  }
}

export type AmbassadorStats = {
  /** Antworten zu den Themen der Person (ohne Fehler) */
  answers: number
  /** davon nennen die Person */
  personMentioned: number
  /** davon nennen Person und Marke zusammen */
  together: number
}

/**
 * Wie oft nennt die KI eine Person (Ambassador) zusammen mit ihrer Marke? Grundlage sind die
 * Antworten der jüngsten Messung der Person; `brandNames` = Markenname, Schreibweisen, Domain.
 */
export function ambassadorStats(answers: { text: string | null; mentioned: boolean; error: string | null }[], brandNames: string[]): AmbassadorStats {
  const ok = answers.filter(a => !a.error)
  const mentioned = ok.filter(a => a.mentioned)
  return {
    answers: ok.length,
    personMentioned: mentioned.length,
    together: mentioned.filter(a => findNameIndex(a.text ?? "", brandNames) !== -1).length,
  }
}

/** Vorschläge aus den jüngsten Messungen, die noch nicht bestätigt sind (Reihenfolge bleibt). */
export function openSuggestions(extras: unknown[], confirmed: string[]): string[] {
  const taken = new Set(confirmed.map(c => c.toLowerCase()))
  const out: string[] = []
  for (const e of extras) {
    const list = (e as { suggestedCompetitors?: unknown } | null)?.suggestedCompetitors
    if (!Array.isArray(list)) continue
    for (const n of list) {
      if (typeof n !== "string" || !n.trim()) continue
      const key = n.trim().toLowerCase()
      if (taken.has(key)) continue
      taken.add(key)
      out.push(n.trim())
    }
  }
  return out
}

export type BrandStepKey = "competitors" | "mentions" | "citations" | "own_sources" | "reviews" | "sentiment" | "share"

/**
 * Nächste Schritte für eine Marke aus den Kennzahlen der jüngsten Messung, wichtigste zuerst,
 * höchstens drei. Texte je Sprache in lib/i18n/brands.ts.
 */
export function brandNextSteps(input: {
  mentions: number | null
  citations: number | null
  sentiment: number | null
  share: number | null
  confirmedCompetitors: number
  ownSourcesConfigured: boolean
  reviewSourcesCited: boolean
}): BrandStepKey[] {
  const steps: BrandStepKey[] = []
  if (input.confirmedCompetitors === 0) steps.push("competitors")
  if (!input.ownSourcesConfigured) steps.push("own_sources")
  if (input.mentions !== null && input.mentions < 40) steps.push("mentions")
  if (input.citations !== null && input.citations < 40) steps.push("citations")
  if (!input.reviewSourcesCited) steps.push("reviews")
  if (input.share !== null && input.share < 25) steps.push("share")
  if (input.sentiment !== null && input.sentiment < 60) steps.push("sentiment")
  return steps.slice(0, 3)
}

/** Liegt `iso` weniger als `minutes` zurück? (z. B. „erste Messung läuft gerade“) */
export function isRecent(iso: string, minutes: number, now = Date.now()): boolean {
  return now - Date.parse(iso) < minutes * 60 * 1000
}
