"use server"

/**
 * Halo Tracking 2.0: Prompts bearbeiten (nur Halo Plus) und Nachmessung starten.
 *
 * Nutzer dürfen Prompts per RLS nur lesen (Migration 20261204120000_tracking_v2.sql).
 * Deshalb prüft jede Aktion zuerst mit der Sitzung des Nutzers den Zugriff auf die Person
 * und den Tarif und schreibt dann mit dem Service-Client. Keine Auth-Funktionen, die
 * Cookies schreiben.
 *
 * Ein geänderter oder verschobener Prompt wird archiviert und neu angelegt, damit seine
 * Zeitreihe neu beginnt (Konzept, „Prompt-Set“).
 */

import { after } from "next/server"
import { revalidatePath } from "next/cache"
import { createHaloServerClient, createHaloServiceClient } from "@/lib/supabase/halo"
import { subjectDisplayName } from "@/lib/halo/subject-names"
import { mentionsName } from "@/lib/halo/prompt-set"
import { loadTrackingOverview, trackingUi } from "@/lib/halo/tracking-load"
import { runTrackingMeasurement } from "@/lib/halo/tracking-measure"
import type { TrackingPlan } from "@/lib/halo/tracking-config"

export type ActionResult = { ok: true } | { ok: false; error: string }

const MIN_PROMPT = 3
const MAX_PROMPT = 500
const MAX_RANK = 100

type Ctx = {
  personId: string
  personName: string
  plan: TrackingPlan
  service: ReturnType<typeof createHaloServiceClient>
}

/** Sitzung, Zugriff (RLS), neue Oberfläche an und Tarif mit bearbeitbaren Prompts. */
async function editContext(personId: string): Promise<Ctx | { error: string }> {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: "Bitte melde dich erneut an." }
  const { data: person } = await db.from("persons").select("id, first_name, last_name, kind, brand_name").eq("id", personId).maybeSingle()
  if (!person) return { error: "Kein Zugriff auf diese Person." }
  const ui = await trackingUi(db, personId)
  if (!ui.enabled) return { error: "Diese Funktion ist noch nicht freigeschaltet." }
  return { personId, personName: subjectDisplayName(person), plan: ui.plan, service: createHaloServiceClient() }
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim()
}

function checkText(text: string): string | null {
  if (text.length < MIN_PROMPT) return "Bitte gib einen Prompt ein."
  if (text.length > MAX_PROMPT) return `Höchstens ${MAX_PROMPT} Zeichen.`
  return null
}

async function editable(personId: string): Promise<Ctx | { error: string }> {
  const ctx = await editContext(personId)
  if ("error" in ctx) return ctx
  if (!ctx.plan.promptsEditable) return { error: "Prompts bearbeiten gibt es mit Halo Plus – buchbar unter Konto." }
  return ctx
}

async function loadPrompt(ctx: Ctx, promptId: string) {
  const { data } = await ctx.service
    .from("prompts")
    .select("*")
    .eq("id", promptId)
    .eq("person_id", ctx.personId)
    .is("archived_at", null)
    .maybeSingle()
  return data
}

async function selectedCount(ctx: Ctx): Promise<number> {
  const { count } = await ctx.service
    .from("prompts")
    .select("id", { count: "exact", head: true })
    .eq("person_id", ctx.personId)
    .eq("selected", true)
    .is("archived_at", null)
  return count ?? 0
}

function quotaError(ctx: Ctx): string {
  return `Alle ${ctx.plan.promptsTotal} Prompts sind vergeben. Nimm erst einen anderen heraus.`
}

/** Nächster freier Rang am Ende des Themas; null = Thema voll. */
async function nextRank(ctx: Ctx, topicId: string): Promise<number | null> {
  const { data } = await ctx.service
    .from("prompts")
    .select("rank")
    .eq("topic_id", topicId)
    .is("archived_at", null)
    .order("rank", { ascending: false })
    .limit(1)
  const rank = (data?.[0]?.rank ?? 0) + 1
  return rank > MAX_RANK ? null : rank
}

