/**
 * Halo Tracking 2.0: eine Messung nach neuer Methode für ein Thema (Schattenbetrieb).
 *
 *   1. Prompt-Set sicherstellen (lib/halo/prompt-set.ts), je Thema einmal erzeugt
 *   2. Jeden Prompt bei den Modellen des Tarifs mit Websuche stellen (lib/auralis/search-providers.ts)
 *   3. Je Antwort: Nennung, Platz, eigene Quellen, Wettbewerber, Ton (Modell, Ersatz Wortliste)
 *   4. Kennzahlen und Score (lib/halo/tracking-score.ts), speichern in tracking_measurements/-answers
 *
 * Jeder Modellaufruf landet mit Tokens und Kosten in model_calls. Läuft mit dem Service-Client;
 * die bisherige Messung (lib/halo/measure.ts) bleibt unberührt.
 */

import Anthropic from "@anthropic-ai/sdk"
import { MARKETS, locationSystemSuffix } from "../auralis/markets"
import { extractMentionSignal } from "../auralis/analyzer"
import { searchCostUsd } from "../auralis/search-pricing"
import { ALL_SEARCH_PROVIDERS, type SearchAnswer, type SearchProvider } from "../auralis/search-providers"
import { containsWholeName } from "../auralis/seo-serp"
import type { HaloClient } from "../supabase/halo"
import type { Json, ModelCallPurpose, PersonRow, TopicRow, TriggerType } from "../supabase/halo.types"
import { buildCompetitorRequest, competitorsForMeasurement, parseCompetitors } from "./brand-competitors"
import { mentionsCompany } from "./company"
import { planOfAccount } from "./plan-db"
import {
  accountRanks, buildSuggestionRequest, fallbackSuggestions, parseSuggestions, promptAllocation, rankPrompts, type PromptContext,
} from "./prompt-set"
import { buildSentimentRequest, parseSentiment } from "./sentiment-judge"
import {
  HELPER_MODEL, MEASURE_CONCURRENCY, REGULAR_INTERVAL_DAYS, SCORE_WEIGHTS, modelsForPrompt, trackingPlanFor, type TrackingModelId, type TrackingPlan,
} from "./tracking-config"
import { findNameIndex, isBrand, mentionsAnyName, subjectDisplayName, subjectSearchNames } from "./subject-names"
import { isOwnSource, ownSources, scoreTopic, topicExtras, type OwnSource } from "./tracking-score"

const ANSWER_SYSTEM = "You are a helpful assistant. Respond in the same language as the question."
const HELPER_TIMEOUT_MS = 60_000

export type TrackingResult = {
  trackingMeasurementId: string
  haloScore: number | null
  answersOk: number
  answersTotal: number
  costUsd: number
}

// ─── Modellaufrufe protokollieren ────────────────────────────────────────────

type CallLog = {
  /** null: Aufruf vor dem Anlegen der Marke (Wettbewerber-Vorschläge im Assistenten). */
  person_id: string | null
  purpose: ModelCallPurpose
  provider: string
  model: string
  input_tokens: number | null
  output_tokens: number | null
  searches: number | null
  cost_usd: number | null
  ok: boolean
}

