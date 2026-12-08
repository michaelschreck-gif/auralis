/**
 * Halo Tracking 2.0, Schattenbetrieb: die neue Messung läuft einmal im Monat je Thema
 * neben der bisherigen mit; Nutzer sehen weiter den alten Score (Konzept, „Etappen“).
 *
 * Der tägliche Cron (app/api/cron/run-scheduled-checks) holt die fälligen Themen und
 * startet je Thema /api/internal/run-tracking in einer eigenen Funktionsinstanz.
 * Gesteuert über HALO_TRACKING_V2_SHADOW* (lib/halo/tracking-schedule.ts).
 */

import type { HaloClient } from "../supabase/halo"
import { REGULAR_INTERVAL_DAYS } from "./tracking-config"
import { runTrackingMeasurement, type TrackingResult } from "./tracking-measure"
import { shadowAllowsAccount, shadowConfig, type ShadowConfig } from "./tracking-schedule"

const DAY_MS = 24 * 60 * 60 * 1000
/** Messung nach alter Methode, die als Gegenstück gilt: höchstens so alt. */
const LEGACY_MATCH_DAYS = 7

export function currentShadowConfig(): ShadowConfig {
  return shadowConfig(process.env)
}

/** Aktive Themen freigegebener Konten ohne reguläre neue Messung im Intervall, älteste Themen zuerst. */
export async function dueShadowTopics(db: HaloClient, config: ShadowConfig, now = new Date()): Promise<string[]> {
  if (!config.enabled) return []
  const { data: topics, error } = await db
    .from("topics")
    .select("id, person_id, created_at")
    .eq("is_active", true)
    .eq("paused_by_plan", false)
    .order("created_at", { ascending: true })
  if (error) console.error("[halo/tracking] due topics failed:", error.message)
  if (error || !topics?.length) return []

  const personIds = [...new Set(topics.map(t => t.person_id))]
  const { data: persons } = await db.from("persons").select("id, account_id").in("id", personIds)
  const accountOf = new Map((persons ?? []).map(p => [p.id, p.account_id]))

  const since = new Date(now.getTime() - REGULAR_INTERVAL_DAYS * DAY_MS).toISOString()
  const { data: recent } = await db
    .from("tracking_measurements")
    .select("topic_id")
    .eq("trigger", "scheduled")
    .gte("created_at", since)
  const measured = new Set((recent ?? []).map(r => r.topic_id))

  return topics
    .filter(t => !measured.has(t.id))
    .filter(t => {
      const account = accountOf.get(t.person_id)
      return !!account && shadowAllowsAccount(config, account)
    })
    .slice(0, config.maxPerDay)
    .map(t => t.id)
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
