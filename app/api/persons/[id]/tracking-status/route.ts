/**
 * GET /api/persons/[id]/tracking-status — liegt schon eine Messung nach neuer Methode vor?
 * Für die Fortschrittsanzeige des Marken-Assistenten (Halo für Marken, Etappe M2).
 * Mit der Sitzung des Nutzers gelesen: RLS liefert nur erlaubte Messgegenstände.
 */

import { NextResponse } from "next/server"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { brandMeasured } from "@/lib/halo/brand-db"

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 })

  const { data: person } = await db.from("persons").select("id").eq("id", id).maybeSingle()
  if (!person) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 })

  return NextResponse.json(await brandMeasured(db, id), { headers: { "Cache-Control": "no-store" } })
}
