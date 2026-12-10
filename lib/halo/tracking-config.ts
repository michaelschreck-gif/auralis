/**
 * Halo Tracking 2.0: Vorgaben je Tarif (Michael, 04.12.2026).
 * Grundlage: docs/tracking-2.0-konzept.md und Kostentest vom 04.12.2026.
 *
 * Alles, was sich später ändern soll (Prompt-Grenzen, Modelle, Suchen, Gewichte),
 * steht hier und nirgends sonst. Reine Daten und Funktionen, keine Datenbank,
 * keine Laufzeit-Importe (damit die Tests ohne Bundler laufen).
 */

import type { PlanType } from "../supabase/halo.types"

/** Modelle der neuen Messung. Die Google-KI-Übersicht kommt aus der bestehenden DataForSEO-Messung. */
export type TrackingModelId = "chatgpt" | "gemini" | "perplexity" | "claude" | "google-ai-overview"

export type TrackingTier = "check" | "plus"

export type TrackingModelRule = {
  id: TrackingModelId
  /** Nur die N wichtigsten Prompts (Rang im Prompt-Set) messen; null = alle. */
  topPrompts: number | null
}

export type TrackingPlan = {
  tier: TrackingTier
  /** Prompts je Thema (Check) – fest, Nutzer kann sie nicht ändern. */
  promptsPerTopic: number | null
  /** Prompts über alle Themen des Kontos (Halo Plus) – wählbar. */
  promptsTotal: number | null
  promptsEditable: boolean
  /** Reguläre Messung: einmal im Monat, alle Tarife. */
  rhythm: "monthly"
  /** Runden je Prompt und Modell. */
  rounds: number
  models: TrackingModelRule[]
  /** Manuelle Nachmessung (einmal im Monat), null = keine. */
  manual: { perMonth: number; topPrompts: number; models: TrackingModelId[] } | null
  /** Anteil des Google-Scores am Halo Score (0 = Google zählt nicht). */
  googleWeight: number
}

export const TRACKING_PLANS: Record<TrackingTier, TrackingPlan> = {
  check: {
    tier: "check",
    promptsPerTopic: 10,
    promptsTotal: null,
    promptsEditable: false,
    rhythm: "monthly",
    rounds: 1,
    models: [
      { id: "chatgpt", topPrompts: null },
      { id: "gemini", topPrompts: null },
      { id: "perplexity", topPrompts: null },
    ],
    manual: null,
    googleWeight: 0,
  },
  plus: {
    tier: "plus",
    promptsPerTopic: null,
    promptsTotal: 100,
    promptsEditable: true,
    rhythm: "monthly",
    rounds: 1,
    // Gemini und Claude nur auf den 50 wichtigsten Prompts, damit die reguläre Messung unter ~5 $ bleibt.
    models: [
      { id: "chatgpt", topPrompts: null },
      { id: "perplexity", topPrompts: null },
      { id: "gemini", topPrompts: 50 },
      { id: "claude", topPrompts: 50 },
      { id: "google-ai-overview", topPrompts: null },
    ],
    manual: { perMonth: 1, topPrompts: 20, models: ["chatgpt", "gemini", "perplexity"] },
    googleWeight: 0.2,
  },
}

/**
 * Tarif → Messplan. Pro und Team/Agentur messen bis zu einer eigenen Regel wie Halo Plus
 * (Konzept: Teams „nach Angebot“).
 */
export function trackingPlanFor(plan: PlanType | null | undefined): TrackingPlan {
  return (plan ?? "free") === "free" ? TRACKING_PLANS.check : TRACKING_PLANS.plus
}

/** Modelle, die einen Prompt mit diesem Rang (1 = wichtigster) messen. */
export function modelsForPrompt(plan: TrackingPlan, rank: number): TrackingModelId[] {
  return plan.models.filter(m => m.topPrompts === null || rank <= m.topPrompts).map(m => m.id)
}

/** Einstellungen der Websuche je Modell. */
export const SEARCH_SETTINGS = {
  chatgpt: { model: "gpt-6-luna" },
  gemini: {
    model: "gemini-3.5-flash-lite",
    // Gemini hat keinen Parameter für die Zahl der Suchanfragen; jede kostet 0,014 $.
    extraInstruction: "Use at most one web search query.",
  },
  perplexity: { model: "perplexity/sonar" },
  claude: { model: "claude-haiku-5-5", maxSearches: 1 },
} as const

/** Günstiges Modell für Prompt-Vorschläge und Sentiment-Bewertung (ohne Websuche). */
export const HELPER_MODEL = "claude-haiku-5-5"

/** Gleichzeitige Modellaufrufe je Messung (Antwortzeit gegen Rate-Limits der Anbieter). */
export const MEASURE_CONCURRENCY = 8

/** Abstand der regulären Messung in Tagen („monatlich“), mit etwas Spielraum für den Cron. */
export const REGULAR_INTERVAL_DAYS = 28

/** Halo Score: Gewichte der drei Kennzahlen (Summe 1). */
export const SCORE_WEIGHTS = { mentions: 0.5, citations: 0.3, sentiment: 0.2 } as const

/** Marken: höchstens so viele Themen je täglichem Cron-Lauf (Rest am Folgetag). */
export const BRAND_MAX_PER_DAY = 20
