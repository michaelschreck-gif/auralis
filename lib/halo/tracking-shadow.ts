/**
 * Halo Tracking 2.0, Schattenbetrieb: die neue Messung läuft einmal im Monat je Thema
 * neben der bisherigen mit; Nutzer sehen weiter den alten Score (Konzept, „Etappen“).
 *
 * Der tägliche Cron (app/api/cron/run-scheduled-checks) holt die fälligen Themen und
 * startet je Thema /api/internal/run-tracking in einer eigenen Funktionsinstanz.
 * Gesteuert über HALO_TRACKING_V2_SHADOW* (lib/halo/tracking-schedule.ts).
 *
 * Halo für Marken: Marken haben keine bisherige Messung und werden deshalb unabhängig vom
 * Schattenschalter regulär nach neuer Methode gemessen, monatlich (dueTrackingTopics).
 */

import type { HaloClient } from "../supabase/halo"
import { BRAND_MAX_PER_DAY, REGULAR_INTERVAL_DAYS } from "./tracking-config"
import { runTrackingMeasurement, type TrackingResult } from "./tracking-measure"
import { pickDueTrackingTopics, shadowConfig, type ShadowConfig } from "./tracking-schedule"

const DAY_MS = 24 * 60 * 60 * 1000
/** Messung nach alter Methode, die als Gegenstück gilt: höchstens so alt. */
const LEGACY_MATCH_DAYS = 7

export function currentShadowConfig(): ShadowConfig {
  return shadowConfig(process.env)
}

/**
 * Aktive Themen ohne reguläre neue Messung im Intervall: Marken immer, Personen nur im
 * Schattenbetrieb freigegebener Konten (lib/halo/tracking-schedule.ts, pickDueTrackingTopics).
 */
export async function dueTrackingTopics(
  db: HaloClient,
  config: ShadowConfig,
  now = new Date(),
): Promise<{ brands: string[]; persons: string[] }> {
  const none = { brands: [], persons: [] }
  const { data: topics, error } = await db
    .from("topics")
    .select("id, person_id, created_at")
    .eq("is_active", true)
    .eq("paused_by_plan", false)
    .order("created_at", { ascending: true })
  if (error) console.error("[halo/tracking] due topics failed:", error.message)
  if (error || !topics?.length) return none

  const personIds = [...new Set(topics.map(t => t.person_id))]
  const { data: persons, error: personsError } = await db.from("persons").select("id, account_id, kind").in("id", personIds)
  if (personsError) console.error("[halo/tracking] due persons failed:", personsError.message)
  const subjects = new Map((persons ?? []).map(p => [p.id, { accountId: p.account_id, kind: p.kind }]))

  const since = new Date(now.getTime() - REGULAR_INTERVAL_DAYS * DAY_MS).toISOString()
  const { data: recent } = await db
    .from("tracking_measurements")
    .select("topic_id")
    .eq("trigger", "scheduled")
    .gte("created_at", since)
  const measured = new Set((recent ?? []).map(r => r.topic_id))

  return pickDueTrackingTopics({ topics, subjects, measured, shadow: config, brandMaxPerDay: BRAND_MAX_PER_DAY })
}

/** Eine Schattenmessung; verknüpft sie mit der jüngsten Messung nach alter Methode. Wirft nie. */
export async function runShadowTracking(db: HaloClient, topicId: string): Promise<TrackingResult | null> {
  try {
    const since = new Date(Date.now() - LEGACY_MATCH_DAYS * DAY_MS).toISOString()
    const { data: legacy } = await db
      .from("measurements")
      .select("id")
      .eq("topic_id", topicId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    const result = await runTrackingMeasurement(db, topicId, { trigger: "scheduled", legacyMeasurementId: legacy?.id ?? null })
    console.log(
      `[halo/tracking] shadow ${topicId}: score ${result.haloScore ?? "–"}, ${result.answersOk}/${result.answersTotal} Antworten, $${result.costUsd.toFixed(4)}`,
    )
    return result
  } catch (e) {
    console.error("[halo/tracking] shadow failed:", topicId, e instanceof Error ? e.message : String(e))
    return null
  }
}
