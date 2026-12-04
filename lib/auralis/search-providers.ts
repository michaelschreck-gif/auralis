/**
 * KI-Modelle MIT Websuche (Halo Tracking 2.0).
 *
 * Gegenstück zu providers.ts (Messung bis Dezember 2026, ohne Websuche):
 * Jeder Anbieter sucht im Netz wie die Verbraucher-Version und liefert
 * Antworttext plus strukturierte Quellen (url, title, domain), Tokens,
 * Anzahl Suchen und Kosten in USD.
 *
 *   chatgpt     OpenAI Responses API, Tool web_search, günstiges Reasoning-Modell
 *   gemini      Gemini generateContent, Grounding mit Google Search
 *   perplexity  Perplexity Agent API (/v1/agent), Tool web_search
 *   claude      Claude Messages API, Tool web_search (nur Halo Plus)
 *
 * Modelle und Preise: Stand 2026-12-01 aus den offiziellen Docs, siehe
 * search-pricing.ts. Die Antwort-Parser liegen in search-answers.ts.
 */

import Anthropic from "@anthropic-ai/sdk"
import { fetchWithRetry } from "./http-retry"
import {
  normalizeSources,
  parseClaudeResponse,
  parseGeminiResponse,
  parseOpenAIResponse,
  parsePerplexityResponse,
  type ParsedAnswer,
  type SourceRef,
} from "./search-answers"
import { searchCostUsd } from "./search-pricing"
import { SEARCH_SETTINGS } from "../halo/tracking-config"

export type SearchProviderId = "chatgpt" | "gemini" | "perplexity" | "claude"

export type SearchCallOptions = {
  /** System-Prompt (Sprache, Standort-Hinweis). */
  system: string
  /** ISO-3166-Alpha-2 für den Such-Standort (Markt). */
  country?: string
  /** Anderes Modell als der Standard (Kostentest, Vergleich). */
  model?: string
  maxTokens?: number
  /** Claude: Höchstzahl Suchen je Antwort (Standard CLAUDE_MAX_SEARCHES). */
  maxSearches?: number
  /** Perplexity: „fast“ = schnellere, günstigere Suche (1 $ statt 2,50 $ je 1.000). */
  searchType?: "fast"
}

export type SearchAnswer = ParsedAnswer & {
  provider: SearchProviderId
  model: string
  /** null = Preis des Modells unbekannt (search-pricing.ts ergänzen). */
  costUsd: number | null
  durationMs: number
}

export type SearchProvider = {
  id: SearchProviderId
  label: string
  /** Standard-Modell des Anbieters. */
  model: string
  isConfigured(): boolean
  /** Wirft bei Netzwerk-/Auth-Fehlern; der Aufrufer fängt je Antwort ab. */
  ask(prompt: string, options: SearchCallOptions): Promise<SearchAnswer>
}

/**
 * Antwortlänge wie in der bisherigen Messung (providers.ts, DEFAULT_MAX_TOKENS):
 * bei weniger wurden Listen abgeschnitten und weiter unten Genannte fielen raus.
 */
const DEFAULT_MAX_TOKENS = 2000
/** Höchstdauer eines Aufrufs; eine Messung mit Websuche dauert sonst zu lange. */
const CALL_TIMEOUT_MS = 90_000

async function timed(
  provider: SearchProviderId,
  model: string,
  run: () => Promise<ParsedAnswer>,
): Promise<SearchAnswer> {
  const started = Date.now()
  const parsed = await run()
  return {
    ...parsed,
    provider,
    model,
    costUsd: searchCostUsd(model, parsed.usage, parsed.searches, parsed.reportedCostUsd),
    durationMs: Date.now() - started,
  }
}

async function readJson(res: Response, label: string): Promise<unknown> {
  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    throw new Error(`${label} ${res.status}: ${errText.slice(0, 200)}`)
  }
  return res.json()
}

// ─── ChatGPT (OpenAI Responses API) ─────────────────────────────────────────

