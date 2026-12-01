// lib/auralis/search-answers.ts
// Antworten der KI-Modelle mit Websuche (Halo Tracking 2.0) in eine
// gemeinsame Form bringen: Antworttext, zitierte und gelesene Quellen,
// Tokens, Anzahl Suchen. Je Anbieter ein Parser für die Roh-JSON-Antwort;
// die Netzwerk-Aufrufe liegen in search-providers.ts.
// Reine Funktionen, keine Imports (damit die Tests ohne Build laufen).

/** Eine Quelle, die ein Modell genannt oder für die Antwort gelesen hat. */
export type SourceRef = {
  url: string
  title: string
  /** Hostname ohne „www.“, klein geschrieben ("" wenn unbekannt). */
  domain: string
}

export type ParsedAnswer = {
  text: string
  /** Quellen, auf die sich die Antwort ausdrücklich stützt (Zitate/Fußnoten). */
  cited: SourceRef[]
  /** Alle Quellen, die das Modell gefunden bzw. gelesen hat (meist mehr als zitiert). */
  consulted: SourceRef[]
  usage: { input: number; output: number }
  /** Ausgeführte Websuchen (Abrechnungseinheit). */
  searches: number
  /** Kosten laut Anbieter, falls er sie meldet (Perplexity). */
  reportedCostUsd?: number
}

// ─── Quellen ─────────────────────────────────────────────────────────────────

/** Hostname einer URL ohne „www.“; "" bei ungültiger URL. */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "")
  } catch {
    return ""
  }
}

/** Sieht ein Text wie ein Hostname aus (z. B. Gemini-Titel „handelsblatt.com“)? */
export function looksLikeDomain(text: string): boolean {
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(text.trim())
}

