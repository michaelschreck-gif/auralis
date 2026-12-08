/**
 * POST /api/internal/run-tracking — eine Schattenmessung nach neuer Methode
 * (Halo Tracking 2.0) in einer eigenen Funktionsinstanz (eigene 300 s).
 * Wird vom täglichen Cron je fälligem Thema aufgerufen. Antwortet sofort (202),
 * der Lauf geschieht in after(). Auth: Bearer CRON_SECRET.
 */

import { NextRequest, NextResponse, after } from "next/server"
import { createHaloServiceClient } from "@/lib/supabase/halo"
import { runShadowTracking } from "@/lib/halo/tracking-shadow"

export const maxDuration = 300

export async function POST(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const body = await request.json().catch(() => null) as { topicId?: string } | null
  if (!body?.topicId) {
    return NextResponse.json({ error: "topicId fehlt" }, { status: 400 })
  }
  const service = createHaloServiceClient()
  after(() => runShadowTracking(service, body.topicId!))
  return NextResponse.json({ accepted: true }, { status: 202 })
}