export const chatgptSearchProvider: SearchProvider = {
  id: "chatgpt",
  label: "ChatGPT",
  model: SEARCH_SETTINGS.chatgpt.model,
  isConfigured: () => !!process.env.OPENAI_API_KEY,
  ask(prompt, options) {
    const model = options.model ?? this.model
    return timed("chatgpt", model, async () => {
      const apiKey = process.env.OPENAI_API_KEY
      if (!apiKey) throw new Error("OPENAI_API_KEY missing")
      const res = await fetchWithRetry("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
        body: JSON.stringify({
          model,
          instructions: options.system,
          input: prompt,
          tools: [{
            type: "web_search",
            ...(options.country ? { user_location: { type: "approximate", country: options.country } } : {}),
          }],
          // Liefert alle gelesenen Seiten, nicht nur die zitierten.
          include: ["web_search_call.action.sources"],
          reasoning: { effort: "low" },
          max_output_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
        }),
      })
      return parseOpenAIResponse(await readJson(res, "OpenAI API"))
    })
  },
}

// ─── Gemini (Grounding mit Google Search) ───────────────────────────────────

/** Gemini liefert Weiterleitungs-Links; nur so lange auflösen, wie es schnell geht. */
const GROUNDING_REDIRECT = "vertexaisearch.cloud.google.com"
const REDIRECT_TIMEOUT_MS = 3_000

async function resolveRedirect(url: string): Promise<string> {
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(REDIRECT_TIMEOUT_MS) })
    return res.headers.get("location") || url
  } catch {
    return url
  }
}

/**
 * Ersetzt Gemini-Weiterleitungen durch die echte Seite (wichtig für den Abgleich
 * mit eigenen Profil-URLs wie LinkedIn). Schlägt es fehl, bleibt die Domain aus
 * dem Titel erhalten.
 */
async function resolveGroundingLinks(answer: ParsedAnswer): Promise<ParsedAnswer> {
  const urls = [...new Set([...answer.cited, ...answer.consulted].map(s => s.url).filter(u => u.includes(GROUNDING_REDIRECT)))]
  if (urls.length === 0) return answer
  const resolved = new Map(await Promise.all(urls.map(async u => [u, await resolveRedirect(u)] as const)))
  const fix = (list: SourceRef[]) =>
    normalizeSources(list.map(s => {
      const real = resolved.get(s.url)
      return real && real !== s.url ? { url: real, title: s.title, domain: "" } : s
    }))
  return { ...answer, cited: fix(answer.cited), consulted: fix(answer.consulted) }
}

export const geminiSearchProvider: SearchProvider = {
  id: "gemini",
  label: "Gemini",
  model: SEARCH_SETTINGS.gemini.model,
  isConfigured: () => !!process.env.GOOGLE_AI_API_KEY,
  ask(prompt, options) {
    const model = options.model ?? this.model
    return timed("gemini", model, async () => {
      const apiKey = process.env.GOOGLE_AI_API_KEY
      if (!apiKey) throw new Error("GOOGLE_AI_API_KEY missing")
      const send = (withThinkingLevel: boolean) =>
        fetchWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          // Schlüssel im Header statt in der URL, damit er nicht in Logs landet.
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: `${options.system} ${SEARCH_SETTINGS.gemini.extraInstruction}` }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: {
              maxOutputTokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
              // Denk-Tokens zählen gegen maxOutputTokens und kosten wie Ausgabe (siehe providers.ts).
              ...(withThinkingLevel ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
            },
          }),
        })
      let res = await send(true)
      // Kennt das Modell die Denkstufe nicht: einmal ohne, statt die Antwort zu verlieren.
      if (res.status === 400) res = await send(false)
      return resolveGroundingLinks(parseGeminiResponse(await readJson(res, "Gemini API")))
    })
  },
}

// ─── Perplexity (Agent API) ─────────────────────────────────────────────────

export const PERPLEXITY_AGENT_URL = "https://api.perplexity.ai/v1/agent"

/**
 * Ruft die Perplexity Agent API mit Websuche auf. Gemeinsam genutzt von der
 * Messung mit Quellen (hier) und vom bisherigen Provider in providers.ts.
 */
