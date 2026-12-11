import { test } from "node:test"
import assert from "node:assert/strict"
import { brandsAllowAccount, brandsConfig, brandsPublic } from "./brands-config.ts"
import { normalizeCompetitors, normalizeUrl, validateBrandStart } from "./brand-start.ts"
import { ambassadorStats, brandNextSteps, openSuggestions, shareOfVoice } from "./brand-view.ts"

test("Schalter HALO_BRANDS: aus, alle Konten, nur bestimmte Konten", () => {
  assert.equal(brandsAllowAccount(brandsConfig({}), "a"), false)
  const all = brandsConfig({ HALO_BRANDS: "1" })
  assert.equal(brandsAllowAccount(all, "a"), true)
  assert.equal(brandsAllowAccount(all, null), true)
  const some = brandsConfig({ HALO_BRANDS: "1", HALO_BRANDS_ACCOUNTS: " a , b" })
  assert.equal(brandsAllowAccount(some, "b"), true)
  assert.equal(brandsAllowAccount(some, "c"), false)
  // Neuer Nutzer ohne Konto: nur, wenn der Schalter für alle gilt.
  assert.equal(brandsAllowAccount(some, null), false)
  // Webseite: nur, wenn der Schalter für alle Konten gilt.
  assert.equal(brandsPublic(all), true)
  assert.equal(brandsPublic(some), false)
  assert.equal(brandsPublic(brandsConfig({})), false)
})

test("Marken-Assistent: Pflichtfelder, Adressen und Wettbewerber", () => {
  const ok = validateBrandStart({
    brandName: " Lumara Energie ", aliases: "Lumara", industry: "Energieversorger", websiteUrl: "lumara-energie.de",
    linkedinUrl: "https://www.linkedin.com/company/lumara", market: "dach", topics: ["Ökostrom", "ökostrom"],
    competitors: ["LichtBlick SE", "Lumara", "lichtblick", "Naturstrom AG"],
  }, 1)
  assert.deepEqual(ok, {
    ok: true,
    value: {
      brandName: "Lumara Energie", aliases: ["Lumara"], industry: "Energieversorger",
      websiteUrl: "https://lumara-energie.de", linkedinUrl: "https://www.linkedin.com/company/lumara",
      market: "dach", topics: ["Ökostrom"], competitors: ["LichtBlick", "Naturstrom"],
    },
  })
  const base = { brandName: "Lumara", market: "dach", topics: ["Ökostrom"] }
  assert.deepEqual(validateBrandStart({ ...base, brandName: "" }, 1), { ok: false, error: "brand_name" })
  assert.deepEqual(validateBrandStart({ ...base, websiteUrl: "kein url" }, 1), { ok: false, error: "website" })
  assert.deepEqual(validateBrandStart({ ...base, linkedinUrl: "https://xing.com/x" }, 1), { ok: false, error: "linkedin" })
  assert.deepEqual(validateBrandStart({ ...base, market: "mars" }, 1), { ok: false, error: "market" })
  assert.deepEqual(validateBrandStart({ ...base, topics: [] }, 1), { ok: false, error: "topic" })
  assert.equal(normalizeUrl(""), null)
  assert.equal(normalizeCompetitors(Array.from({ length: 9 }, (_, i) => `Marke ${i}`), []), false)
})

test("Share of Voice über alle Themen: nur Prompts ohne Namen, bestätigte Wettbewerber auch mit 0", () => {
  const sov = shareOfVoice([
    { error: null, branded: false, mentioned: true, competitors_mentioned: ["LichtBlick"] },
    { error: null, branded: false, mentioned: false, competitors_mentioned: ["LichtBlick", "Naturstrom"] },
    { error: null, branded: true, mentioned: true, competitors_mentioned: ["Polarstern"] },
    { error: "429", branded: false, mentioned: false, competitors_mentioned: [] },
  ], ["Polarstern"])
  assert.equal(sov.share, 25)
  assert.equal(sov.own, 1)
  assert.equal(sov.answers, 2)
  assert.deepEqual(sov.competitors.map(c => [c.name, c.mentions, c.share]), [["LichtBlick", 2, 50], ["Naturstrom", 1, 25], ["Polarstern", 0, 0]])
  assert.equal(shareOfVoice([]).share, null)
})

test("Ambassadors: Person zusammen mit Marke genannt", () => {
  const s = ambassadorStats([
    { text: "Maud Schock von Lumara Energie berät …", mentioned: true, error: null },
    { text: "Maud Schock ist Expertin.", mentioned: true, error: null },
    { text: "Lumara ist ein Versorger.", mentioned: false, error: null },
    { text: null, mentioned: false, error: "timeout" },
  ], ["Lumara Energie", "Lumara"])
  assert.deepEqual(s, { answers: 3, personMentioned: 2, together: 1 })
})

test("Offene Vorschläge ohne bestätigte und ohne Dubletten", () => {
  assert.deepEqual(openSuggestions([{ suggestedCompetitors: ["A", "B"] }, null, { suggestedCompetitors: ["b", "C", 3] }], ["a"]), ["B", "C"])
})

test("Nächste Schritte: höchstens drei, Wettbewerber zuerst", () => {
  assert.deepEqual(brandNextSteps({
    mentions: 20, citations: 10, sentiment: 80, share: 10, confirmedCompetitors: 0, ownSourcesConfigured: true, reviewSourcesCited: false,
  }), ["competitors", "mentions", "citations"])
  assert.deepEqual(brandNextSteps({
    mentions: 90, citations: 90, sentiment: 90, share: 60, confirmedCompetitors: 3, ownSourcesConfigured: true, reviewSourcesCited: true,
  }), [])
})
