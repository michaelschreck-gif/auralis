import { test } from "node:test"
import assert from "node:assert/strict"
import { groupByKind, personScores, promptCells, promptQuota, providersIn, readSources, sourceTable, type MeasurementScores } from "./tracking-view.ts"

const m = (topicId: string, createdAt: string, halo: number | null, extra: Partial<MeasurementScores> = {}): MeasurementScores => ({
  id: `${topicId}-${createdAt}`, topicId, trigger: "scheduled", createdAt,
  mentions: halo, citations: halo, sentiment: null, ai: halo, google: null, halo, ...extra,
})

test("Score der Person: jüngste Messung je aktivem Thema, gemittelt", () => {
  const s = personScores(
    [m("a", "2026-11-01", 10), m("a", "2026-12-01", 40), m("b", "2026-12-02", 60), m("x", "2026-12-03", 100)],
    ["a", "b"],
  )
  assert.equal(s.halo, 50)
  assert.equal(s.sentiment, null)
  assert.equal(s.measuredAt, "2026-12-02")
  assert.equal(s.latest.length, 2)
  assert.equal(personScores([], ["a"]).halo, null)
})

test("Prompt-Zellen: je Modell in fester Reihenfolge, fehlende leer", () => {
  const answers = [
    { id: "1", promptId: "p", provider: "perplexity", mentioned: true, position: 2, sentiment: null, error: null, ownCited: false },
    { id: "2", promptId: "p", provider: "chatgpt", mentioned: false, position: null, sentiment: null, error: null, ownCited: false },
    { id: "3", promptId: "q", provider: "claude", mentioned: false, position: null, sentiment: null, error: null, ownCited: false },
  ] as const
  const providers = providersIn([...answers])
  assert.deepEqual(providers, ["chatgpt", "perplexity", "claude"])
  const cells = promptCells("p", [...answers], providers)
  assert.equal(cells[0].answer?.id, "2")
  assert.equal(cells[1].answer?.position, 2)
  assert.equal(cells[2].answer, null)
})

test("Kontingent: frei = Rest, ohne Grenze null", () => {
  assert.deepEqual(promptQuota(97, 100), { used: 97, total: 100, free: 3 })
  assert.deepEqual(promptQuota(120, 100).free, 0)
  assert.equal(promptQuota(10, null).free, null)
})

test("Quellen: je Antwort einmal gezählt, www egal, eigene markiert, gruppiert", () => {
  const a1 = readSources([
    { url: "https://www.example.com/a", domain: "www.example.com", own: false },
    { url: "https://example.com/b", domain: "example.com", own: false },
    { url: "https://lena.de", domain: "lena.de", own: true },
  ])
  const a2 = readSources([{ url: "https://de.wikipedia.org/x", domain: "de.wikipedia.org" }, { bad: true }, null])
  const a3 = readSources([{ url: "https://example.com/c", domain: "example.com" }])
  assert.equal(readSources("x").length, 0)
  const rows = sourceTable([a1, a2, a3], d => (d.includes("wikipedia") ? "wikipedia" : "other"))
  assert.equal(rows[0].domain, "example.com")
  assert.equal(rows[0].answers, 2)
  assert.equal(rows[0].urls.length, 3)
  assert.ok(rows.find(r => r.domain === "lena.de")!.own)
  const groups = groupByKind(rows)
  assert.deepEqual(groups.map(g => g.kind), ["other", "wikipedia"])
  assert.ok(groups.every(g => g.rows.every(r => !r.own)))
})
