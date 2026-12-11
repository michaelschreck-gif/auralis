/**
 * Halo Tracking 2.0, Oberfläche (Etappe 2): lädt Messungen, Prompts und Quellen für die
 * Seiten einer Person. Läuft mit der Sitzung des Nutzers (RLS: can_access_person).
 * Sichtbar nur mit HALO_TRACKING_V2=1 (lib/halo/tracking-schedule.ts → uiConfig).
 */

import type { HaloClient } from "../supabase/halo"
import type { PlanType } from "../supabase/halo.types"
import { planOfAccount } from "./plan-db"
import { REGULAR_INTERVAL_DAYS, trackingPlanFor, type TrackingPlan } from "./tracking-config"
import { berlinMonthStart, manualAvailable, manualRunsSince, nextRegularAt, uiAllowsAccount, uiConfig } from "./tracking-schedule"
import { sourceKind } from "./tracking-score"
import {
  personScores, readSources, sourceTable, type CitedSource, type MeasurementScores, type PersonScores, type SourceRow, type ViewAnswer,
} from "./tracking-view"

export type TrackingUi = { enabled: false } | { enabled: true; accountId: string; planType: PlanType; plan: TrackingPlan }

/**
 * Ist die neue Oberfläche für das Konto der Person an? Marken (Halo für Marken) messen nur nach
 * neuer Methode und sehen sie immer, unabhängig von HALO_TRACKING_V2.
 */
export async function trackingUi(db: HaloClient, personId: string): Promise<TrackingUi> {
  const config = uiConfig(process.env)
  const { data: person } = await db.from("persons").select("account_id, kind").eq("id", personId).maybeSingle()
  if (!person) return { enabled: false }
  if (person.kind !== "brand" && !uiAllowsAccount(config, person.account_id)) return { enabled: false }
  const planType = await planOfAccount(db, person.account_id)
  return { enabled: true, accountId: person.account_id, planType, plan: trackingPlanFor(planType) }
}

export function trackingUiEnabledFor(accountId: string): boolean {
  return uiAllowsAccount(uiConfig(process.env), accountId)
}

async function activeTopics(db: HaloClient, personId: string) {
  const { data } = await db
    .from("topics")
    .select("id, name")
    .eq("person_id", personId)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
  return data ?? []
}

async function measurementRows(db: HaloClient, personId: string): Promise<MeasurementScores[]> {
  const { data } = await db
    .from("tracking_measurements")
    .select("id, topic_id, trigger, created_at, mentions_score, citations_score, sentiment_score, ai_score, google_score, halo_score")
    .eq("person_id", personId)
    .order("created_at", { ascending: false })
    .limit(200)
  return (data ?? []).map(r => ({
    id: r.id,
    topicId: r.topic_id,
    trigger: r.trigger,
    createdAt: r.created_at,
    mentions: r.mentions_score,
    citations: r.citations_score,
    sentiment: r.sentiment_score,
    ai: r.ai_score,
    google: r.google_score,
    halo: r.halo_score,
  }))
}

export type TrackingOverview = {
  scores: PersonScores
  topics: { id: string; name: string }[]
  /** Nächste reguläre Messung (frühestes Thema); null = steht noch aus. */
  nextAt: Date | null
  /** Halo Plus: Nachmessung in diesem Monat noch möglich? null = Tarif ohne Nachmessung. */
  manual: { available: boolean; topPrompts: number } | null
}

export async function loadTrackingOverview(db: HaloClient, personId: string, plan: TrackingPlan): Promise<TrackingOverview> {
  const [topics, rows] = await Promise.all([activeTopics(db, personId), measurementRows(db, personId)])
  const topicIds = topics.map(t => t.id)
  const scores = personScores(rows, topicIds)

  let nextAt: Date | null = null
  for (const id of topicIds) {
    const last = rows.find(r => r.topicId === id && r.trigger === "scheduled")
    const next = nextRegularAt(last?.createdAt ?? null, REGULAR_INTERVAL_DAYS)
    if (next === null) {
      nextAt = null
      break
    }
    if (nextAt === null || next < nextAt) nextAt = next
  }

  let manual: TrackingOverview["manual"] = null
  if (plan.manual) {
    const since = berlinMonthStart()
    const used = manualRunsSince(rows.filter(r => r.trigger === "manual" && r.createdAt >= since).map(r => r.createdAt))
    manual = { available: scores.latest.length > 0 && manualAvailable(plan.manual.perMonth, used), topPrompts: plan.manual.topPrompts }
  }
  return { scores, topics, nextAt, manual }
}