export async function callPerplexityAgent(
  prompt: string,
  options: { system: string; model: string; country?: string; maxTokens?: number; searchType?: "fast" },
): Promise<ParsedAnswer> {
  const apiKey = process.env.PERPLEXITY_API_KEY
  if (!apiKey) throw new Error("PERPLEXITY_API_KEY missing")
  const send = (withLocation: boolean) =>
    fetchWithRetry(PERPLEXITY_AGENT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      body: JSON.stringify({
        model: options.model,
        instructions: options.system,
        input: prompt,
        tools: [{
          type: "web_search",
          ...(options.searchType ? { search_type: options.searchType } : {}),
          ...(withLocation && options.country ? { user_location: { country: options.country } } : {}),
        }],
        max_output_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
      }),
    })
  let res = await send(true)
  // Wird der Standort abgelehnt: einmal ohne, damit die Messung nicht an einem Zusatz scheitert.
  if (res.status === 400 && options.country) res = await send(false)
  return parsePerplexityResponse(await readJson(res, "Perplexity API"))
}

export const perplexitySearchProvider: SearchProvider = {
  id: "perplexity",
  label: "Perplexity",
  model: SEARCH_SETTINGS.perplexity.model,
  isConfigured: () => !!process.env.PERPLEXITY_API_KEY,
  ask(prompt, options) {
    const model = options.model ?? this.model
    return timed("perplexity", model, () =>
      callPerplexityAgent(prompt, {
        system: options.system, model, country: options.country, maxTokens: options.maxTokens, searchType: options.searchType,
      }),
    )
  },
}

// ─── Claude (Messages API, Websuche) ────────────────────────────────────────

/** Höchstzahl Suchen je Antwort: jede kostet 0,01 $ (Vorgabe in lib/halo/tracking-config.ts). */
const CLAUDE_MAX_SEARCHES = SEARCH_SETTINGS.claude.maxSearches
/** Wie oft eine pausierte Antwort (stop_reason pause_turn) fortgesetzt wird. */
const CLAUDE_MAX_CONTINUATIONS = 2

export const claudeSearchProvider: SearchProvider = {
  id: "claude",
  label: "Claude",
  model: SEARCH_SETTINGS.claude.model,
  isConfigured: () => !!process.env.ANTHROPIC_API_KEY,
  ask(prompt, options) {
    const model = options.model ?? this.model
    return timed("claude", model, async () => {
      const apiKey = process.env.ANTHROPIC_API_KEY
      if (!apiKey) throw new Error("ANTHROPIC_API_KEY missing")
      const client = new Anthropic({ apiKey, timeout: CALL_TIMEOUT_MS })
      const tool: Anthropic.WebSearchTool20250305 = {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: options.maxSearches ?? CLAUDE_MAX_SEARCHES,
        ...(options.country ? { user_location: { type: "approximate", country: options.country } } : {}),
      }
      const messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt }]
      const blocks: Anthropic.ContentBlock[] = []
      let input = 0
      let output = 0
      let searches = 0
      for (let i = 0; i <= CLAUDE_MAX_CONTINUATIONS; i++) {
        const message = await client.messages.create({
          model,
          max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
          // Haiku 5.5 denkt standardmäßig; abgeschaltet bleibt das ganze Budget für die Antwort.
          thinking: { type: "disabled" },
          system: options.system,
          messages,
          tools: [tool],
        })
        blocks.push(...message.content)
        input += message.usage.input_tokens
        output += message.usage.output_tokens
        searches += message.usage.server_tool_use?.web_search_requests ?? 0
        if (message.stop_reason !== "pause_turn") break
        // Pausierte Antwort unverändert zurückschicken, dann läuft sie weiter.
        messages.push({ role: "assistant", content: message.content })
      }
      return parseClaudeResponse({
        content: blocks,
        usage: { input_tokens: input, output_tokens: output, server_tool_use: { web_search_requests: searches } },
      })
    })
  },
}

// ─── Registry ───────────────────────────────────────────────────────────────

export const ALL_SEARCH_PROVIDERS: SearchProvider[] = [
  chatgptSearchProvider,
  geminiSearchProvider,
  perplexitySearchProvider,
  claudeSearchProvider,
]
