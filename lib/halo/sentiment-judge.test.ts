import { test } from "node:test"
import assert from "node:assert/strict"
import { SENTIMENT_MAX_CHARS, buildSentimentRequest, parseSentiment } from "./sentiment-judge.ts"

test("Anfrage: festes Schema, Person und gekürzte Antwort", () => {
  const r = buildSentimentRequest("Maud Schock", "x".repeat(SENTIMENT_MAX_CHARS + 50))
  assert.match(r.system, /positive: the person is recommended/)
  assert.match(r.user, /^Person: Maud Schock/)
  assert.ok(r.user.length < SENTIMENT_MAX_CHARS + 100)
})

test("Antwort lesen: JSON mit Begründung, Unsinn ergibt null", () => {
  assert.deepEqual(parseSentiment('```json\n{"sentiment":"positive","reason":" Wird  empfohlen. "}\n```'), {
    sentiment: "positive", reason: "Wird empfohlen.",
  })
  assert.deepEqual(parseSentiment('{"sentiment":"negative"}'), { sentiment: "negative", reason: "" })
  assert.equal(parseSentiment('{"sentiment":"great"}'), null)
  assert.equal(parseSentiment("kaputt {"), null)
})

test("Anfrage für Marken: Skala mit Bewertungen und Vertrauen", () => {
  const r = buildSentimentRequest("Lumara Energie", "Lumara Energie ist gut bewertet.", "brand")
  assert.match(r.system, /portrays one specific brand or company/)
  assert.match(r.system, /poorly reviewed/)
  assert.match(r.user, /^Brand: Lumara Energie/)
})