// ─── Prompts ─────────────────────────────────────────────────────────────────

export type PromptView = {
  id: string
  topicId: string
  text: string
  branded: boolean
  rank: number
  origin: "suggested" | "custom"
  selected: boolean
}

export type PromptAnswerDetail = ViewAnswer & {
  prompt: string
  model: string
  response: string | null
  sentimentReason: string | null
  cited: CitedSource[]
  createdAt: string
}

export type PromptsData = {
  topics: { id: string; name: string }[]
  prompts: PromptView[]
  answers: PromptAnswerDetail[]
  /** Jüngste Messung je Thema. */
  measuredAt: Map<string, string>
}

export async function loadPromptsData(db: HaloClient, personId: string): Promise<PromptsData> {
  const [topics, rows, { data: prompts }] = await Promise.all([
    activeTopics(db, personId),
    measurementRows(db, personId),
    db
      .from("prompts")
      .select("id, topic_id, text, branded, rank, origin, selected")
      .eq("person_id", personId)
      .is("archived_at", null)
      .order("rank", { ascending: true }),
  ])
  const latest = personScores(rows, topics.map(t => t.id)).latest
  const { data: answers } = latest.length
    ? await db
        .from("tracking_answers")
        .select("id, prompt_id, prompt, provider, model, response, error, mentioned, position, sentiment, sentiment_reason, own_cited, cited_sources, created_at")
        .in("tracking_measurement_id", latest.map(m => m.id))
    : { data: [] }
  return {
    topics,
    prompts: (prompts ?? []).map(p => ({
      id: p.id, topicId: p.topic_id, text: p.text, branded: p.branded, rank: p.rank, origin: p.origin, selected: p.selected,
    })),
    answers: (answers ?? []).map(a => ({
      id: a.id,
      promptId: a.prompt_id,
      provider: a.provider,
      mentioned: a.mentioned,
      position: a.position,
      sentiment: a.sentiment,
      error: a.error,
      ownCited: a.own_cited,
      prompt: a.prompt,
      model: a.model,
      response: a.response,
      sentimentReason: a.sentiment_reason,
      cited: readSources(a.cited_sources),
      createdAt: a.created_at,
    })),
    measuredAt: new Map(latest.map(m => [m.topicId, m.createdAt])),
  }
}

// ─── Quellen ─────────────────────────────────────────────────────────────────

export type SourcesData = {
  rows: SourceRow[]
  answersTotal: number
  answersWithOwn: number
  ownConfigured: boolean
}

export async function loadSourcesData(db: HaloClient, personId: string): Promise<SourcesData> {
  const [topics, rows, { data: person }, { data: competitors }] = await Promise.all([
    activeTopics(db, personId),
    measurementRows(db, personId),
    db.from("persons").select("website_url, linkedin_url, own_source_urls").eq("id", personId).maybeSingle(),
    db.from("competitors").select("name").eq("person_id", personId),
  ])
  const latest = personScores(rows, topics.map(t => t.id)).latest
  const { data: answers } = latest.length
    ? await db.from("tracking_answers").select("cited_sources, own_cited").in("tracking_measurement_id", latest.map(m => m.id)).is("error", null)
    : { data: [] }
  const names = (competitors ?? []).map(c => c.name)
  return {
    rows: sourceTable((answers ?? []).map(a => readSources(a.cited_sources)), d => sourceKind(d, names)),
    answersTotal: (answers ?? []).length,
    answersWithOwn: (answers ?? []).filter(a => a.own_cited).length,
    ownConfigured: !!(person?.website_url || person?.linkedin_url || (person?.own_source_urls ?? []).length),
  }
}
