/**
 * Eine Messung für ein Thema einer Person (Schema halo_v2).
 *
 * Nutzt den Messkern measureTarget() aus lib/auralis/runner.ts und speichert
 * das Ergebnis in measurements + measurement_answers. Wird von Jobs
 * (lib/halo/jobs.ts) aufgerufen – Cron und „Neu messen“.
 */

import { MARKETS } from "../auralis/markets"
import { calcNextRunAt, measureTarget, type MeasureProgressEvent } from "../auralis/runner"
import type { HaloClient } from "../supabase/halo"
import type { Json, SentimentType, TriggerType } from "../supabase/halo.types"
import { companyMentionStats } from "./company"
import { measurementProviders } from "./config"
import { planOfAccount } from "./plan-db"
import { measurementPlanFor, pickProviders } from "./plans"
import { pillarsFromReport } from "./score"
import { isBrand, subjectDisplayName } from "./subject-names"

/** Marken misst nur Tracking 2.0 (lib/halo/tracking-measure.ts); die bisherige Messung lehnt sie ab. */
export const BRAND_LEGACY_ERROR = "Marken werden nur mit Tracking 2.0 gemessen."

export type MeasurementResult = {
  measurementId: string
  aiScore: number
  perceptionScore: number | null
  modelsOk: number
  modelsTotal: number
}

export async function runMeasurement(
  topicId: string,
  db: HaloClient,
  options: { trigger: TriggerType; advanceNextRunAt: boolean; onProgress?: (e: MeasureProgressEvent) => void },
): Promise<MeasurementResult> {
  const { data: topic, error: topicError } = await db.from("topics").select("*").eq("id", topicId).single()
  if (topicError || !topic) throw new Error(`Thema ${topicId} nicht gefunden: ${topicError?.message ?? "unbekannt"}`)

  const { data: person, error: personError } = await db.from("persons").select("*").eq("id", topic.person_id).single()
  if (personError || !person) throw new Error(`Person ${topic.person_id} nicht gefunden: ${personError?.message ?? "unbekannt"}`)
  if (isBrand(person)) throw new Error(BRAND_LEGACY_ERROR)

  // Messtiefe nach Tarif: kostenloser Check schlank, bezahlte Tarife voll (lib/halo/plans.ts).
  const setup = measurementPlanFor(await planOfAccount(db, person.account_id))
  const providers = pickProviders(measurementProviders(), setup.providerIds)
  if (providers.length === 0) throw new Error("Kein KI-Modell konfiguriert (mindestens ANTHROPIC_API_KEY setzen).")

  const targetName = subjectDisplayName(person)
  const result = await measureTarget({
    targetName,
    topics: [topic.name],
    markets: [MARKETS[person.market]],
    measurement: { depth: setup.depth, rounds: setup.rounds },
    providers,
    background: true,
    seedBase: topic.id,
    logLabel: `topic ${topic.id}`,
    onProgress: options.onProgress,
  })

  const { ai, perception } = pillarsFromReport(result.aggregateReport)
  const modelsOk = result.successfulProviders.length

  // Unternehmen in den Antworten (Corporate Ambassadors), nur wenn eins hinterlegt ist.
  const companyMentions = person.company
    ? companyMentionStats(
        result.providerOutcomes.flatMap(o => o.queryResults.map(r => ({ text: r.rawResponse, personMentioned: r.signal.mentioned }))),
        person.company,
      )
    : null

  const { data: saved, error: saveError } = await db
    .from("measurements")
    .insert({
      person_id: person.id,
      topic_id: topic.id,
      trigger: options.trigger,
      ai_score: ai,
      perception_score: perception,
      sentiment: result.sentiment,
      models_ok: modelsOk,
      models_total: providers.length,
      stability: (result.finalRawData.stability ?? null) as unknown as Json,
      summary: `KI-Sichtbarkeit ${ai}/100 über ${modelsOk} von ${providers.length} Modellen, genannt in ${result.aggregateReport.mentionRate}% der Antworten.`,
      raw: (companyMentions ? { ...result.finalRawData, companyMentions } : result.finalRawData) as unknown as Json,
    })
    .select("id")
    .single()
  if (saveError || !saved) throw new Error(`Messung konnte nicht gespeichert werden: ${saveError?.message ?? "unbekannt"}`)

  const answers = result.providerOutcomes.flatMap(o =>
    o.queryResults.map(r => ({
      measurement_id: saved.id,
      person_id: person.id,
      model: o.provider.modelTag,
      query_type: r.queryType,
      prompt: r.prompt,
      response: r.rawResponse,
      mentioned: r.signal.mentioned,
      position: r.signal.position,
      sentiment: r.signal.sentiment === "not_mentioned" ? null : (r.signal.sentiment as SentimentType),
      input_tokens: r.usage?.input ?? null,
      output_tokens: r.usage?.output ?? null,
      tokens_used: r.usage ? r.usage.input + r.usage.output : null,
    })),
  )
  if (answers.length > 0) {
    const { error } = await db.from("measurement_answers").insert(answers)
    if (error) console.error("[halo/measure] measurement_answers insert failed:", error.message)
  }

  await db
    .from("topics")
    .update({
      last_run_at: new Date().toISOString(),
      ...(options.advanceNextRunAt ? { next_run_at: calcNextRunAt(topic.frequency) } : {}),
    })
    .eq("id", topic.id)

  return { measurementId: saved.id, aiScore: ai, perceptionScore: perception, modelsOk, modelsTotal: providers.length }
}
