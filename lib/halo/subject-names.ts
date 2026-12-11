/**
 * Halo für Marken (Etappe M1): Messgegenstand = Person oder Marke, beide in `persons`
 * (Migration 20261210120000_brands.sql). Marken speichern '' in first_name/last_name;
 * Anzeige und Suche laufen über brand_name, aliases und die eigene Domain.
 *
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

import type { PersonRow, SubjectKind } from "../supabase/halo.types"

/** kind und brand_name sind Pflicht, damit jede Abfrage sie mitlädt (sonst hieße eine Marke ""). */
type NameFields = Pick<PersonRow, "first_name" | "last_name" | "kind" | "brand_name">

export function subjectKind(p: Partial<Pick<PersonRow, "kind">>): SubjectKind {
  return p.kind === "brand" ? "brand" : "person"
}

export function isBrand(p: Partial<Pick<PersonRow, "kind">>): boolean {
  return subjectKind(p) === "brand"
}

/** Name in Anzeige, Prompts und Antworten: Marke → Markenname, Person → Vor- und Nachname. */
export function subjectDisplayName(p: NameFields): string {
  if (p.kind === "brand") return (p.brand_name ?? "").trim()
  return `${p.first_name} ${p.last_name}`.trim()
}

/** Kürzer als das ist kein eigenständiger Suchname (z. B. „AI“ träfe zu viel). */
const MIN_NAME_LENGTH = 2

/** Host der eigenen Website ohne www, z. B. „entrenous.de“; null bei ungültiger URL. */
export function ownDomain(url: string | null | undefined): string | null {
  const s = (url ?? "").trim()
  if (!s) return null
  try {
    const host = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase().replace(/^www\./, "")
    return host.includes(".") ? host : null
  } catch {
    return null
  }
}

/**
 * Wonach in KI-Antworten gesucht wird. Person: der volle Name (Nachname als Ersatz
 * regelt der Analyzer). Marke: Markenname, Schreibweisen und eigene Domain, ohne Duplikate.
 */
export function subjectSearchNames(
  p: NameFields & Partial<Pick<PersonRow, "aliases" | "website_url">>,
): string[] {
  if (p.kind !== "brand") return [subjectDisplayName(p)].filter(Boolean)
  const out: string[] = []
  for (const raw of [p.brand_name, ...(p.aliases ?? []), ownDomain(p.website_url)]) {
    const n = (raw ?? "").replace(/\s+/g, " ").trim()
    if (n.length < MIN_NAME_LENGTH) continue
    if (out.some(o => o.toLowerCase() === n.toLowerCase())) continue
    out.push(n)
  }
  return out
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Erster Treffer eines der Namen als ganzes Wort (ohne Groß/Klein, Unicode-bewusst),
 * Index im Text oder -1. „Entrenous“ trifft „Entrenous GmbH“ und „entrenous.de“, aber nicht
 * „Entrenousberatung“; Leerzeichen im Namen dürfen auch Bindestriche sein („Lumara-Energie“).
 */
export function findNameIndex(text: string, names: string[]): number {
  let best = -1
  for (const name of names) {
    const n = name.trim().toLowerCase()
    if (n.length < MIN_NAME_LENGTH) continue
    const pattern = n.split(/\s+/).map(escapeRegExp).join("[\\s\\-\\u2010]+")
    const m = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "u").exec(text.toLowerCase())
    if (m && (best === -1 || m.index < best)) best = m.index
  }
  return best
}

export function mentionsAnyName(text: string, names: string[]): boolean {
  return findNameIndex(text, names) !== -1
}

/** Grenzen wie in der Migration (Checks auf persons). */
export const MAX_BRAND_NAME_LENGTH = 120
export const MAX_ALIASES = 5
export const MAX_INDUSTRY_LENGTH = 120

export type BrandInput = { brandName: string; aliases: string[]; industry: string | null }

/**
 * Prüft und bereinigt die Angaben einer Marke: Markenname Pflicht, Schreibweisen ohne
 * Duplikate und ohne den Markennamen selbst, höchstens MAX_ALIASES.
 */
export function normalizeBrandInput(raw: { brandName?: unknown; aliases?: unknown; industry?: unknown }):
  { ok: true; value: BrandInput } | { ok: false; error: string } {
  const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "")
  const brandName = clean(raw.brandName)
  if (brandName.length < MIN_NAME_LENGTH) return { ok: false, error: "Bitte gib den Namen der Marke an." }
  if (brandName.length > MAX_BRAND_NAME_LENGTH) return { ok: false, error: "Der Markenname ist zu lang." }
  const list = Array.isArray(raw.aliases) ? raw.aliases : typeof raw.aliases === "string" ? raw.aliases.split(/[,;\n]/) : []
  const aliases: string[] = []
  for (const a of list.map(clean)) {
    if (a.length < MIN_NAME_LENGTH || a.length > MAX_BRAND_NAME_LENGTH) continue
    const key = a.toLowerCase()
    if (key === brandName.toLowerCase() || aliases.some(x => x.toLowerCase() === key)) continue
    aliases.push(a)
  }
  if (aliases.length > MAX_ALIASES) return { ok: false, error: `Höchstens ${MAX_ALIASES} Schreibweisen.` }
  const industry = clean(raw.industry).slice(0, MAX_INDUSTRY_LENGTH) || null
  return { ok: true, value: { brandName, aliases, industry } }
}
