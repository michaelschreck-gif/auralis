/**
 * Täglicher Cron (vercel.json, "0 6 * * *").
 *
 * Holt alle fälligen Themen (get_due_topics) und startet je Thema einen Job
 * in einer eigenen Funktionsinstanz (/api/internal/run-job), damit Themen
 * parallel laufen und jeder Lauf die vollen 300 s hat. Schlägt der Start
 * fehl, läuft der Job direkt hier. Marken überspringt die bisherige Messung; sie
 * misst nur Tracking 2.0. Danach: Tracking 2.0 für Marken und Schattenmessung
 * (lib/halo/tracking-shadow.ts), montags der Wochenbrief per Mail,
 * dann Google-Messung je Person, wöchentlich.
 */

import { NextRequest, NextResponse } from "next/server"
import { createHaloServiceClient } from "@/lib/supabase/halo"
import { activeJobId, enqueueJob, executeJob } from "@/lib/halo/jobs"
import { isGoogleConfigured, personsDueForGoogle, runGoogleMeasurement } from "@/lib/halo/google"
import { isBriefDay } from "@/lib/halo/brief"
import { runWeeklyBriefs } from "@/lib/halo/brief-run"
import { currentShadowConfig, dueTrackingTopics } from "@/lib/halo/tracking-shadow"
import { internalTarget, type InternalTarget } from "@/lib/halo/internal-dispatch"

export const maxDuration = 300

export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const startedAt = Date.now()
  const service = createHaloServiceClient()
  const { data: topics, error } = await service.rpc("get_due_topics")
  if (error) {
    console.error("[cron] get_due_topics error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const origin = request.nextUrl.origin
  // Interne Aufrufe nicht an die geschützte Deployment-URL (lib/halo/internal-dispatch.ts).
  const target = internalTarget(origin, process.env)
  let dispatched = 0
  let skipped = 0
  const errors: { topicId: string; error: string }[] = []

  // Marken misst nur Tracking 2.0 (unten); get_due_topics liefert ihre Themen trotzdem mit.
  const duePersonIds = [...new Set((topics ?? []).map(t => t.person_id))]
  const { data: brandRows } = duePersonIds.length
    ? await service.from("persons").select("id").in("id", duePersonIds).eq("kind", "brand")
    : { data: [] as { id: string }[] }
  const brandIds = new Set((brandRows ?? []).map(b => b.id))
  const legacyTopics = (topics ?? []).filter(t => !brandIds.has(t.person_id))

  for (const topic of legacyTopics) {
    try {
      if (await activeJobId(service, topic.id)) {
        skipped++
        continue
      }
      const jobId = await enqueueJob(service, {
        personId: topic.person_id,
        topicId: topic.id,
        trigger: "scheduled",
        advanceNextRun: true,
      })

      let started = false
      try {
        const res = await fetch(`${target.origin}/api/internal/run-job`, {
          method: "POST",
          headers: target.headers,
          body: JSON.stringify({ jobId }),
          signal: AbortSignal.timeout(20_000),
        })
        started = res.status === 202
        if (!started) console.error(`[cron] run-job returned ${res.status} for ${topic.id}`)
      } catch (e) {
        console.error(`[cron] run-job dispatch failed for ${topic.id}:`, e)
      }
      if (!started) await executeJob(service, jobId)
      dispatched++
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error(`[cron] topic ${topic.id} failed:`, message)
      errors.push({ topicId: topic.id, error: message })
    }
  }

  const shadow = await dispatchTracking(service, target)
  console.log("[halo/tracking] dispatch:", JSON.stringify(shadow))

  // Wochenbrief montags; dienstags holt nach, was am Montag nicht ins Zeitbudget passte
  // (brief_sends verhindert doppelte Mails). ?brief=1 erzwingt ihn, z. B. zum Testen auf Staging.
  const now = new Date()
  const briefDue = isBriefDay(now) || isBriefDay(new Date(now.getTime() - 86_400_000))
  const brief = briefDue || request.nextUrl.searchParams.get("brief") === "1"
    ? await runWeeklyBriefs(service, { fallbackOrigin: origin, deadline: startedAt + BRIEF_BUDGET_MS })
    : null
  if (brief?.configured && brief.failed.length) console.error("[cron] brief failed:", JSON.stringify(brief.failed))

  const google = await runDueGoogle(service, startedAt)
  return NextResponse.json({ total: legacyTopics.length, dispatched, skipped, errors, shadow, brief, google })
}

/**
 * Halo Tracking 2.0: Marken immer, Personen im Schattenbetrieb (nur mit HALO_TRACKING_V2_SHADOW=1).
 * Je fälligem Thema eine eigene Funktionsinstanz. Schlägt der Start fehl, kommt das Thema am
 * nächsten Tag wieder dran – hier inline zu messen sprengt das Zeitbudget.
 */
async function dispatchTracking(service: ReturnType<typeof createHaloServiceClient>, target: InternalTarget) {
  const config = currentShadowConfig()
  const { brands, persons } = await dueTrackingTopics(service, config)
  const due = [...brands, ...persons]
  let started = 0
  for (const topicId of due) {
    try {
      const res = await fetch(`${target.origin}/api/internal/run-tracking`, {
        method: "POST",
        headers: target.headers,
        body: JSON.stringify({ topicId }),
        signal: AbortSignal.timeout(20_000),
      })
      if (res.status === 202) started++
      else console.error(`[cron] run-tracking returned ${res.status} for ${topicId}`)
    } catch (e) {
      console.error(`[cron] run-tracking dispatch failed for ${topicId}:`, e)
    }
  }
  return { enabled: config.enabled, brands: brands.length, due: due.length, started }
}

/** Zeitbudget für den Wochenbrief (ab Start des Laufs). */
const BRIEF_BUDGET_MS = 90_000

/** Zeitbudget für Google-Messungen in diesem Lauf (Funktion läuft bis 300 s). */
const GOOGLE_BUDGET_MS = 240_000
const GOOGLE_BATCH = 3

/**
 * Google wöchentlich je Person (personsDueForGoogle). Ein eigener Cron geht
 * auf Vercel Hobby nicht (max. 2), daher hier im Anschluss an die Themen.
 * Was nicht ins Zeitbudget passt, kommt am nächsten Tag dran.
 */
async function runDueGoogle(service: ReturnType<typeof createHaloServiceClient>, startedAt: number) {
  if (!isGoogleConfigured()) return { configured: false }
  const due = await personsDueForGoogle(service)
  let measured = 0
  const failed: { personId: string; error: string }[] = []
  for (let i = 0; i < due.length; i += GOOGLE_BATCH) {
    if (Date.now() - startedAt > GOOGLE_BUDGET_MS) break
    const batch = due.slice(i, i + GOOGLE_BATCH)
    const results = await Promise.all(batch.map(id => runGoogleMeasurement(service, id)))
    results.forEach((r, j) => {
      if (r.ok) measured++
      else failed.push({ personId: batch[j], error: r.error })
    })
  }
  if (failed.length) console.error("[cron] google failed:", JSON.stringify(failed))
  return { configured: true, due: due.length, measured, failed }
}
