import { test } from "node:test"
import assert from "node:assert/strict"
import { buildCompetitorRequest, cleanCompetitorName, competitorsForMeasurement, parseCompetitors } from "./brand-competitors.ts"

test("Wettbewerber-Anfrage nennt Marke, Kategorie, Markt und schließt die Marke aus", () => {
  const r = buildCompetitorRequest({
    brandName: "Lumara Energie", ownNames: ["Lumara Energie"], topic: "Ökostrom", industry: "Energieversorger",
    language: "de", region: "deutschsprachigen Raum",
  })
  assert.match(r.user, /Lumara Energie \(Energieversorger\)/)
  assert.match(r.user, /Kategorie: Ökostrom/)
  assert.match(r.user, /nicht Lumara Energie selbst/)
})

test("Wettbewerber lesen: Rechtsform weg, eigene Namen und Duplikate raus, höchstens max", () => {
  const raw = 'Gern: ["LichtBlick SE", "Naturstrom AG", "lumara", "naturstrom", {"name":"Polarstern GmbH"}, 3, "X", "EWS Schönau"] '
  assert.deepEqual(parseCompetitors(raw, ["Lumara Energie", "Lumara"]), ["LichtBlick", "Naturstrom", "Polarstern", "EWS Schönau"])
  assert.deepEqual(parseCompetitors(raw, [], 2), ["LichtBlick", "Naturstrom"])
  assert.deepEqual(parseCompetitors("keine Liste", []), [])
  assert.equal(cleanCompetitorName("„Grünwerk GmbH & Co. KG“"), "Grünwerk")
})

test("Share of Voice: bestätigte Wettbewerber vor Vorschlägen", () => {
  assert.deepEqual(competitorsForMeasurement(["A"], ["B"]), { names: ["A"], source: "confirmed" })
  assert.deepEqual(competitorsForMeasurement([], ["B"]), { names: ["B"], source: "suggested" })
  assert.deepEqual(competitorsForMeasurement([], []), { names: [], source: "none" })
})
