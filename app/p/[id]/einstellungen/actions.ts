"use server"

import { revalidatePath } from "next/cache"
import { createHaloServerClient, createHaloServiceClient } from "@/lib/supabase/halo"
import { isValidSlug, MAX_SLUG_LENGTH, MIN_SLUG_LENGTH, slugify } from "@/lib/public-profile"
import { planOfPerson } from "@/lib/halo/plan-db"
import { allowedFrequency, planLimits } from "@/lib/halo/plans"
import { MAX_NAME_LENGTH, MAX_TOPIC_LENGTH, normalizeTopics } from "@/lib/halo/onboarding"
import type { FrequencyType, MarketId } from "@/lib/supabase/halo.types"

export type ActionResult = { ok: true } | { ok: false; error: string }

const MARKETS: MarketId[] = ["dach", "us", "uk", "eu", "ca", "au", "global"]
const FREQUENCIES: FrequencyType[] = ["daily", "weekly", "monthly"]
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i
const MAX_SOURCE_URL = 300
const MAX_OWN_SOURCES = 20
const FREQUENCY_LABEL: Record<FrequencyType, string> = { daily: "täglich", weekly: "wöchentlich", monthly: "monatlich" }

function topicLimitError(limits: { label: string; topicsPerPerson: number }): string {
  return limits.topicsPerPerson === 1
    ? "Im kostenlosen Check misst Halo ein Thema. Bis zu drei Themen gibt es mit Halo Plus – buchbar unter Konto."
    : `Höchstens ${limits.topicsPerPerson} aktive Themen im Tarif ${limits.label}.`
}

function clean(v: FormDataEntryValue | null, max: number): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : ""
}

/** Alle Änderungen laufen mit der Sitzung des Nutzers – RLS prüft den Zugriff. */
async function db() {
  const client = await createHaloServerClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) throw new Error("Bitte melde dich erneut an.")
  return client
}

export async function updatePerson(personId: string, form: FormData): Promise<ActionResult> {
  const firstName = clean(form.get("firstName"), MAX_NAME_LENGTH)
  const lastName = clean(form.get("lastName"), MAX_NAME_LENGTH)
  const market = MARKETS.find(m => m === form.get("market"))
  if (!firstName || !lastName) return { ok: false, error: "Vor- und Nachname sind nötig." }
  if (!market) return { ok: false, error: "Bitte wähle eine Region." }

  const website = clean(form.get("websiteUrl"), 200)
  if (website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(website)) {
    return { ok: false, error: "Die Website muss mit http:// oder https:// beginnen." }
  }

  // Eigene Quellen (Halo Tracking 2.0): nur, wenn das Formular die Felder zeigt.
  const sources: { linkedin_url?: string | null; own_source_urls?: string[] } = {}
  if (form.has("linkedinUrl")) {
    const linkedin = clean(form.get("linkedinUrl"), MAX_SOURCE_URL)
    if (linkedin && !URL_RE.test(linkedin)) return { ok: false, error: "Das LinkedIn-Profil muss mit http:// oder https:// beginnen." }
    sources.linkedin_url = linkedin || null
  }
  if (form.has("ownSourceUrls")) {
    const raw = form.get("ownSourceUrls")
    const urls = [...new Set((typeof raw === "string" ? raw : "").split(/[\n,]+/).map(u => u.trim()).filter(Boolean))]
    if (urls.length > MAX_OWN_SOURCES) return { ok: false, error: `Höchstens ${MAX_OWN_SOURCES} eigene Quellen.` }
    const bad = urls.find(u => !URL_RE.test(u) || u.length > MAX_SOURCE_URL)
    if (bad) return { ok: false, error: `Keine gültige Adresse: ${bad.slice(0, 60)} (mit http:// oder https://).` }
    sources.own_source_urls = urls
  }

  const { error } = await (await db())
    .from("persons")
    .update({
      first_name: firstName,
      last_name: lastName,
      context: clean(form.get("context"), 120) || null,
      company: clean(form.get("company"), 120) || null,
      market,
      website_url: website || null,
      ...sources,
      updated_at: new Date().toISOString(),
    })
    .eq("id", personId)
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." }
  revalidatePath(`/p/${personId}`, "layout")
  return { ok: true }
}

