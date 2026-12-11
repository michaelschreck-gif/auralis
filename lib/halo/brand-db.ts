/**
 * Halo für Marken, Etappe M2: Datenbank-Teil der Marken-Oberfläche (Score-Seite,
 * Wettbewerber, Ambassadors, Konto des Owners). Mit der Sitzung des Nutzers aufrufen,
 * RLS (can_access_person) begrenzt auf erlaubte Messgegenstände.
 */

import type { HaloClient } from "../supabase/halo"
import type { AccountType, MarketId } from "../supabase/halo.types"
import { MAX_COMPETITORS } from "./brand-competitors"
import {
  ambassadorStats, brandNextSteps, openSuggestions, shareOfVoice, type AmbassadorStats, type BrandStepKey, type ShareOfVoice,
} from "./brand-view"
import { subjectDisplayName, subjectSearchNames } from "./subject-names"
import type { TrackingPlan } from "./tracking-config"
import { loadTrackingOverview, type TrackingOverview } from "./tracking-load"
import { sourceKind } from "./tracking-score"
import { readSources } from "./tracking-view"

export type OwnedAccount = { id: string; name: string; type: AccountType }

/** Erstes eigenes Konto (Owner), Team vor Einzelkonto; null = keins. */
export async function ownedAccount(db: HaloClient, userId: string): Promise<OwnedAccount | null> {
  const { data: memberships } = await db.from("account_members").select("account_id").eq("user_id", userId).eq("role", "owner")
  const ids = (memberships ?? []).map(m => m.account_id)
  if (ids.length === 0) return null
  const { data: accounts } = await db.from("accounts").select("id, name, type, created_at").in("id", ids).order("created_at", { ascending: true })
  const list = accounts ?? []
  const pick = list.find(a => a.type === "team") ?? list[0]
  return pick ? { id: pick.id, name: pick.name, type: pick.type } : null
}

/** Zahl der Messgegenstände je Art im Konto. */
export async function subjectCounts(db: HaloClient, accountId: string): Promise<{ person: number; brand: number }> {
  const { data } = await db.from("persons").select("kind").eq("account_id", accountId)
  const rows = data ?? []
  return { person: rows.filter(r => r.kind !== "brand").length, brand: rows.filter(r => r.kind === "brand").length }
}

/** Bestätigte Wettbewerber anlegen (ohne Dubletten, höchstens MAX_COMPETITORS je Marke). */
export async function addCompetitors(
  db: HaloClient,
  brandId: string,
  market: MarketId,
  names: string[],
  topics: string[],
): Promise<{ ok: true; added: number } | { ok: false; error: "competitors_many" | "create_failed" }> {
  const { data: existing } = await db.from("competitors").select("name").eq("person_id", brandId)
  const taken = new Set((existing ?? []).map(c => c.name.toLowerCase()))
  const fresh = names.filter(n => !taken.has(n.toLowerCase()))
  if (fresh.length === 0) return { ok: true, added: 0 }
  if (taken.size + fresh.length > MAX_COMPETITORS) return { ok: false, error: "competitors_many" }
  const { error } = await db.from("competitors").insert(fresh.map(name => ({ person_id: brandId, name, market, topics })))
  return error ? { ok: false, error: "create_failed" } : { ok: true, added: fresh.length }
}

export type AmbassadorView = { id: string; name: string; stats: AmbassadorStats | null }

export type BrandOverview = {
  tracking: TrackingOverview
  sov: ShareOfVoice
  competitorSource: "confirmed" | "suggested" | "none"
  confirmed: { id: string; name: string }[]
  suggestions: string[]
  ambassadors: AmbassadorView[]
  steps: BrandStepKey[]
}

