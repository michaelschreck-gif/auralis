"use server"

import { revalidatePath } from "next/cache"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { addCompetitors } from "@/lib/halo/brand-db"
import { brandInputError, normalizeCompetitors, normalizeUrl } from "@/lib/halo/brand-start"
import { brandsEnabledFor } from "@/lib/halo/brands-config"
import { normalizeTopics, MAX_TOPIC_LENGTH } from "@/lib/halo/onboarding"
import { planOfPerson } from "@/lib/halo/plan-db"
import { planLimits } from "@/lib/halo/plans"
import { normalizeBrandInput, subjectSearchNames } from "@/lib/halo/subject-names"
import type { BrandFlowError } from "@/lib/i18n/brands"
import type { MarketId } from "@/lib/supabase/halo.types"

/**
 * Halo für Marken, Etappe M2: Einstellungen einer Marke und die Zuordnung Person → Marke.
 * Alles läuft mit der Sitzung des Nutzers (RLS prüft den Zugriff), nur hinter HALO_BRANDS.
 * Fehler kommen als Code; den Text je Sprache liefert lib/i18n/brands.ts.
 */

export type BrandActionResult = { ok: true } | { ok: false; error: BrandFlowError }

const MARKETS: MarketId[] = ["dach", "us", "uk", "eu", "ca", "au", "global"]
const MAX_OWN_SOURCES = 20

/** Marke mit Sitzung laden; null, wenn sie fehlt, keine Marke ist oder der Schalter aus ist. */
async function brandContext(brandId: string) {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: "auth" as const }
  const { data: brand } = await db
    .from("persons")
    .select("id, account_id, kind, first_name, last_name, brand_name, aliases, website_url, market")
    .eq("id", brandId)
    .maybeSingle()
  if (!brand || brand.kind !== "brand") return { error: "not_found" as const }
  if (!brandsEnabledFor(brand.account_id)) return { error: "not_allowed" as const }
  return { db, brand }
}

function done(brandId: string): BrandActionResult {
  revalidatePath(`/p/${brandId}`, "layout")
  return { ok: true }
}