async function topicOfPerson(ctx: Ctx, topicId: string): Promise<boolean> {
  const { data } = await ctx.service.from("topics").select("id").eq("id", topicId).eq("person_id", ctx.personId).maybeSingle()
  return !!data
}

function done(personId: string): ActionResult {
  revalidatePath(`/p/${personId}/prompts`)
  return { ok: true }
}

export async function addPrompt(personId: string, topicId: string, raw: string): Promise<ActionResult> {
  const ctx = await editable(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  const text = cleanText(raw)
  const bad = checkText(text)
  if (bad) return { ok: false, error: bad }
  if (!(await topicOfPerson(ctx, topicId))) return { ok: false, error: "Thema nicht gefunden." }
  if (ctx.plan.promptsTotal !== null && (await selectedCount(ctx)) >= ctx.plan.promptsTotal) return { ok: false, error: quotaError(ctx) }
  const rank = await nextRank(ctx, topicId)
  if (rank === null) return { ok: false, error: `Höchstens ${MAX_RANK} Prompts je Thema.` }
  const { data: sibling } = await ctx.service.from("prompts").select("language").eq("topic_id", topicId).limit(1).maybeSingle()
  const { error } = await ctx.service.from("prompts").insert({
    person_id: personId,
    topic_id: topicId,
    text,
    branded: mentionsName(text, ctx.personName),
    rank,
    language: sibling?.language ?? "de",
    origin: "custom",
    selected: true,
  })
  if (error) return { ok: false, error: "Prompt konnte nicht gespeichert werden." }
  return done(personId)
}

/** Umformulieren: alter Prompt wird archiviert, der neue übernimmt Thema, Rang und Auswahl. */
export async function rewordPrompt(personId: string, promptId: string, raw: string): Promise<ActionResult> {
  const ctx = await editable(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  const text = cleanText(raw)
  const bad = checkText(text)
  if (bad) return { ok: false, error: bad }
  const prompt = await loadPrompt(ctx, promptId)
  if (!prompt) return { ok: false, error: "Prompt nicht gefunden." }
  if (prompt.text === text) return { ok: true }
  return replacePrompt(ctx, prompt, { text, topic_id: prompt.topic_id, rank: prompt.rank })
}

/** Verschieben in ein anderes Thema: neu angelegt am Ende des Zielthemas. */
export async function movePrompt(personId: string, promptId: string, topicId: string): Promise<ActionResult> {
  const ctx = await editable(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  const prompt = await loadPrompt(ctx, promptId)
  if (!prompt) return { ok: false, error: "Prompt nicht gefunden." }
  if (prompt.topic_id === topicId) return { ok: true }
  if (!(await topicOfPerson(ctx, topicId))) return { ok: false, error: "Thema nicht gefunden." }
  const rank = await nextRank(ctx, topicId)
  if (rank === null) return { ok: false, error: `Höchstens ${MAX_RANK} Prompts je Thema.` }
  return replacePrompt(ctx, prompt, { text: prompt.text, topic_id: topicId, rank })
}

async function replacePrompt(
  ctx: Ctx,
  prompt: NonNullable<Awaited<ReturnType<typeof loadPrompt>>>,
  next: { text: string; topic_id: string; rank: number },
): Promise<ActionResult> {
  const now = new Date().toISOString()
  const { error: archiveError } = await ctx.service.from("prompts").update({ archived_at: now }).eq("id", prompt.id).is("archived_at", null)
  if (archiveError) return { ok: false, error: "Prompt konnte nicht gespeichert werden." }
  const { error } = await ctx.service.from("prompts").insert({
    person_id: ctx.personId,
    topic_id: next.topic_id,
    text: next.text,
    branded: mentionsName(next.text, ctx.personName),
    intent: next.text === prompt.text ? prompt.intent : null,
    rank: next.rank,
    language: prompt.language,
    origin: next.text === prompt.text ? prompt.origin : "custom",
    selected: prompt.selected,
  })
  if (error) {
    // Archivierung zurücknehmen, damit der Prompt nicht verloren geht.
    await ctx.service.from("prompts").update({ archived_at: null }).eq("id", prompt.id)
    return { ok: false, error: "Prompt konnte nicht gespeichert werden." }
  }
  return done(ctx.personId)
}

/** Messen oder nicht (Vorschläge tauschen); Auswahl zählt gegen das Kontingent. */
export async function setPromptSelected(personId: string, promptId: string, selected: boolean): Promise<ActionResult> {
  const ctx = await editable(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  const prompt = await loadPrompt(ctx, promptId)
  if (!prompt) return { ok: false, error: "Prompt nicht gefunden." }
  if (prompt.selected === selected) return { ok: true }
  if (selected && ctx.plan.promptsTotal !== null && (await selectedCount(ctx)) >= ctx.plan.promptsTotal) {
    return { ok: false, error: quotaError(ctx) }
  }
  const { error } = await ctx.service.from("prompts").update({ selected }).eq("id", promptId)
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." }
  return done(personId)
}

export async function removePrompt(personId: string, promptId: string): Promise<ActionResult> {
  const ctx = await editable(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  const { error } = await ctx.service
    .from("prompts")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", promptId)
    .eq("person_id", personId)
    .is("archived_at", null)
  if (error) return { ok: false, error: "Prompt konnte nicht entfernt werden." }
  return done(personId)
}

/**
 * Wichtigkeit ändern: tauscht den Rang mit dem nächsten ausgewählten Prompt des Themas.
 * Der Rang entscheidet, welche Prompts Gemini und Claude messen (die 50 wichtigsten).
 */
export async function shiftPrompt(personId: string, promptId: string, direction: "up" | "down"): Promise<ActionResult> {
  const ctx = await editable(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  const prompt = await loadPrompt(ctx, promptId)
  if (!prompt) return { ok: false, error: "Prompt nicht gefunden." }
  const { data: neighbours } = await ctx.service
    .from("prompts")
    .select("id, rank")
    .eq("topic_id", prompt.topic_id)
    .eq("selected", true)
    .is("archived_at", null)
    [direction === "up" ? "lt" : "gt"]("rank", prompt.rank)
    .order("rank", { ascending: direction !== "up" })
    .limit(1)
  const other = neighbours?.[0]
  if (!other) return { ok: true }
  const a = await ctx.service.from("prompts").update({ rank: other.rank }).eq("id", prompt.id)
  const b = await ctx.service.from("prompts").update({ rank: prompt.rank }).eq("id", other.id)
  if (a.error || b.error) return { ok: false, error: "Reihenfolge konnte nicht gespeichert werden." }
  return done(personId)
}

/**
 * Halo Plus: Nachmessung von Hand (einmal im Monat, die wichtigsten Prompts, ohne Claude;
 * lib/halo/tracking-config.ts → manual). Läuft nach der Antwort in after().
 */
export async function startManualTracking(personId: string): Promise<ActionResult> {
  const ctx = await editContext(personId)
  if ("error" in ctx) return { ok: false, error: ctx.error }
  if (!ctx.plan.manual) return { ok: false, error: "Die Nachmessung gibt es mit Halo Plus – buchbar unter Konto." }
  const db = await createHaloServerClient()
  const overview = await loadTrackingOverview(db, personId, ctx.plan)
  if (!overview.manual?.available) return { ok: false, error: "Die Nachmessung für diesen Monat ist schon gelaufen." }
  const service = ctx.service
  const topicIds = overview.scores.latest.map(m => m.topicId)
  after(async () => {
    const results = await Promise.allSettled(topicIds.map(id => runTrackingMeasurement(service, id, { trigger: "manual", manual: true })))
    results.forEach((r, i) => {
      if (r.status === "rejected") console.error("[halo/tracking] manual failed:", topicIds[i], r.reason instanceof Error ? r.reason.message : String(r.reason))
    })
  })
  return { ok: true }
}
