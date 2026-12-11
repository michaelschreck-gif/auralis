"use server"

import { after } from "next/server"
import { createHaloServerClient, createHaloServiceClient } from "@/lib/supabase/halo"
import { addCompetitors, ownedAccount, subjectCounts } from "@/lib/halo/brand-db"
import { brandAccountName, normalizeUrl, SUGGESTED_COMPETITORS, validateBrandStart, type BrandStartInput } from "@/lib/halo/brand-start"
import { brandsEnabledFor } from "@/lib/halo/brands-config"
import { notifyNewLead } from "@/lib/halo/leads"
import { createBrandWithTopics } from "@/lib/halo/people"
import { planOfAccount, planOfOwner } from "@/lib/halo/plan-db"
import { canAddSubject, planLimits } from "@/lib/halo/plans"
import { normalizeBrandInput, subjectSearchNames } from "@/lib/halo/subject-names"
import { suggestCompetitorsForNewBrand } from "@/lib/halo/tracking-measure"
import type { BrandFlowError } from "@/lib/i18n/brands"
import type { FrequencyType, MarketId } from "@/lib/supabase/halo.types"

/**
 * Halo für Marken, Etappe M2: Server Actions des Marken-Assistenten (hinter HALO_BRANDS).
 * Konto, Marke und Kategorien laufen mit der Sitzung des Nutzers (RLS prüft), die erste
 * Messung mit dem Service-Client (lib/halo/people.ts → createBrandWithTopics).
 * Fehler kommen als Code; den Text je Sprache liefert lib/i18n/brands.ts.
 */

export type BrandStartResult = { ok: true; brandId: string } | { ok: false; error: BrandFlowError }

const MARKETS: MarketId[] = ["dach", "us", "uk", "eu", "ca", "au", "global"]

async function sessionUser() {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  return { db, user }
}

/** Haiku schlägt 3–5 Wettbewerber vor; leere Liste, wenn das nicht klappt. */
export async function suggestCompetitors(raw: Record<string, unknown>): Promise<string[]> {
  const { db, user } = await sessionUser()
  if (!user) return []
  const account = await ownedAccount(db, user.id)
  if (!brandsEnabledFor(account?.id ?? null)) return []

  const brand = normalizeBrandInput({ brandName: raw.brandName, aliases: raw.aliases, industry: raw.industry })
  const topic = typeof raw.topic === "string" ? raw.topic.replace(/\s+/g, " ").trim().slice(0, 80) : ""
  const market = MARKETS.find(m => m === raw.market)
  if (!brand.ok || !topic || !market) return []
  const website = normalizeUrl(raw.websiteUrl)
  const ownNames = subjectSearchNames({
    kind: "brand", first_name: "", last_name: "", brand_name: brand.value.brandName, aliases: brand.value.aliases,
    website_url: website || null,
  })
  return suggestCompetitorsForNewBrand(
    createHaloServiceClient(),
    { brandName: brand.value.brandName, ownNames, topic, industry: brand.value.industry, market },
    SUGGESTED_COMPETITORS,
  )
}

async function createBrand(
  db: Awaited<ReturnType<typeof createHaloServerClient>>,
  accountId: string,
  input: BrandStartInput,
  frequency: FrequencyType,
): Promise<BrandStartResult> {
  const res = await createBrandWithTopics(db, createHaloServiceClient(), accountId, input, frequency)
  if (!res.ok) return { ok: false, error: "create_failed" }
  if (input.competitors.length) {
    const saved = await addCompetitors(db, res.brandId, input.market, input.competitors, input.topics)
    if (!saved.ok) console.error("[halo/brands] competitors not saved:", res.brandId, saved.error)
  }
  return { ok: true, brandId: res.brandId }
}

/**
 * Abschluss des Assistenten für neue Nutzer: Konto (falls noch keins), Marke, Kategorien,
 * bestätigte Wettbewerber, dann die erste Messung nach Tracking 2.0.
 */
export async function completeBrandStart(raw: Record<string, unknown>): Promise<BrandStartResult> {
  const { db, user } = await sessionUser()
  if (!user) return { ok: false, error: "auth" }

  const { data: owned } = await db.from("account_members").select("account_id").eq("user_id", user.id).eq("role", "owner").limit(1)
  let accountId = owned?.[0]?.account_id ?? null
  if (!brandsEnabledFor(accountId)) return { ok: false, error: "not_allowed" }

  const limits = planLimits(await planOfOwner(db, user.id))
  const parsed = validateBrandStart(raw, limits.topicsPerPerson)
  if (!parsed.ok) return parsed
  const input = parsed.value

  // Bestehendes eigenes Konto ohne Messgegenstand wiederverwenden (z. B. nach Abbruch), sonst neu anlegen.
  if (accountId) {
    const { count } = await db.from("persons").select("id", { count: "exact", head: true }).eq("account_id", accountId)
    if ((count ?? 0) > 0) return { ok: false, error: "account_ready" }
    await db.from("accounts").update({ type: "individual", name: brandAccountName(input) }).eq("id", accountId)
  } else {
    const { data: created, error } = await db.rpc("create_account", { p_type: "individual", p_name: brandAccountName(input) })
    if (error || !created) return { ok: false, error: "create_failed" }
    accountId = created
    after(() => notifyNewLead(user.id, { firstName: "Marke:", lastName: input.brandName, context: input.industry ?? "", topics: input.topics }))
  }

  const res = await createBrand(db, accountId, input, limits.frequency)
  // Angaben aus der Registrierung über /marken nicht erneut verwenden. Über die Admin-API,
  // nicht db.auth.updateUser: Das schreibt Sitzungs-Cookies (siehe completeQuickStart).
  if (res.ok) {
    await createHaloServiceClient().auth.admin.updateUserById(user.id, { user_metadata: { pending_check: null } }).catch(() => undefined)
  }
  return res
}

/** „+ Marke“ in einem bestehenden Konto (Owner), mit Tarifgrenze je Art. */
export async function addBrand(raw: Record<string, unknown>): Promise<BrandStartResult> {
  const { db, user } = await sessionUser()
  if (!user) return { ok: false, error: "auth" }
  const account = await ownedAccount(db, user.id)
  if (!account) return { ok: false, error: "not_found" }
  if (!brandsEnabledFor(account.id)) return { ok: false, error: "not_allowed" }

  const plan = await planOfAccount(db, account.id)
  const counts = await subjectCounts(db, account.id)
  if (!canAddSubject(plan, "brand", counts.brand, account.type)) return { ok: false, error: "limit" }
  const limits = planLimits(plan)
  const parsed = validateBrandStart(raw, limits.topicsPerPerson)
  if (!parsed.ok) return parsed

  return createBrand(db, account.id, parsed.value, limits.frequency)
}