export async function updateBrand(brandId: string, form: FormData): Promise<BrandActionResult> {
  const ctx = await brandContext(brandId)
  if (ctx.error !== undefined) return { ok: false, error: ctx.error }

  const brand = normalizeBrandInput({ brandName: form.get("brandName"), aliases: form.get("aliases"), industry: form.get("industry") })
  if (!brand.ok) return { ok: false, error: brandInputError(brand.error) }
  const website = normalizeUrl(form.get("websiteUrl"))
  if (website === false) return { ok: false, error: "website" }
  const linkedin = normalizeUrl(form.get("linkedinUrl"))
  if (linkedin === false || (linkedin && !/linkedin\.com\//i.test(linkedin))) return { ok: false, error: "linkedin" }
  const market = MARKETS.find(m => m === form.get("market"))
  if (!market) return { ok: false, error: "market" }

  const rawSources = form.get("ownSourceUrls")
  const urls: string[] = []
  for (const u of (typeof rawSources === "string" ? rawSources : "").split(/[\n,]+/)) {
    const n = normalizeUrl(u)
    if (n === false) return { ok: false, error: "website" }
    if (n && !urls.includes(n)) urls.push(n)
  }
  if (urls.length > MAX_OWN_SOURCES) return { ok: false, error: "website" }

  const { error } = await ctx.db
    .from("persons")
    .update({
      brand_name: brand.value.brandName,
      aliases: brand.value.aliases,
      industry: brand.value.industry,
      website_url: website,
      linkedin_url: linkedin,
      own_source_urls: urls,
      market,
      updated_at: new Date().toISOString(),
    })
    .eq("id", brandId)
  if (error) return { ok: false, error: "save_failed" }
  return done(brandId)
}

/** Wettbewerber bestätigen: eigene Eingabe oder Vorschläge aus der letzten Messung. */
export async function confirmCompetitors(brandId: string, names: string[]): Promise<BrandActionResult> {
  const ctx = await brandContext(brandId)
  if (ctx.error !== undefined) return { ok: false, error: ctx.error }
  const clean = normalizeCompetitors(names, subjectSearchNames(ctx.brand))
  if (clean === false) return { ok: false, error: "competitors_many" }
  if (clean.length === 0) return { ok: true }
  const { data: topics } = await ctx.db.from("topics").select("name").eq("person_id", brandId).eq("is_active", true)
  const res = await addCompetitors(ctx.db, brandId, ctx.brand.market, clean, (topics ?? []).map(t => t.name))
  if (!res.ok) return { ok: false, error: res.error }
  return done(brandId)
}

export async function removeCompetitor(brandId: string, competitorId: string): Promise<BrandActionResult> {
  const ctx = await brandContext(brandId)
  if (ctx.error !== undefined) return { ok: false, error: ctx.error }
  const { error } = await ctx.db.from("competitors").delete().eq("id", competitorId).eq("person_id", brandId)
  if (error) return { ok: false, error: "save_failed" }
  return done(brandId)
}

/** Kategorie (Thema) einer Marke anlegen; Grenze wie bei Personen (topicsPerPerson). */
export async function addBrandTopic(brandId: string, name: string): Promise<BrandActionResult> {
  const ctx = await brandContext(brandId)
  if (ctx.error !== undefined) return { ok: false, error: ctx.error }
  const [topic] = normalizeTopics([name], 1)
  if (!topic) return { ok: false, error: "topic" }
  const limits = planLimits(await planOfPerson(ctx.db, brandId))
  const { data: existing } = await ctx.db.from("topics").select("name, is_active").eq("person_id", brandId)
  if ((existing ?? []).filter(t => t.is_active).length >= limits.topicsPerPerson) return { ok: false, error: "topic_limit" }
  if ((existing ?? []).some(t => t.name.toLowerCase() === topic.toLowerCase())) return { ok: false, error: "topic_exists" }
  const { error } = await ctx.db.from("topics").insert({ person_id: brandId, name: topic.slice(0, MAX_TOPIC_LENGTH), frequency: limits.frequency })
  if (error) return { ok: false, error: "save_failed" }
  return done(brandId)
}

export async function deleteBrandTopic(brandId: string, topicId: string): Promise<BrandActionResult> {
  const ctx = await brandContext(brandId)
  if (ctx.error !== undefined) return { ok: false, error: ctx.error }
  const { error } = await ctx.db.from("topics").delete().eq("id", topicId).eq("person_id", brandId)
  if (error) return { ok: false, error: "save_failed" }
  return done(brandId)
}

/**
 * Person einer Marke im selben Konto zuordnen (Ambassadors) oder lösen (null).
 * Der Trigger persons_check_brand_link prüft Art und Konto zusätzlich in der Datenbank.
 */
export async function setPersonBrand(personId: string, brandId: string | null): Promise<BrandActionResult> {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { ok: false, error: "auth" }
  const { data: person } = await db.from("persons").select("id, account_id, kind").eq("id", personId).maybeSingle()
  if (!person || person.kind === "brand") return { ok: false, error: "not_found" }
  if (!brandsEnabledFor(person.account_id)) return { ok: false, error: "not_allowed" }
  if (brandId) {
    const { data: brand } = await db.from("persons").select("id, account_id, kind").eq("id", brandId).maybeSingle()
    if (!brand || brand.kind !== "brand" || brand.account_id !== person.account_id) return { ok: false, error: "not_found" }
  }
  const { error } = await db.from("persons").update({ brand_id: brandId, updated_at: new Date().toISOString() }).eq("id", personId)
  if (error) return { ok: false, error: "save_failed" }
  revalidatePath(`/p/${personId}`, "layout")
  if (brandId) revalidatePath(`/p/${brandId}`, "layout")
  return { ok: true }
}