export async function addTopic(personId: string, name: string): Promise<ActionResult> {
  const [topic] = normalizeTopics([name], 1)
  if (!topic) return { ok: false, error: "Bitte gib ein Thema ein." }
  const client = await db()
  const plan = await planOfPerson(client, personId)
  const limits = planLimits(plan)
  const { data: existing } = await client.from("topics").select("name, is_active").eq("person_id", personId)
  if ((existing ?? []).filter(t => t.is_active).length >= limits.topicsPerPerson) {
    return { ok: false, error: topicLimitError(limits) }
  }
  if ((existing ?? []).some(t => t.name.toLowerCase() === topic.toLowerCase())) {
    return { ok: false, error: "Dieses Thema gibt es schon." }
  }
  const { error } = await client.from("topics").insert({ person_id: personId, name: topic.slice(0, MAX_TOPIC_LENGTH), frequency: limits.frequency })
  if (error) return { ok: false, error: "Thema konnte nicht angelegt werden." }
  revalidatePath(`/p/${personId}`, "layout")
  return { ok: true }
}

export async function updateTopic(
  personId: string,
  topicId: string,
  patch: { frequency?: string; isActive?: boolean },
): Promise<ActionResult> {
  const update: { frequency?: FrequencyType; is_active?: boolean } = {}
  const frequency = FREQUENCIES.find(f => f === patch.frequency)
  if (frequency) update.frequency = frequency
  if (typeof patch.isActive === "boolean") update.is_active = patch.isActive
  if (Object.keys(update).length === 0) return { ok: false, error: "Nichts zu ändern." }

  const client = await db()
  const plan = await planOfPerson(client, personId)
  const limits = planLimits(plan)
  if (update.frequency && allowedFrequency(plan, update.frequency) !== update.frequency) {
    return { ok: false, error: `Im Tarif ${limits.label} wird höchstens ${FREQUENCY_LABEL[limits.frequency]} gemessen.` }
  }
  if (update.is_active) {
    const { count } = await client
      .from("topics")
      .select("id", { count: "exact", head: true })
      .eq("person_id", personId)
      .eq("is_active", true)
    if ((count ?? 0) >= limits.topicsPerPerson) return { ok: false, error: topicLimitError(limits) }
  }
  const { error } = await client.from("topics").update(update).eq("id", topicId).eq("person_id", personId)
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." }
  revalidatePath(`/p/${personId}`, "layout")
  return { ok: true }
}

/**
 * Öffentliches Profil (digital-halo.de/u/<adresse>) und Badge ein- oder
 * ausschalten. Die Adresse muss eindeutig sein; das prüft der Service-Client,
 * weil RLS fremde Personen ausblendet.
 */
export async function setPublicProfile(personId: string, enabled: boolean, rawSlug: string): Promise<ActionResult> {
  const slug = slugify(rawSlug)
  if (enabled && !isValidSlug(slug)) {
    return { ok: false, error: `Die Adresse braucht ${MIN_SLUG_LENGTH} bis ${MAX_SLUG_LENGTH} Zeichen (a–z, 0–9, Bindestrich).` }
  }
  const client = await db()
  if (enabled) {
    const { data: taken } = await createHaloServiceClient()
      .from("persons")
      .select("id")
      .eq("public_slug", slug)
      .neq("id", personId)
      .maybeSingle()
    if (taken) return { ok: false, error: "Diese Adresse ist schon vergeben." }
  }
  const { error } = await client
    .from("persons")
    .update({ public_profile_enabled: enabled, ...(enabled ? { public_slug: slug } : {}) })
    .eq("id", personId)
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." }
  revalidatePath(`/p/${personId}/einstellungen`)
  return { ok: true }
}

/** Löscht das Thema; seine Messungen bleiben erhalten (topic_id wird leer). */
export async function deleteTopic(personId: string, topicId: string): Promise<ActionResult> {
  const { error } = await (await db()).from("topics").delete().eq("id", topicId).eq("person_id", personId)
  if (error) return { ok: false, error: "Thema konnte nicht gelöscht werden." }
  revalidatePath(`/p/${personId}`, "layout")
  return { ok: true }
}