/** Jüngste Messung nach neuer Methode je aktivem Thema einer Person. */
async function latestMeasurementIds(db: HaloClient, personId: string): Promise<string[]> {
  const [{ data: topics }, { data: rows }] = await Promise.all([
    db.from("topics").select("id").eq("person_id", personId).eq("is_active", true),
    db.from("tracking_measurements").select("id, topic_id, created_at").eq("person_id", personId).order("created_at", { ascending: false }).limit(50),
  ])
  const active = new Set((topics ?? []).map(t => t.id))
  const seen = new Set<string>()
  const ids: string[] = []
  for (const r of rows ?? []) {
    if (!active.has(r.topic_id) || seen.has(r.topic_id)) continue
    seen.add(r.topic_id)
    ids.push(r.id)
  }
  return ids
}

export async function loadBrandOverview(db: HaloClient, brandId: string, plan: TrackingPlan): Promise<BrandOverview> {
  const [tracking, { data: brand }, { data: competitors }, { data: people }] = await Promise.all([
    loadTrackingOverview(db, brandId, plan),
    db.from("persons").select("kind, first_name, last_name, brand_name, aliases, website_url, linkedin_url, own_source_urls").eq("id", brandId).maybeSingle(),
    db.from("competitors").select("id, name").eq("person_id", brandId).order("created_at", { ascending: true }),
    db.from("persons").select("id, kind, first_name, last_name, brand_name").eq("brand_id", brandId).order("created_at", { ascending: true }),
  ])
  const latestIds = tracking.scores.latest.map(m => m.id)
  const [{ data: answers }, { data: measurements }] = latestIds.length
    ? await Promise.all([
        db.from("tracking_answers").select("error, branded, mentioned, competitors_mentioned, cited_sources").in("tracking_measurement_id", latestIds),
        db.from("tracking_measurements").select("extras").in("id", latestIds),
      ])
    : [{ data: [] }, { data: [] }]

  const confirmed = competitors ?? []
  const extras = (measurements ?? []).map(m => m.extras)
  const sources = (extras as { competitorSource?: string }[]).map(e => e?.competitorSource)
  const competitorSource = confirmed.length ? "confirmed" : sources.includes("suggested") ? "suggested" : "none"
  const sov = shareOfVoice(answers ?? [], confirmed.map(c => c.name))
  const reviewSourcesCited = (answers ?? []).some(a => readSources(a.cited_sources).some(s => sourceKind(s.domain) === "review"))

  const brandNames = brand ? subjectSearchNames(brand) : []
  const ambassadors = await Promise.all(
    (people ?? []).map(async p => {
      const ids = await latestMeasurementIds(db, p.id)
      if (ids.length === 0) return { id: p.id, name: subjectDisplayName(p), stats: null }
      const { data: rows } = await db.from("tracking_answers").select("response, mentioned, error").in("tracking_measurement_id", ids)
      return {
        id: p.id,
        name: subjectDisplayName(p),
        stats: ambassadorStats((rows ?? []).map(r => ({ text: r.response, mentioned: r.mentioned, error: r.error })), brandNames),
      }
    }),
  )

  const s = tracking.scores
  return {
    tracking,
    sov,
    competitorSource,
    confirmed,
    suggestions: openSuggestions(extras, confirmed.map(c => c.name)),
    ambassadors,
    steps: s.halo === null
      ? []
      : brandNextSteps({
          mentions: s.mentions,
          citations: s.citations,
          sentiment: s.sentiment,
          share: sov.share,
          confirmedCompetitors: confirmed.length,
          ownSourcesConfigured: !!(brand?.website_url || brand?.linkedin_url || (brand?.own_source_urls ?? []).length),
          reviewSourcesCited,
        }),
  }
}

/** Hat die Marke schon eine Messung nach neuer Methode? Für die Fortschrittsanzeige im Assistenten. */
export async function brandMeasured(db: HaloClient, brandId: string): Promise<{ done: boolean; score: number | null }> {
  const { data } = await db
    .from("tracking_measurements")
    .select("halo_score")
    .eq("person_id", brandId)
    .order("created_at", { ascending: false })
    .limit(1)
  const row = data?.[0]
  return { done: !!row, score: row?.halo_score ?? null }
}