/** Vergleichsschlüssel: ohne Fragment und abschließenden Schrägstrich, Host klein, ohne www. */
function urlKey(url: string): string {
  try {
    const u = new URL(url)
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`
  } catch {
    return url.trim()
  }
}

type RawSource = { url?: string | null; title?: string | null; domain?: string | null }

/**
 * Vereinheitlicht eine Quellenliste: leere URLs und Doppelte (gleiche Seite)
 * raus, Reihenfolge bleibt. Eine mitgelieferte Domain hat Vorrang vor der
 * URL (Gemini liefert Weiterleitungs-URLs, die echte Domain steht im Titel).
 */
export function normalizeSources(list: RawSource[]): SourceRef[] {
  const seen = new Set<string>()
  const out: SourceRef[] = []
  for (const s of list) {
    const url = (s.url ?? "").trim()
    if (!url) continue
    const key = urlKey(url)
    if (seen.has(key)) continue
    seen.add(key)
    const given = (s.domain ?? "").trim().toLowerCase().replace(/^www\./, "")
    out.push({ url, title: (s.title ?? "").trim(), domain: given || domainOf(url) })
  }
  return out
}

// ─── OpenAI (Responses API, Tool web_search) ────────────────────────────────

type OpenAIResponse = {
  output?: {
    type?: string
    action?: { type?: string; sources?: { url?: string; title?: string }[] }
    content?: { type?: string; text?: string; annotations?: { type?: string; url?: string; title?: string }[] }[]
  }[]
  usage?: { input_tokens?: number; output_tokens?: number }
}

export function parseOpenAIResponse(json: unknown): ParsedAnswer {
  const r = (json ?? {}) as OpenAIResponse
  let text = ""
  let searches = 0
  const cited: RawSource[] = []
  const consulted: RawSource[] = []
  for (const item of r.output ?? []) {
    if (item.type === "web_search_call") {
      if (item.action?.type === "search") searches++
      for (const s of item.action?.sources ?? []) consulted.push(s)
    } else if (item.type === "message") {
      for (const c of item.content ?? []) {
        if (c.type !== "output_text") continue
        text += c.text ?? ""
        for (const a of c.annotations ?? []) if (a.type === "url_citation") cited.push(a)
      }
    }
  }
  const citedRefs = normalizeSources(cited)
  return {
    text,
    cited: citedRefs,
    consulted: normalizeSources([...consulted, ...cited]),
    usage: { input: r.usage?.input_tokens ?? 0, output: r.usage?.output_tokens ?? 0 },
    searches,
  }
}

// ─── Gemini (generateContent, Grounding mit Google Search) ──────────────────

type GeminiResponse = {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] }
    groundingMetadata?: {
      webSearchQueries?: string[]
      groundingChunks?: { web?: { uri?: string; title?: string; domain?: string } }[]
      groundingSupports?: { groundingChunkIndices?: number[] }[]
    }
  }[]
  usageMetadata?: {
    promptTokenCount?: number
    toolUsePromptTokenCount?: number
    candidatesTokenCount?: number
    thoughtsTokenCount?: number
  }
}

export function parseGeminiResponse(json: unknown): ParsedAnswer {
  const r = (json ?? {}) as GeminiResponse
  const cand = r.candidates?.[0]
  const text = (cand?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? "").join("")
  const gm = cand?.groundingMetadata
  const chunks: RawSource[] = (gm?.groundingChunks ?? []).map(c => {
    const title = c.web?.title ?? ""
    return { url: c.web?.uri, title, domain: c.web?.domain || (looksLikeDomain(title) ? title : "") }
  })
  const citedIdx = new Set<number>()
  for (const s of gm?.groundingSupports ?? []) for (const i of s.groundingChunkIndices ?? []) citedIdx.add(i)
  const queries = gm?.webSearchQueries?.length ?? 0
  const u = r.usageMetadata
  return {
    text,
    cited: normalizeSources(chunks.filter((_, i) => citedIdx.has(i))),
    consulted: normalizeSources(chunks),
    usage: {
      // Suchinhalt (toolUsePromptTokenCount) wird wie Eingabe abgerechnet, Denken wie Ausgabe.
      input: (u?.promptTokenCount ?? 0) + (u?.toolUsePromptTokenCount ?? 0),
      output: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0),
    },
    searches: queries > 0 ? queries : chunks.length > 0 ? 1 : 0,
  }
}

// ─── Perplexity (Agent API, Tool web_search) ────────────────────────────────

type PerplexityResponse = {
  output?: {
    type?: string
    results?: { id?: number; url?: string; title?: string }[]
    content?: { type?: string; text?: string }[]
  }[]
  usage?: {
    input_tokens?: number
    output_tokens?: number
    tool_calls_details?: { search_web?: { invocation?: number } }
    cost?: { total_cost?: number }
  }
}

/** Fußnoten im Antworttext, z. B. „[web:3]“. */
const PPLX_MARKER = /\[web:(\d+)\]/g

export function parsePerplexityResponse(json: unknown): ParsedAnswer {
  const r = (json ?? {}) as PerplexityResponse
  const results: { id?: number; url?: string; title?: string }[] = []
  let raw = ""
  let searchItems = 0
  for (const item of r.output ?? []) {
    if (item.type === "search_results") {
      searchItems++
      results.push(...(item.results ?? []))
    } else if (item.type === "message") {
      for (const c of item.content ?? []) if (c.type === "output_text") raw += c.text ?? ""
    }
  }
  const citedIds = new Set<number>()
  for (const m of raw.matchAll(PPLX_MARKER)) citedIds.add(Number(m[1]))
  const cost = r.usage?.cost?.total_cost
  return {
    // Fußnoten raus, damit Namenserkennung und Platz nicht gestört werden.
    text: raw.replace(/[ \t]*\[web:\d+\]/g, ""),
    cited: normalizeSources(results.filter(s => s.id !== undefined && citedIds.has(s.id))),
    consulted: normalizeSources(results),
    usage: { input: r.usage?.input_tokens ?? 0, output: r.usage?.output_tokens ?? 0 },
    searches: r.usage?.tool_calls_details?.search_web?.invocation ?? searchItems,
    ...(typeof cost === "number" ? { reportedCostUsd: cost } : {}),
  }
}

// ─── Claude (Messages API, Tool web_search) ─────────────────────────────────

type ClaudeBlock = {
  type?: string
  name?: string
  text?: string
  citations?: { type?: string; url?: string; title?: string }[] | null
  content?: unknown
}

type ClaudeResponse = {
  content?: ClaudeBlock[]
  usage?: { input_tokens?: number; output_tokens?: number; server_tool_use?: { web_search_requests?: number } | null }
}

export function parseClaudeResponse(json: unknown): ParsedAnswer {
  const r = (json ?? {}) as ClaudeResponse
  const blocks = r.content ?? []
  const consulted: RawSource[] = []
  const cited: RawSource[] = []
  let lastResult = -1
  let toolUses = 0
  blocks.forEach((b, i) => {
    if (b.type === "server_tool_use" && b.name === "web_search") toolUses++
    if (b.type === "web_search_tool_result") {
      lastResult = i
      // Bei einem Fehler ist content ein Objekt statt einer Liste.
      if (Array.isArray(b.content)) {
        for (const s of b.content as { url?: string; title?: string }[]) consulted.push(s)
      }
    }
    if (b.type === "text") {
      for (const c of b.citations ?? []) if (c.type === "web_search_result_location") cited.push(c)
    }
  })
  // Die eigentliche Antwort steht nach der letzten Suche („Ich suche kurz …“ davor zählt nicht).
  const textOf = (list: ClaudeBlock[]) => list.filter(b => b.type === "text").map(b => b.text ?? "").join("")
  const answer = textOf(blocks.slice(lastResult + 1))
  return {
    text: answer.trim() ? answer : textOf(blocks),
    cited: normalizeSources(cited),
    consulted: normalizeSources([...consulted, ...cited]),
    usage: { input: r.usage?.input_tokens ?? 0, output: r.usage?.output_tokens ?? 0 },
    searches: r.usage?.server_tool_use?.web_search_requests ?? toolUses,
  }
}
