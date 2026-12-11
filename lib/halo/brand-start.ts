/**
 * Halo für Marken, Etappe M2: Eingaben des Marken-Assistenten prüfen und bereinigen.
 * Fehler kommen als Code zurück; den Text je Sprache liefert lib/i18n/brands.ts.
 *
 * Reine Funktionen, keine Datenbank.
 */

import type { MarketId } from "../supabase/halo.types"
import { cleanCompetitorName, MAX_COMPETITORS } from "./brand-competitors"
import { normalizeTopics } from "./onboarding"
import { mentionsAnyName, normalizeBrandInput, subjectSearchNames, type BrandInput } from "./subject-names"

const MARKET_IDS: MarketId[] = ["dach", "us", "uk", "eu", "ca", "au", "global"]
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i
const MAX_URL_LENGTH = 300
/** Vorschläge im Assistenten (Konzept: 3–5). */
export const SUGGESTED_COMPETITORS = 5

export type BrandErrorCode =
  | "brand_name"
  | "brand_name_long"
  | "aliases_many"
  | "website"
  | "linkedin"
  | "market"
  | "topic"
  | "competitors_many"

export type BrandStartInput = BrandInput & {
  websiteUrl: string | null
  linkedinUrl: string | null
  market: MarketId
  topics: string[]
  competitors: string[]
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""
}

/** Adresse mit https:// ergänzen, wenn das Schema fehlt; null = leer, false = ungültig. */
export function normalizeUrl(raw: unknown): string | null | false {
  let s = clean(raw)
  if (!s) return null
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`
  return URL_RE.test(s) && s.length <= MAX_URL_LENGTH ? s : false
}

const BRAND_ERRORS: Record<string, BrandErrorCode> = {
  "Bitte gib den Namen der Marke an.": "brand_name",
  "Der Markenname ist zu lang.": "brand_name_long",
}

/** Fehlertext aus normalizeBrandInput als Code (übrige Fehler: zu viele Schreibweisen). */
export function brandInputError(message: string): BrandErrorCode {
  return BRAND_ERRORS[message] ?? "aliases_many"
}

/**
 * Wettbewerber: Rechtsform weg, ohne Dubletten und ohne die eigene Marke, höchstens
 * MAX_COMPETITORS. `ownNames` = Markenname, Schreibweisen, Domain.
 */
export function normalizeCompetitors(raw: unknown, ownNames: string[]): string[] | false {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,;\n]/) : []
  const out: string[] = []
  for (const r of list) {
    const name = cleanCompetitorName(clean(r)).slice(0, 120)
    if (name.length < 2) continue
    if (mentionsAnyName(name, ownNames)) continue
    if (out.some(o => o.toLowerCase() === name.toLowerCase())) continue
    out.push(name)
  }
  return out.length > MAX_COMPETITORS ? false : out
}

export function validateBrandStart(
  raw: Record<string, unknown>,
  maxTopics: number,
): { ok: true; value: BrandStartInput } | { ok: false; error: BrandErrorCode } {
  const brand = normalizeBrandInput({ brandName: raw.brandName, aliases: raw.aliases, industry: raw.industry })
  if (!brand.ok) return { ok: false, error: brandInputError(brand.error) }

  const websiteUrl = normalizeUrl(raw.websiteUrl)
  if (websiteUrl === false) return { ok: false, error: "website" }
  const linkedinUrl = normalizeUrl(raw.linkedinUrl)
  if (linkedinUrl === false || (linkedinUrl && !/linkedin\.com\//i.test(linkedinUrl))) return { ok: false, error: "linkedin" }

  const market = MARKET_IDS.find(m => m === raw.market)
  if (!market) return { ok: false, error: "market" }

  const topics = normalizeTopics(raw.topics, maxTopics)
  if (topics.length === 0) return { ok: false, error: "topic" }

  const ownNames = subjectSearchNames({
    kind: "brand", first_name: "", last_name: "", brand_name: brand.value.brandName,
    aliases: brand.value.aliases, website_url: websiteUrl,
  })
  const competitors = normalizeCompetitors(raw.competitors, ownNames)
  if (competitors === false) return { ok: false, error: "competitors_many" }

  return { ok: true, value: { ...brand.value, websiteUrl, linkedinUrl, market, topics, competitors } }
}

/** Kontoname eines Kontos, das mit einer Marke startet. */
export function brandAccountName(input: Pick<BrandInput, "brandName">): string {
  return input.brandName
}

