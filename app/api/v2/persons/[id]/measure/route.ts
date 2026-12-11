/**
 * POST /api/v2/persons/{id}/measure — neue Messung aller aktiven Themen starten.
 * Antwortet sofort (202) mit Job-IDs; Fortschritt über GET /api/v2/jobs/{id}.
 */

import { NextResponse, after } from "next/server"
import { apiError, authenticate, personOf } from "@/lib/halo/api"
import { activeJobId, enqueueJob, executeJob } from "@/lib/halo/jobs"
import { BRAND_LEGACY_ERROR } from "@/lib/halo/measure"
import { checkManualMeasure } from "@/lib/halo/plan-db"

export const dynamic = "force-dynamic"
export const maxDuration = 300

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(req)
  if (!auth.ok) return auth.response
  const p = await personOf(auth.ctx, (await ctx.params).id)
  if (!p.ok) return p.response
  const { db } = auth.ctx
  // Halo für Marken: Marken messen nur nach Tracking 2.0, monatlich automatisch.
  if (p.person.kind === "brand") return apiError(BRAND_LEGACY_ERROR, "BRAND_TRACKING_ONLY", 409)

  const { data: topics } = await db.from("topics").select("id").eq("person_id", p.person.id).eq("is_active", true)
  if (!topics || topics.length === 0) return apiError("Die Person hat keine aktiven Themen.", "NO_TOPICS", 400)
  const allowed = await checkManualMeasure(db, p.person.id)
  if (!allowed.ok) return apiError(allowed.error, "PLAN_LIMIT", 402)

  const jobs: { topic_id: string; job_id: string; already_running: boolean }[] = []
  for (const t of topics) {
    const running = await activeJobId(db, t.id)
    if (running) {
      jobs.push({ topic_id: t.id, job_id: running, already_running: true })
      continue
    }
    const jobId = await enqueueJob(db, { personId: p.person.id, topicId: t.id, trigger: "manual", advanceNextRun: false })
    after(() => executeJob(db, jobId))
    jobs.push({ topic_id: t.id, job_id: jobId, already_running: false })
  }
  return NextResponse.json({ jobs }, { status: 202 })
}