async function writeCallLog(db: HaloClient, rows: CallLog[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await db.from("model_calls").insert(rows)
  if (error) console.error("[halo/tracking] model_calls insert failed:", error.message)
}

/** Ein Aufruf des Hilfsmodells (ohne Websuche); liefert Text oder null, protokolliert immer. */
async function askHelper(
  system: string,
  user: string,
  maxTokens: number,
  log: (row: Omit<CallLog, "person_id">) => void,
  purpose: ModelCallPurpose,
): Promise<string | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return null
  try {
    const client = new Anthropic({ apiKey, timeout: HELPER_TIMEOUT_MS })
    const message = await client.messages.create({
      model: HELPER_MODEL,
      max_tokens: maxTokens,
      thinking: { type: "disabled" },
      system,
      messages: [{ role: "user", content: user }],
    })
    const usage = { input: message.usage.input_tokens, output: message.usage.output_tokens }
    log({
      purpose, provider: "claude", model: HELPER_MODEL, input_tokens: usage.input, output_tokens: usage.output,
      searches: 0, cost_usd: searchCostUsd(HELPER_MODEL, usage, 0), ok: true,
    })
    return message.content.filter(b => b.type === "text").map(b => b.text).join("")
  } catch (e) {
    console.error(`[halo/tracking] ${purpose} call failed:`, e instanceof Error ? e.message : String(e))
    log({ purpose, provider: "claude", model: HELPER_MODEL, input_tokens: null, output_tokens: null, searches: 0, cost_usd: null, ok: false })
    return null
  }
}

// ─── Prompt-Set ──────────────────────────────────────────────────────────────

function promptContext(person: PersonRow, topic: Pick<TopicRow, "name">): PromptContext {
  const market = MARKETS[person.market]
  return {
    personName: subjectDisplayName(person),
    kind: person.kind,
    industry: person.industry,
    topic: topic.name,
    role: person.context,
    company: person.company,
    language: market.language,
    region: market.region,
  }
}

/**
 * Legt für das gemessene Thema ein Prompt-Set an, falls es noch keines hat. Nur dieses Thema,
 * damit parallele Messungen mehrerer Themen keine doppelten Sets anlegen.
 * Halo Plus verteilt das Kontingent auf alle aktiven Themen aller Messgegenstände des Kontos
 * (Personen und Marken zusammen), aber nie über das, was im Konto noch frei ist (Nutzer können
 * Prompts zwischen Themen verschieben); bestehende Sets bleiben.
 */
export async function ensurePromptSets(
  db: HaloClient,
  person: PersonRow,
  /** Aktive Themen aller Messgegenstände des Kontos, älteste zuerst. */
  topics: Pick<TopicRow, "id" | "name">[],
  plan: TrackingPlan,
  log: (row: Omit<CallLog, "person_id">) => void,
  onlyTopicId: string,
  accountPersonIds: string[],
): Promise<void> {
  const { data: existing, error } = await db
    .from("prompts")
    .select("topic_id, selected")
    .in("person_id", accountPersonIds)
    .is("archived_at", null)
  if (error) throw new Error(`Prompts konnten nicht geladen werden: ${error.message}`)
  const withSet = new Set((existing ?? []).map(p => p.topic_id))
  const allocation = promptAllocation({ perTopic: plan.promptsPerTopic, total: plan.promptsTotal, topicCount: topics.length })
  const free = plan.promptsTotal === null ? Infinity : Math.max(0, plan.promptsTotal - (existing ?? []).filter(p => p.selected).length)
  const language = MARKETS[person.market].language

  for (const [i, topic] of topics.entries()) {
    if (topic.id !== onlyTopicId || withSet.has(topic.id)) continue
    const n = Math.min(allocation[i] ?? 0, free)
    if (n === 0) continue
    const ctx = promptContext(person, topic)
    // Halo Plus bekommt mehr Vorschläge als Plätze, damit es etwas zum Tauschen gibt (Konzept: bis zu 40).
    const count = plan.promptsEditable ? Math.max(n, Math.min(40, n + 10)) : n
    const req = buildSuggestionRequest(ctx, count)
    const raw = await askHelper(req.system, req.user, 4000, log, "prompt_suggest")
    const names = subjectSearchNames(person)
    let suggestions = raw ? parseSuggestions(raw, isBrand(person) ? t => mentionsAnyName(t, names) : ctx.personName) : []
    if (suggestions.length < n) {
      const fill = fallbackSuggestions(ctx, n).filter(f => !suggestions.some(s => s.text.toLowerCase() === f.text.toLowerCase()))
      suggestions = [...suggestions, ...fill]
    }
    const rows = rankPrompts(suggestions, n).map(p => ({
      person_id: person.id,
      topic_id: topic.id,
      text: p.text,
      branded: p.branded,
      intent: p.intent,
      rank: p.rank,
      language,
      origin: "suggested" as const,
      selected: p.selected,
    }))
    const { error: insertError } = await db.from("prompts").insert(rows)
    if (insertError) throw new Error(`Prompts konnten nicht gespeichert werden: ${insertError.message}`)
  }
}

