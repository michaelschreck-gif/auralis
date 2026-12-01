// lib/auralis/search-answers.test.ts
// Tests für Quellen und die Antwort-Parser der Modelle mit Websuche.

import { test } from "node:test"
import assert from "node:assert/strict"
import {
  domainOf,
  looksLikeDomain,
  normalizeSources,
  parseClaudeResponse,
  parseGeminiResponse,
  parseOpenAIResponse,
  parsePerplexityResponse,
} from "./search-answers.ts"
import { searchCostUsd } from "./search-pricing.ts"

test("domainOf: ohne www, klein, leer bei Unsinn", () => {
  assert.equal(domainOf("https://WWW.Handelsblatt.com/a?b=1"), "handelsblatt.com")
  assert.equal(domainOf("https://de.linkedin.com/in/max"), "de.linkedin.com")
  assert.equal(domainOf("kein link"), "")
})

test("looksLikeDomain", () => {
  assert.equal(looksLikeDomain("handelsblatt.com"), true)
  assert.equal(looksLikeDomain("Die 10 besten Berater"), false)
})

test("normalizeSources: Doppelte und leere raus, Domain aus URL", () => {
  const out = normalizeSources([
    { url: "https://www.example.com/a/", title: " A " },
    { url: "https://example.com/a#teil", title: "A2" },
    { url: "", title: "leer" },
    { url: "https://b.org/x", title: null },
  ])
  assert.deepEqual(out, [
    { url: "https://www.example.com/a/", title: "A", domain: "example.com" },
    { url: "https://b.org/x", title: "", domain: "b.org" },
  ])
})

test("normalizeSources: mitgelieferte Domain hat Vorrang (Gemini-Weiterleitung)", () => {
  const out = normalizeSources([{ url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc", title: "t3n.de", domain: "t3n.de" }])
  assert.equal(out[0].domain, "t3n.de")
})

test("OpenAI: Text, Zitate, gelesene Quellen, Suchen, Tokens", () => {
  const a = parseOpenAIResponse({
    output: [
      { type: "reasoning" },
      { type: "web_search_call", action: { type: "search", sources: [{ url: "https://a.de/1" }, { url: "https://b.de/2" }] } },
      { type: "web_search_call", action: { type: "open_page" } },
      {
        type: "message",
        content: [{
          type: "output_text",
          text: "Max Muster ist bekannt.",
          annotations: [{ type: "url_citation", url: "https://a.de/1", title: "A" }],
        }],
      },
    ],
    usage: { input_tokens: 5000, output_tokens: 400 },
  })
  assert.equal(a.text, "Max Muster ist bekannt.")
  assert.deepEqual(a.cited.map(s => s.domain), ["a.de"])
  assert.deepEqual(a.consulted.map(s => s.url), ["https://a.de/1", "https://b.de/2"])
  assert.equal(a.searches, 1)
  assert.deepEqual(a.usage, { input: 5000, output: 400 })
})

test("Gemini: Denk-Teile raus, Domain aus Titel, zitiert = in groundingSupports", () => {
  const a = parseGeminiResponse({
    candidates: [{
      content: { parts: [{ text: "Überlegung", thought: true }, { text: "Antwort " }, { text: "mit Namen." }] },
      groundingMetadata: {
        webSearchQueries: ["q1", "q2"],
        groundingChunks: [
          { web: { uri: "https://vertexaisearch.cloud.google.com/r/1", title: "handelsblatt.com" } },
          { web: { uri: "https://vertexaisearch.cloud.google.com/r/2", title: "linkedin.com" } },
        ],
        groundingSupports: [{ groundingChunkIndices: [1] }],
      },
    }],
    usageMetadata: { promptTokenCount: 100, toolUsePromptTokenCount: 900, candidatesTokenCount: 300, thoughtsTokenCount: 50 },
  })
  assert.equal(a.text, "Antwort mit Namen.")
  assert.deepEqual(a.cited.map(s => s.domain), ["linkedin.com"])
  assert.deepEqual(a.consulted.map(s => s.domain), ["handelsblatt.com", "linkedin.com"])
  assert.equal(a.searches, 2)
  assert.deepEqual(a.usage, { input: 1000, output: 350 })
})

test("Gemini: ohne Grounding keine Suche", () => {
  const a = parseGeminiResponse({ candidates: [{ content: { parts: [{ text: "x" }] } }] })
  assert.equal(a.searches, 0)
  assert.deepEqual(a.consulted, [])
})

test("Perplexity: Fußnoten raus, zitiert = per [web:N], Kosten laut Anbieter", () => {
  const a = parsePerplexityResponse({
    output: [
      { type: "search_results", results: [
        { id: 1, url: "https://a.de", title: "A" },
        { id: 2, url: "https://b.de", title: "B" },
        { id: 3, url: "https://c.de", title: "C" },
      ] },
      { type: "message", content: [{ type: "output_text", text: "Max Muster [web:2] berät Firmen [web:3]." }] },
    ],
    usage: { input_tokens: 3000, output_tokens: 500, tool_calls_details: { search_web: { invocation: 1 } }, cost: { total_cost: 0.0042 } },
  })
  assert.equal(a.text, "Max Muster berät Firmen.")
  assert.deepEqual(a.cited.map(s => s.domain), ["b.de", "c.de"])
  assert.equal(a.consulted.length, 3)
  assert.equal(a.searches, 1)
  assert.equal(a.reportedCostUsd, 0.0042)
})

test("Claude: Antwort nach der letzten Suche, Zitate, Fehlerobjekt im Suchergebnis", () => {
  const a = parseClaudeResponse({
    content: [
      { type: "text", text: "Ich suche kurz." },
      { type: "server_tool_use", name: "web_search" },
      { type: "web_search_tool_result", content: [{ type: "web_search_result", url: "https://a.de/x", title: "A" }] },
      { type: "server_tool_use", name: "web_search" },
      { type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
      { type: "text", text: "Max Muster ", citations: null },
      { type: "text", text: "ist Experte.", citations: [{ type: "web_search_result_location", url: "https://a.de/x", title: "A" }] },
    ],
    usage: { input_tokens: 8000, output_tokens: 300, server_tool_use: { web_search_requests: 2 } },
  })
  assert.equal(a.text, "Max Muster ist Experte.")
  assert.deepEqual(a.cited.map(s => s.url), ["https://a.de/x"])
  assert.equal(a.consulted.length, 1)
  assert.equal(a.searches, 2)
})

test("Claude: ohne Suche zählt der ganze Text", () => {
  const a = parseClaudeResponse({ content: [{ type: "text", text: "Direkte Antwort." }], usage: { input_tokens: 10, output_tokens: 5 } })
  assert.equal(a.text, "Direkte Antwort.")
  assert.equal(a.searches, 0)
})

test("searchCostUsd: Tokens + Suchen; gemeldete Kosten haben Vorrang; unbekannt = null", () => {
  // 5.000 × 0,10 $/M + 400 × 0,50 $/M + 1 × 0,01 $ = 0,0107 $
  assert.ok(Math.abs((searchCostUsd("gpt-6-luna", { input: 5000, output: 400 }, 1) ?? 0) - 0.0107) < 1e-9)
  assert.equal(searchCostUsd("perplexity/sonar", { input: 1, output: 1 }, 1, 0.004), 0.004)
  assert.equal(searchCostUsd("unbekannt", { input: 1, output: 1 }, 1), null)
})
