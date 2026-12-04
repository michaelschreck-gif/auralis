import { test } from "node:test"
import assert from "node:assert/strict"
import { SCORE_WEIGHTS, SEARCH_SETTINGS, TRACKING_PLANS, modelsForPrompt, trackingPlanFor } from "./tracking-config.ts"

test("Check: 10 Prompts je Thema, ChatGPT + Gemini + Perplexity, ohne Google und Nachmessung", () => {
  const p = trackingPlanFor("free")
  assert.equal(p.tier, "check")
  assert.equal(p.promptsPerTopic, 10)
  assert.equal(p.promptsEditable, false)
  assert.deepEqual(modelsForPrompt(p, 10), ["chatgpt", "gemini", "perplexity"])
  assert.equal(p.manual, null)
  assert.equal(p.googleWeight, 0)
})

test("Halo Plus: Gemini und Claude nur auf den 50 wichtigsten Prompts", () => {
  const p = trackingPlanFor("starter")
  assert.equal(p.promptsTotal, 100)
  assert.deepEqual(modelsForPrompt(p, 1), ["chatgpt", "perplexity", "gemini", "claude", "google-ai-overview"])
  assert.deepEqual(modelsForPrompt(p, 50), ["chatgpt", "perplexity", "gemini", "claude", "google-ai-overview"])
  assert.deepEqual(modelsForPrompt(p, 51), ["chatgpt", "perplexity", "google-ai-overview"])
})

test("Halo Plus: Nachmessung 20 Prompts ohne Claude, monatlich, 1 Runde", () => {
  const p = TRACKING_PLANS.plus
  assert.equal(p.rhythm, "monthly")
  assert.equal(p.rounds, 1)
  assert.deepEqual(p.manual, { perMonth: 1, topPrompts: 20, models: ["chatgpt", "gemini", "perplexity"] })
  assert.equal(p.googleWeight, 0.2)
})

test("Pro und Team messen wie Halo Plus", () => {
  assert.equal(trackingPlanFor("pro").tier, "plus")
  assert.equal(trackingPlanFor("enterprise").tier, "plus")
  assert.equal(trackingPlanFor(null).tier, "check")
})

test("Websuche: Claude 1 Suche, Gemini Flash-Lite mit Such-Anweisung; Gewichte 50/30/20", () => {
  assert.equal(SEARCH_SETTINGS.claude.maxSearches, 1)
  assert.equal(SEARCH_SETTINGS.gemini.model, "gemini-3.5-flash-lite")
  assert.match(SEARCH_SETTINGS.gemini.extraInstruction, /one web search/)
  assert.equal(SCORE_WEIGHTS.mentions + SCORE_WEIGHTS.citations + SCORE_WEIGHTS.sentiment, 1)
})