// ─── Wettbewerber (Marken) ───────────────────────────────────────────────────

/**
 * Vorgeschlagene Wettbewerber einer Marke für ein Thema: aus der letzten Messung des Themas,
 * sonst einmal vom Hilfsmodell. Gespeichert werden sie nur in extras der Messung; in die
 * Tabelle competitors kommen sie erst, wenn der Nutzer sie bestätigt (M2).
 */
async function suggestedCompetitors(
  db: HaloClient,
  person: PersonRow,
  topic: Pick<TopicRow, "id" | "name">,
  ownNames: string[],
  log: (row: Omit<CallLog, "person_id">) => void,
): Promise<string[]> {
  const { data: last } = await db
    .from("tracking_measurements")
    .select("extras")
    .eq("topic_id", topic.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  const previous = (last?.extras as { suggestedCompetitors?: unknown } | null)?.suggestedCompetitors
  if (Array.isArray(previous) && previous.every(x => typeof x === "string") && previous.length > 0) return previous as string[]

  const market = MARKETS[person.market]
  const req = buildCompetitorRequest({
    brandName: subjectDisplayName(person),
    ownNames,
    topic: topic.name,
    industry: person.industry,
    language: market.language,
    region: market.region,
  })
  // Protokolliert als prompt_suggest: gehört zum Aufbau des Prompt-Sets (model_calls.purpose kennt nur drei Werte).
  const raw = await askHelper(req.system, req.user, 600, log, "prompt_suggest")
  return raw ? parseCompetitors(raw, ownNames) : []
}

/**
 * Wettbewerber-Vorschläge im Marken-Assistenten (Etappe M2), bevor die Marke angelegt ist.
 * Protokolliert in model_calls ohne person_id. Leere Liste, wenn das Hilfsmodell nicht antwortet.
 */
export async function suggestCompetitorsForNewBrand(
  service: HaloClient,
  input: { brandName: string; ownNames: string[]; topic: string; industry: string | null; market: PersonRow["market"] },
  count: number,
): Promise<string[]> {
  const market = MARKETS[input.market]
  const req = buildCompetitorRequest(
    { brandName: input.brandName, ownNames: input.ownNames, topic: input.topic, industry: input.industry, language: market.language, region: market.region },
    count,
  )
  const calls: CallLog[] = []
  const raw = await askHelper(req.system, req.user, 400, row => calls.push({ ...row, person_id: null }), "prompt_suggest")
  await writeCallLog(service, calls)
  return raw ? parseCompetitors(raw, input.ownNames, count) : []
}

// ─── Messung ─────────────────────────────────────────────────────────────────

async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

type Task = { promptId: string; prompt: string; branded: boolean; provider: SearchProvider }

type Evaluated = {
  task: Task
  answer: SearchAnswer | null
  error: string | null
  mentioned: boolean
  position: number | null
  wordlistSentiment: "positive" | "neutral" | "negative" | null
  companyMentioned: boolean | null
  competitorsMentioned: string[]
  cited: { url: string; title: string | null; domain: string; own: boolean }[]
  consulted: { url: string; title: string | null; domain: string; own: boolean }[]
}

function markOwn(sources: { url: string; title?: string | null; domain: string }[], own: OwnSource[]) {
  return sources.map(s => ({ url: s.url, title: s.title ?? null, domain: s.domain, own: isOwnSource(s.url, own) }))
}

export async function runTrackingMeasurement(
  db: HaloClient,
  topicId: string,
  options: { trigger: TriggerType; legacyMeasurementId?: string | null; manual?: boolean },
): Promise<TrackingResult> {
  const { data: topic, error: topicError } = await db.from("topics").select("*").eq("id", topicId).single()
  if (topicError || !topic) throw new Error(`Thema ${topicId} nicht gefunden: ${topicError?.message ?? "unbekannt"}`)
  const { data: person, error: personError } = await db.from("persons").select("*").eq("id", topic.person_id).single()
  if (personError || !person) throw new Error(`Person ${topic.person_id} nicht gefunden: ${personError?.message ?? "unbekannt"}`)

  const plan = trackingPlanFor(await planOfAccount(db, person.account_id))
  const calls: CallLog[] = []
  const log = (row: Omit<CallLog, "person_id">) => calls.push({ ...row, person_id: person.id })

  try {
    // Kontingent und Rang in Halo Plus über alle Messgegenstände des Kontos (Personen und Marken).
    const { data: accountPersons } = await db.from("persons").select("id").eq("account_id", person.account_id)
    const accountPersonIds = [...new Set([person.id, ...(accountPersons ?? []).map(p => p.id)])]
    const { data: topics } = await db
      .from("topics")
      .select("id, name")
      .in("person_id", accountPersonIds)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
    const activeTopics = topics && topics.some(t => t.id === topic.id) ? topics : [...(topics ?? []), { id: topic.id, name: topic.name }]
    await ensurePromptSets(db, person, activeTopics, plan, log, topic.id, accountPersonIds)

    // Rang: im Check je Thema, in Halo Plus über alle Themen des Kontos („die 50 wichtigsten“).
    const { data: prompts, error: promptsError } = await db
      .from("prompts")
      .select("id, topic_id, text, branded, rank")
      .in("person_id", plan.promptsTotal !== null ? accountPersonIds : [person.id])
      .eq("selected", true)
      .is("archived_at", null)
    if (promptsError) throw new Error(`Prompts konnten nicht geladen werden: ${promptsError.message}`)
    const ranks =
      plan.promptsTotal !== null
        ? accountRanks((prompts ?? []).map(p => ({ id: p.id, topicId: p.topic_id, rank: p.rank })), activeTopics.map(t => t.id))
        : new Map((prompts ?? []).map(p => [p.id, p.rank]))
    const topicPrompts = (prompts ?? []).filter(p => p.topic_id === topic.id).sort((a, b) => a.rank - b.rank)

    const providers = new Map(ALL_SEARCH_PROVIDERS.filter(p => p.isConfigured()).map(p => [p.id as TrackingModelId, p]))
    const tasks: Task[] = []
    for (const p of topicPrompts) {
      const rank = ranks.get(p.id) ?? p.rank
      let models = modelsForPrompt(plan, rank)
      if (options.manual && plan.manual) {
        if (rank > plan.manual.topPrompts) continue
        models = models.filter(m => plan.manual!.models.includes(m))
      }
      for (const m of models) {
        const provider = providers.get(m)
        if (provider) tasks.push({ promptId: p.id, prompt: p.text, branded: p.branded, provider })
      }
    }
    if (tasks.length === 0) throw new Error("Keine Messung möglich: kein Modell mit Websuche konfiguriert oder keine Prompts.")

    const market = MARKETS[person.market]
    const system = ANSWER_SYSTEM + locationSystemSuffix(market)
    const country = market.country ?? (market.id === "dach" ? "DE" : undefined)
    const name = subjectDisplayName(person)
    const brand = isBrand(person)
    // Marken: Markenname, Schreibweisen und Domain als ganze Wörter, ohne Nachnamen-Ersatz.
    const searchNames = subjectSearchNames(person)
    const findName = brand ? (text: string) => findNameIndex(text, searchNames) : undefined
    const own = ownSources([person.website_url, person.linkedin_url, ...(person.own_source_urls ?? [])])
    const { data: competitors } = await db.from("competitors").select("name, topics").eq("person_id", person.id)
    const confirmed = (competitors ?? [])
      .filter(c => c.topics.length === 0 || c.topics.includes(topic.name))
      .map(c => c.name)
    const rivals = brand
      ? competitorsForMeasurement(confirmed, confirmed.length ? [] : await suggestedCompetitors(db, person, topic, searchNames, log))
      : { names: confirmed, source: confirmed.length ? ("confirmed" as const) : ("none" as const) }
    const competitorNames = rivals.names

    const evaluated = await pool(tasks, MEASURE_CONCURRENCY, async (task): Promise<Evaluated> => {
      try {
        const answer = await task.provider.ask(task.prompt, { system, country })
        log({
          purpose: "measure", provider: answer.provider, model: answer.model, input_tokens: answer.usage.input,
          output_tokens: answer.usage.output, searches: answer.searches, cost_usd: answer.costUsd, ok: true,
        })
        const signal = extractMentionSignal(answer.text, name, task.promptId, 1, task.prompt, task.branded ? "branded" : "open", findName)
        const lower = answer.text.toLowerCase()
        return {
          task,
          answer,
          error: null,
          mentioned: signal.signal.mentioned,
          position: signal.signal.position,
          wordlistSentiment: signal.signal.sentiment === "not_mentioned" ? null : signal.signal.sentiment,
          companyMentioned: person.company ? mentionsCompany(answer.text, person.company) : null,
          competitorsMentioned: competitorNames.filter(c => (brand ? findNameIndex(answer.text, [c]) !== -1 : containsWholeName(lower, c.toLowerCase()))),
          cited: markOwn(answer.cited, own),
          consulted: markOwn(answer.consulted, own),
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        log({ purpose: "measure", provider: task.provider.id, model: task.provider.model, input_tokens: null, output_tokens: null, searches: null, cost_usd: null, ok: false })
        return {
          task, answer: null, error: message.slice(0, 500), mentioned: false, position: null, wordlistSentiment: null,
          companyMentioned: null, competitorsMentioned: [], cited: [], consulted: [],
        }
      }
    })

    // Ton nur für Antworten, die Person oder Marke nennen; Wortliste als Ersatz.
    const judged = await pool(evaluated, MEASURE_CONCURRENCY, async e => {
      if (!e.answer || !e.mentioned) return null
      const req = buildSentimentRequest(name, e.answer.text, person.kind)
      const raw = await askHelper(req.system, req.user, 200, log, "sentiment")
      const parsed = raw ? parseSentiment(raw) : null
      if (parsed) return { sentiment: parsed.sentiment, reason: parsed.reason, by: "model" as const }
      return e.wordlistSentiment ? { sentiment: e.wordlistSentiment, reason: null, by: "wordlist" as const } : null
    })

    // Google: Score und KI-Übersicht aus der letzten Google-Messung (nur Tarife mit Google-Anteil).
    let googleScore: number | null = null
    let googleAiOverview: boolean | null = null
    if (plan.googleWeight > 0) {
      const { data: g } = await db
        .from("google_measurements")
        .select("score, signals")
        .eq("person_id", person.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
      googleScore = g?.score ?? null
      const ai = (g?.signals as { aiOverview?: unknown } | null)?.aiOverview
      googleAiOverview = typeof ai === "number" ? ai >= 50 : null
    }

    const scores = scoreTopic(
      evaluated.map((e, i) => ({
        branded: e.task.branded,
        ok: !!e.answer,
        mentioned: e.mentioned,
        position: e.position,
        ownCited: e.cited.some(c => c.own),
        sentiment: judged[i]?.sentiment ?? null,
      })),
      { weights: SCORE_WEIGHTS, googleWeight: plan.googleWeight, googleScore, googleAiOverview },
    )
    const extras = topicExtras(
      evaluated.map(e => ({
        branded: e.task.branded,
        ok: !!e.answer,
        mentioned: e.mentioned,
        companyMentioned: e.companyMentioned,
        competitorsMentioned: e.competitorsMentioned,
        citedDomains: e.cited.map(c => ({ domain: c.domain, own: c.own })),
      })),
      competitorNames,
    )
    const answersOk = evaluated.filter(e => e.answer).length
    const costUsd = calls.reduce((a, c) => a + (c.cost_usd ?? 0), 0)

    const { data: saved, error: saveError } = await db
      .from("tracking_measurements")
      .insert({
        person_id: person.id,
        topic_id: topic.id,
        legacy_measurement_id: options.legacyMeasurementId ?? null,
        trigger: options.trigger,
        tier: plan.tier,
        mentions_score: scores.mentions,
        citations_score: scores.citations,
        sentiment_score: scores.sentiment,
        ai_score: scores.ai,
        google_score: googleScore,
        halo_score: scores.halo,
        answers_total: evaluated.length,
        answers_ok: answersOk,
        cost_usd: Math.round(costUsd * 1e6) / 1e6,
        extras: {
          ...extras,
          googleAiOverview,
          manual: !!options.manual,
          kind: person.kind,
          // Wogegen der Share of Voice gerechnet wurde; Vorschläge bestätigt der Nutzer in M2.
          competitorSource: rivals.source,
          ...(rivals.source === "suggested" ? { suggestedCompetitors: rivals.names } : {}),
        } as unknown as Json,
      })
      .select("id")
      .single()
    if (saveError || !saved) throw new Error(`Messung konnte nicht gespeichert werden: ${saveError?.message ?? "unbekannt"}`)

    const rows = evaluated.map((e, i) => ({
      tracking_measurement_id: saved.id,
      person_id: person.id,
      prompt_id: e.task.promptId,
      prompt: e.task.prompt,
      branded: e.task.branded,
      provider: e.task.provider.id,
      model: e.answer?.model ?? e.task.provider.model,
      response: e.answer?.text ?? null,
      error: e.error,
      mentioned: e.mentioned,
      position: e.position,
      company_mentioned: e.companyMentioned,
      competitors_mentioned: e.competitorsMentioned,
      cited_sources: e.cited as unknown as Json,
      consulted_sources: e.consulted as unknown as Json,
      own_cited: e.cited.some(c => c.own),
      sentiment: judged[i]?.sentiment ?? null,
      sentiment_reason: judged[i]?.reason ?? null,
      sentiment_by: judged[i]?.by ?? null,
      searches: e.answer?.searches ?? null,
      input_tokens: e.answer?.usage.input ?? null,
      output_tokens: e.answer?.usage.output ?? null,
      cost_usd: e.answer?.costUsd ?? null,
      latency_ms: e.answer?.durationMs ?? null,
    }))
    const { error: answersError } = await db.from("tracking_answers").insert(rows)
    if (answersError) console.error("[halo/tracking] tracking_answers insert failed:", answersError.message)

    // Marken haben keine bisherige Messung: Messzeitpunkte am Thema führt Tracking 2.0 (Anzeige,
    // Konten-Check; get_due_topics liefert das Thema so erst zum nächsten regulären Termin).
    if (brand) {
      const nowIso = new Date().toISOString()
      const next = new Date(Date.now() + REGULAR_INTERVAL_DAYS * 24 * 60 * 60 * 1000).toISOString()
      const { error: topicError } = await db
        .from("topics")
        .update({ last_run_at: nowIso, ...(options.trigger === "scheduled" ? { next_run_at: next } : {}) })
        .eq("id", topic.id)
      if (topicError) console.error("[halo/tracking] topic update failed:", topicError.message)
    }

    return { trackingMeasurementId: saved.id, haloScore: scores.halo, answersOk, answersTotal: evaluated.length, costUsd }
  } finally {
    // Kosten auch dann festhalten, wenn die Messung unterwegs abbricht.
    await writeCallLog(db, calls)
  }
}
