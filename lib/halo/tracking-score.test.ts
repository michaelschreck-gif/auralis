import { test } from "node:test"
import assert from "node:assert/strict"
import {
  combine, isOwnSource, ownSources, positionWeight, scoreTopic, sourceKind, topicExtras, type ScoredAnswer,
} from "./tracking-score.ts"

const W = { mentions: 0.5, citations: 0.3, sentiment: 0.2 }
const a = (x: Partial<ScoredAnswer>): ScoredAnswer => ({
  branded: false, ok: true, mentioned: false, position: null, ownCited: false, sentiment: null, ...x,
})

test("Platzgewicht: 1. Platz 1,0, ab Platz 5 0,4, Fließtext wie Platz 2", () => {
  assert.equal(positionWeight(1), 1)
  assert.equal(positionWeight(2), 0.85)
  assert.equal(positionWeight(4), 0.55)
  assert.equal(positionWeight(5), 0.4)
  assert.equal(positionWeight(12), 0.4)
  assert.equal(positionWeight(null), 0.85)
})

test("Mentions nur auf Prompts ohne Namen, Citations auf allen, fehlgeschlagene Antworten zählen nicht", () => {
  const s = scoreTopic(
    [
      a({ mentioned: true, position: 1, ownCited: true, sentiment: "positive" }),
      a({ mentioned: false }),
      a({ branded: true, mentioned: true, ownCited: true, sentiment: "neutral" }),
      a({ ok: false, mentioned: true, position: 1 }),
    ],
    { weights: W, googleWeight: 0, googleScore: null },
  )
  assert.equal(s.mentions, 50) // (1 + 0) / 2
  assert.equal(s.citations, 67) // 2 von 3
  assert.equal(s.sentiment, 80) // (100 + 60) / 2
  assert.equal(s.ai, Math.round(0.5 * 50 + 0.3 * 67 + 0.2 * 80))
  assert.equal(s.halo, s.ai)
})

test("Ohne Nennung kein Sentiment: Gewicht geht auf Mentions und Citations über", () => {
  const s = scoreTopic([a({}), a({ ownCited: true })], { weights: W, googleWeight: 0, googleScore: null })
  assert.equal(s.mentions, 0)
  assert.equal(s.citations, 50)
  assert.equal(s.sentiment, null)
  assert.equal(s.ai, Math.round((0.3 * 50) / 0.8))
})

test("Halo Plus: 0,8 × KI + 0,2 × Google, KI-Übersicht als zusätzliche Antwort bei Mentions", () => {
  const s = scoreTopic([a({ mentioned: true, position: 1, sentiment: "positive", ownCited: true })], {
    weights: W, googleWeight: 0.2, googleScore: 50, googleAiOverview: false,
  })
  assert.equal(s.mentions, 50)
  assert.equal(s.ai, Math.round(0.5 * 50 + 0.3 * 100 + 0.2 * 100))
  assert.equal(s.halo, Math.round(0.8 * s.ai! + 0.2 * 50))
})

test("Halo Plus ohne Google-Messung: Halo Score = KI-Score; keine Antworten: alles leer", () => {
  // Mentions 0, Citations 100, kein Sentiment: (0 × 0,5 + 100 × 0,3) / 0,8 = 37,5
  assert.equal(scoreTopic([a({ ownCited: true })], { weights: W, googleWeight: 0.2, googleScore: null }).halo, 38)
  assert.deepEqual(scoreTopic([], { weights: W, googleWeight: 0.2, googleScore: 70 }), {
    mentions: null, citations: null, sentiment: null, ai: null, halo: null,
  })
  assert.equal(combine([[null, 1]]), null)
})

test("Eigene Quellen: Domain mit Subdomains, Profile nur über den Pfad", () => {
  const own = ownSources(["https://www.digital-halo.de", "linkedin.com/in/michaelschreck/", "https://linkedin.com", null, "kein url"])
  assert.equal(own.length, 2) // ungültige URL und LinkedIn ohne Profilpfad fallen weg
  assert.ok(isOwnSource("https://digital-halo.de/blog/x", own))
  assert.ok(isOwnSource("https://blog.digital-halo.de", own))
  assert.ok(isOwnSource("https://de.linkedin.com/in/michaelschreck", own))
  assert.ok(isOwnSource("https://www.linkedin.com/in/MichaelSchreck/recent-activity", own))
  assert.ok(!isOwnSource("https://www.linkedin.com/in/someone-else", own))
  assert.ok(!isOwnSource("https://digital-halo.de.evil.com", own))
})

test("Art fremder Quellen, Wettbewerber über den Namen in der Domain", () => {
  assert.equal(sourceKind("de.wikipedia.org"), "wikipedia")
  assert.equal(sourceKind("www.reddit.com"), "reddit")
  assert.equal(sourceKind("youtu.be"), "youtube")
  assert.equal(sourceKind("linkedin.com"), "linkedin")
  assert.equal(sourceKind("xing.com"), "social")
  assert.equal(sourceKind("saschalobo.com", ["Sascha Lobo"]), "competitor")
  assert.equal(sourceKind("spiegel.de", ["Sascha Lobo"]), "other")
})

test("Zusatzwerte: Share of Voice, Unternehmen, häufigste fremde Quellen", () => {
  const base = { ok: true, companyMentioned: null, citedDomains: [] as { domain: string; own: boolean }[] }
  const x = topicExtras(
    [
      { ...base, branded: false, mentioned: true, competitorsMentioned: ["A"], companyMentioned: true,
        citedDomains: [{ domain: "spiegel.de", own: false }, { domain: "spiegel.de", own: false }, { domain: "me.de", own: true }] },
      { ...base, branded: false, mentioned: false, competitorsMentioned: ["A", "B"], companyMentioned: false,
        citedDomains: [{ domain: "spiegel.de", own: false }, { domain: "wikipedia.org", own: false }] },
      { ...base, branded: true, mentioned: true, competitorsMentioned: ["C"] },
    ],
    [],
  )
  assert.equal(x.shareOfVoice, 25) // 1 von 1 + 3
  assert.deepEqual(x.competitorMentions, { A: 2, B: 1 })
  assert.equal(x.companyMentionRate, 50)
  assert.deepEqual(x.topForeignSources[0], { domain: "spiegel.de", answers: 2, kind: "other" })
  assert.equal(x.topForeignSources[1].kind, "wikipedia")
})

test("Halo für Marken: Bewertungsportale als eigene Quellengruppe", () => {
  assert.equal(sourceKind("de.trustpilot.com"), "review")
  assert.equal(sourceKind("www.kununu.com"), "review")
  assert.equal(sourceKind("provenexpert.com"), "review")
  assert.equal(sourceKind("example.com"), "other")
})

test("Halo für Marken: Share of Voice gegen Wettbewerber nur auf Prompts ohne Namen", () => {
  const base = { ok: true, companyMentioned: null, citedDomains: [] }
  const x = topicExtras([
    { ...base, branded: false, mentioned: true, competitorsMentioned: ["Naturstrom", "LichtBlick"] },
    { ...base, branded: false, mentioned: false, competitorsMentioned: ["Naturstrom"] },
    { ...base, branded: true, mentioned: true, competitorsMentioned: ["Naturstrom"] },
  ], ["Naturstrom", "LichtBlick"])
  // eigene Nennungen 1, Wettbewerber 3 → 25 %
  assert.equal(x.shareOfVoice, 25)
  assert.deepEqual(x.competitorMentions, { Naturstrom: 2, LichtBlick: 1 })
})
