/**
 * Abnahme Halo für Marken, Etappe M1 – nicht Teil des Builds.
 *
 * Legt (mit --create) eine Marke mit einem Thema in einem Konto an, falls es sie dort noch
 * nicht gibt, und misst das Thema einmal nach Tracking 2.0 (trigger scheduled = erste reguläre
 * Messung). Gibt Prompts, Antworten je Modell, Score und Share of Voice aus.
 *
 * SCHREIBT IN DIE DATENBANK UND KOSTET GELD (ca. 0,05–0,30 $ je nach Modellen). Ohne --run wird
 * nur angezeigt, was passieren würde.
 *
 *   npm run brand-test -- --account=<uuid> --brand=entrenous --topic="…"                 # nur Plan
 *   npm run brand-test -- --account=<uuid> --brand=entrenous --topic="…" --industry="…" \
 *                         --website=https://… --aliases="a,b" --create --run
 *
 * Schlüssel kommen aus der Umgebung (.env.local): NEXT_PUBLIC_SUPABASE_URL,
 * SUPABASE_SERVICE_ROLE_KEY sowie die Modell-Schlüssel wie im Kostentest.
 */

import { createClient } from "@supabase/supabase-js"
import type { HaloClient } from "../lib/supabase/halo"
import type { HaloDatabase, MarketId } from "../lib/supabase/halo.types"
import { normalizeBrandInput } from "../lib/halo/subject-names"
import { runTrackingMeasurement } from "../lib/halo/tracking-measure"

const args = new Map(
  process.argv.slice(2).map(a => {
    const [k, ...v] = a.replace(/^--/, "").split("=")
    return [k, v.length ? v.join("=") : "true"] as const
  }),
)
const accountId = args.get("account") ?? ""
const topicName = (args.get("topic") ?? "").trim()
const market = (args.get("market") ?? "dach") as MarketId
const website = args.get("website") ?? null
const run = args.get("run") === "true"
const create = args.get("create") === "true"

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

async function main() {
  if (!/^[0-9a-f-]{36}$/i.test(accountId)) fail("--account=<uuid> fehlt.")
  if (!topicName) fail("--topic=\"Kategorie\" fehlt.")
  const brand = normalizeBrandInput({ brandName: args.get("brand"), aliases: args.get("aliases"), industry: args.get("industry") })
  if (!brand.ok) fail(brand.error)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) fail("NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY fehlen in der Umgebung (.env.local).")
  const db: HaloClient = createClient<HaloDatabase>(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

  const { data: account } = await db.from("accounts").select("id, name, plan").eq("id", accountId).maybeSingle()
  if (!account) fail(`Konto ${accountId} nicht gefunden.`)
  const { data: existing } = await db
    .from("persons")
    .select("id, brand_name")
    .eq("account_id", accountId)
    .eq("kind", "brand")
    .ilike("brand_name", brand.value.brandName)
    .maybeSingle()

  console.log(`Konto: ${account.name} (${account.plan})`)
  console.log(`Marke: ${brand.value.brandName}${existing ? ` – vorhanden (${existing.id})` : " – noch nicht angelegt"}`)
  console.log(`Thema: ${topicName}`)
  if (!run) {
    console.log("\nNur Plan. Mit --run messen" + (existing ? "." : ", mit --create zusätzlich anlegen."))
    return
  }

  let brandId = existing?.id
  if (!brandId) {
    if (!create) fail("Marke fehlt im Konto. Mit --create anlegen.")
    const { data, error } = await db
      .from("persons")
      .insert({
        account_id: accountId, kind: "brand", first_name: "", last_name: "",
        brand_name: brand.value.brandName, aliases: brand.value.aliases, industry: brand.value.industry,
        market, website_url: website,
      })
      .select("id")
      .single()
    if (error || !data) fail(`Marke konnte nicht angelegt werden: ${error?.message}`)
    brandId = data.id
    console.log(`Marke angelegt: ${brandId}`)
  }

  const { data: topics } = await db.from("topics").select("id, name").eq("person_id", brandId).eq("is_active", true)
  let topicId = topics?.find(t => t.name.toLowerCase() === topicName.toLowerCase())?.id
  if (!topicId) {
    const { data, error } = await db.from("topics").insert({ person_id: brandId, name: topicName, frequency: "monthly" }).select("id").single()
    if (error || !data) fail(`Thema konnte nicht angelegt werden: ${error?.message}`)
    topicId = data.id
    console.log(`Thema angelegt: ${topicId}`)
  }

  console.log("\nMesse … (bis zu einigen Minuten)")
  const result = await runTrackingMeasurement(db, topicId, { trigger: "scheduled" })

  const [{ data: prompts }, { data: answers }, { data: m }] = await Promise.all([
    db.from("prompts").select("text, branded, intent, rank, selected").eq("topic_id", topicId).is("archived_at", null).order("rank"),
    db.from("tracking_answers").select("provider, branded, mentioned, position, sentiment, error, competitors_mentioned, own_cited")
      .eq("tracking_measurement_id", result.trackingMeasurementId),
    db.from("tracking_measurements").select("*").eq("id", result.trackingMeasurementId).single(),
  ])

  console.log(`\n## Prompts (${prompts?.filter(p => p.selected).length ?? 0} ausgewählt)`)
  for (const p of (prompts ?? []).filter(x => x.selected)) console.log(`${String(p.rank).padStart(3)}. ${p.branded ? "[Name] " : "       "}${p.text}  (${p.intent ?? "–"})`)

  console.log("\n## Antworten je Modell")
  const byProvider = new Map<string, NonNullable<typeof answers>>()
  for (const a of answers ?? []) byProvider.set(a.provider, [...(byProvider.get(a.provider) ?? []), a])
  for (const [provider, list] of byProvider) {
    const ok = list.filter(a => !a.error)
    const errors = [...new Set(list.filter(a => a.error).map(a => a.error!.slice(0, 80)))]
    console.log(`${provider}: ${ok.length}/${list.length} ok, genannt ${ok.filter(a => a.mentioned).length}${errors.length ? ` · Fehler: ${errors.join(" | ")}` : ""}`)
  }

  const extras = (m?.extras ?? {}) as { shareOfVoice?: number | null; competitorMentions?: Record<string, number>; competitorSource?: string; suggestedCompetitors?: string[] }
  console.log("\n## Ergebnis")
  console.log(`Halo Score ${m?.halo_score ?? "–"} · KI ${m?.ai_score ?? "–"} · Mentions ${m?.mentions_score ?? "–"} · Citations ${m?.citations_score ?? "–"} · Sentiment ${m?.sentiment_score ?? "–"}`)
  console.log(`Share of Voice ${extras.shareOfVoice ?? "–"} % (Wettbewerber: ${extras.competitorSource ?? "–"})`)
  if (extras.suggestedCompetitors?.length) console.log(`Vorgeschlagene Wettbewerber: ${extras.suggestedCompetitors.join(", ")}`)
  console.log(`Nennungen Wettbewerber: ${JSON.stringify(extras.competitorMentions ?? {})}`)
  console.log(`Antworten ${result.answersOk}/${result.answersTotal} · Kosten $${result.costUsd.toFixed(4)} · Messung ${result.trackingMeasurementId}`)
}

main().catch(e => fail(e instanceof Error ? e.message : String(e)))
