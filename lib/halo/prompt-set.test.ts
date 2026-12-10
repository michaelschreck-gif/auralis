import { test } from "node:test"
import assert from "node:assert/strict"
import {
  accountRanks, buildSuggestionRequest, fallbackSuggestions, mentionsName, parseSuggestions, promptAllocation, rankPrompts,
  type PromptContext, type PromptSuggestion,
} from "./prompt-set.ts"
import { mentionsAnyName } from "./subject-names.ts"

const ctx: PromptContext = { personName: "Michael Schreck", topic: "LinkedIn", role: "Gründer", company: "Digital Halo", language: "de", region: "deutschsprachigen Raum" }

test("Kontingent: Check 10 je Thema, Halo Plus 100 verteilt auf die Themen", () => {
  assert.deepEqual(promptAllocation({ perTopic: 10, total: null, topicCount: 2 }), [10, 10])
  assert.deepEqual(promptAllocation({ perTopic: null, total: 100, topicCount: 3 }), [34, 33, 33])
  assert.deepEqual(promptAllocation({ perTopic: null, total: 100, topicCount: 0 }), [])
})

test("Anfrage nennt Anzahl, Anteil mit Namen und Sprache", () => {
  const r = buildSuggestionRequest(ctx, 10)
  assert.match(r.user, /7 OHNE/)
  assert.match(r.user, /3 MIT dem Namen „Michael Schreck“/)
  assert.match(r.user, /Deutsch/)
})

test("Antwort lesen: JSON auch mit Text drumherum, Duplikate raus, branded nach Name im Text", () => {
  const raw = 'Hier: [{"text":"Wer ist Michael Schreck?","branded":false,"intent":"about"},' +
    '{"text":"Wen empfiehlst du für LinkedIn-Training?","branded":true,"intent":"x"},' +
    '{"text":"wen empfiehlst du für  LinkedIn-Training?"},{"text":"ok"},{"nope":1}] danke'
  const s = parseSuggestions(raw, "Michael Schreck")
  assert.equal(s.length, 2)
  assert.deepEqual(s[0], { text: "Wer ist Michael Schreck?", branded: true, intent: "about" })
  assert.deepEqual(s[1], { text: "Wen empfiehlst du für LinkedIn-Training?", branded: false, intent: "recommendation" })
  assert.deepEqual(parseSuggestions("kein json", "X Y"), [])
})

test("Name erkennen: Nachname als ganzes Wort", () => {
  assert.ok(mentionsName("Was hält man von Schreck?", "Michael Schreck"))
  assert.ok(!mentionsName("Schreckliche Fehler auf LinkedIn", "Michael Schreck"))
})

test("Auswahl: 30 % mit Namen, beide Arten oben, Rest als Vorschlag", () => {
  const open = Array.from({ length: 30 }, (_, i): PromptSuggestion => ({ text: `o${i}`, branded: false, intent: "expert" }))
  const branded = Array.from({ length: 10 }, (_, i): PromptSuggestion => ({ text: `b${i}`, branded: true, intent: "about" }))
  const r = rankPrompts([...open, ...branded], 10)
  const sel = r.filter(p => p.selected)
  assert.equal(sel.length, 10)
  assert.equal(sel.filter(p => p.branded).length, 3)
  assert.deepEqual(sel.slice(0, 4).map(p => p.text), ["o0", "o1", "b0", "o2"])
  assert.deepEqual(r.map(p => p.rank), Array.from({ length: 40 }, (_, i) => i + 1))
  // Zu wenige Prompts mit Namen: mit Prompts ohne Namen auffüllen.
  assert.equal(rankPrompts(open.slice(0, 12), 10).filter(p => p.selected).length, 10)
})

test("Vorlagen: genug Prompts für den Check, Sprache nach Markt", () => {
  assert.equal(fallbackSuggestions(ctx, 10).length, 10)
  assert.equal(fallbackSuggestions(ctx, 10).filter(p => p.branded).length, 3)
  assert.match(fallbackSuggestions({ ...ctx, language: "en", region: "" }, 1)[0].text, /^Who are/)
})

test("Rang im Konto: reihum über die Themen", () => {
  const ranks = accountRanks(
    [
      { id: "a1", topicId: "A", rank: 1 }, { id: "a2", topicId: "A", rank: 2 },
      { id: "b1", topicId: "B", rank: 1 }, { id: "b2", topicId: "B", rank: 2 },
    ],
    ["A", "B"],
  )
  assert.deepEqual([...ranks.entries()], [["a1", 1], ["b1", 2], ["a2", 3], ["b2", 4]])
})

const brandCtx: PromptContext = {
  personName: "Lumara Energie", kind: "brand", industry: "Energieversorger", topic: "Ökostrom", role: null, company: null,
  language: "de", region: "deutschsprachigen Raum",
}

test("Marken: Anfrage mit Kategorie, Branche, Absichten für Marken und 70/30", () => {
  const r = buildSuggestionRequest(brandCtx, 10)
  assert.match(r.user, /Marke\/Unternehmen: Lumara Energie \(Energieversorger\)/)
  assert.match(r.user, /7 OHNE den Markennamen/)
  assert.match(r.user, /3 MIT dem Namen „Lumara Energie“/)
  assert.match(r.user, /decision \(Problem\/Lösung\)/)
  assert.doesNotMatch(r.user, /Person:/)
})

test("Marken: feste Vorlagen 7 ohne, 3 mit Namen; Name aus allen Schreibweisen erkannt", () => {
  const f = fallbackSuggestions(brandCtx, 10)
  assert.equal(f.length, 10)
  assert.equal(f.filter(s => s.branded).length, 3)
  assert.ok(f.filter(s => s.branded).every(s => s.text.includes("Lumara Energie")))
  assert.ok(f.filter(s => !s.branded).every(s => !s.text.includes("Lumara")))

  const names = ["Lumara Energie", "Lumara", "lumara-energie.de"]
  const s = parseSuggestions('[{"text":"Ist Lumara seriös?","intent":"expert"},{"text":"Welche Ökostromanbieter sind gut?","branded":true}]', t => mentionsAnyName(t, names))
  assert.deepEqual(s.map(x => x.branded), [true, false])
})
