/**
 * Halo Tracking 2.0, Oberfläche (Etappe 2): bereitet gespeicherte Messungen für Score-,
 * Prompts- und Quellen-Seite auf. Reine Funktionen ohne Laufzeit-Importe (Tests ohne Bundler).
 */

import type { SourceKind } from "./tracking-score"

export const MODEL_LABELS: Record<string, string> = {
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  perplexity: "Perplexity",
  claude: "Claude",
}
export const MODEL_ORDER = ["chatgpt", "gemini", "perplexity", "claude"]

export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  wikipedia: "Wikipedia",
  reddit: "Reddit",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  social: "Soziale Netzwerke",
  review: "Bewertungsportale",
  competitor: "Wettbewerber",
  other: "Websites und Fachmedien",
}

// ─── Score ───────────────────────────────────────────────────────────────────

export type MeasurementScores = {
  id: string
  topicId: string
  trigger: string
  createdAt: string
  mentions: number | null
  citations: number | null
  sentiment: number | null
  ai: number | null
  google: number | null
  halo: number | null
}

export type PersonScores = {
  halo: number | null
  ai: number | null
  mentions: number | null
  citations: number | null
  sentiment: number | null
  google: number | null
  measuredAt: string | null
  /** Jüngste Messung je Thema (Grundlage der Werte oben). */
  latest: MeasurementScores[]
}

const mean = (values: (number | null)[]): number | null => {
  const v = values.filter((x): x is number => x !== null)
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null
}

/** Jüngste Messung je aktivem Thema, Werte der Person als Mittel über die Themen. */
export function personScores(rows: MeasurementScores[], activeTopicIds: string[]): PersonScores {
  const latestByTopic = new Map<string, MeasurementScores>()
  for (const r of rows) {
    if (!activeTopicIds.includes(r.topicId)) continue
    const prev = latestByTopic.get(r.topicId)
    if (!prev || r.createdAt > prev.createdAt) latestByTopic.set(r.topicId, r)
  }
  const latest = [...latestByTopic.values()]
  return {
    halo: mean(latest.map(m => m.halo)),
    ai: mean(latest.map(m => m.ai)),
    mentions: mean(latest.map(m => m.mentions)),
    citations: mean(latest.map(m => m.citations)),
    sentiment: mean(latest.map(m => m.sentiment)),
    google: mean(latest.map(m => m.google)),
    measuredAt: latest.reduce<string | null>((a, m) => (a === null || m.createdAt > a ? m.createdAt : a), null),
    latest,
  }
}

// ─── Prompts ─────────────────────────────────────────────────────────────────

export type ViewAnswer = {
  id: string
  promptId: string | null
  provider: string
  mentioned: boolean
  position: number | null
  sentiment: "positive" | "neutral" | "negative" | null
  error: string | null
  ownCited: boolean
}

export type PromptCell = { provider: string; answer: ViewAnswer | null }

/** Je Prompt eine Zelle je Modell (in fester Reihenfolge), leer = nicht gemessen. */
export function promptCells(promptId: string, answers: ViewAnswer[], providers: string[]): PromptCell[] {
  const own = answers.filter(a => a.promptId === promptId)
  return providers.map(p => ({ provider: p, answer: own.find(a => a.provider === p) ?? null }))
}

/** Modelle, die in den Antworten vorkommen, in fester Reihenfolge. */
export function providersIn(answers: { provider: string }[]): string[] {
  const seen = new Set(answers.map(a => a.provider))
  return [...MODEL_ORDER.filter(p => seen.has(p)), ...[...seen].filter(p => !MODEL_ORDER.includes(p)).sort()]
}

/** Halo Plus: ausgewählte Prompts im Konto gegen das Kontingent. */
export function promptQuota(selectedCount: number, total: number | null): { used: number; total: number | null; free: number | null } {
  return { used: selectedCount, total, free: total === null ? null : Math.max(0, total - selectedCount) }
}

// ─── Quellen ─────────────────────────────────────────────────────────────────

export type CitedSource = { url: string; title: string | null; domain: string; own: boolean }

export type SourceRow = {
  domain: string
  own: boolean
  kind: SourceKind
  /** Antworten, die diese Domain zitieren. */
  answers: number
  /** Beispiel-URLs (höchstens drei). */
  urls: string[]
}

/** Liest cited_sources (jsonb) robust ein. */
export function readSources(raw: unknown): CitedSource[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(s => {
    if (!s || typeof s !== "object") return []
    const o = s as Record<string, unknown>
    if (typeof o.url !== "string" || typeof o.domain !== "string") return []
    return [{ url: o.url, title: typeof o.title === "string" ? o.title : null, domain: o.domain, own: o.own === true }]
  })
}

/** Zitierte Domains über alle Antworten, je Antwort höchstens einmal gezählt; häufigste zuerst. */
export function sourceTable(answers: CitedSource[][], kindOf: (domain: string) => SourceKind): SourceRow[] {
  const rows = new Map<string, SourceRow>()
  for (const sources of answers) {
    const seen = new Set<string>()
    for (const s of sources) {
      const domain = s.domain.replace(/^www\./, "").toLowerCase()
      let row = rows.get(domain)
      if (!row) {
        row = { domain, own: false, kind: kindOf(domain), answers: 0, urls: [] }
        rows.set(domain, row)
      }
      row.own ||= s.own
      if (row.urls.length < 3 && !row.urls.includes(s.url)) row.urls.push(s.url)
      if (!seen.has(domain)) {
        row.answers++
        seen.add(domain)
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain))
}

/** Fremde Quellen nach Art gruppiert, Gruppen nach Zahl der Antworten. */
export function groupByKind(rows: SourceRow[]): { kind: SourceKind; answers: number; rows: SourceRow[] }[] {
  const groups = new Map<SourceKind, SourceRow[]>()
  for (const r of rows.filter(r => !r.own)) groups.set(r.kind, [...(groups.get(r.kind) ?? []), r])
  return [...groups.entries()]
    .map(([kind, list]) => ({ kind, answers: list.reduce((a, r) => a + r.answers, 0), rows: list }))
    .sort((a, b) => b.answers - a.answers)
}
