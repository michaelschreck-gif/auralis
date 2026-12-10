// lib/auralis/analyzer.ts
// Takes a raw AI response + the target person's name and extracts
// structured visibility signals: was the person mentioned, how prominently,
// in what context, with what topics and sentiment?

export interface MentionSignal {
  mentioned: boolean
  position: number | null       // rank in the list (1 = first mentioned)
  contextSnippet: string | null // the sentence(s) surrounding the mention
  associatedTopics: string[]    // topics linked to the person in the response
  sentiment: "positive" | "neutral" | "negative" | "not_mentioned"
  citedSources: string[]        // any URLs or sources the AI referenced
}

export interface QueryResult {
  queryId: string
  queryType: string
  prompt: string
  rawResponse: string
  signal: MentionSignal
  weight: number
  /** Tokenverbrauch des Aufrufs, sofern der Anbieter ihn meldet (Kostenrechnung). */
  usage?: { input: number; output: number }
}

export interface VisibilityReport {
  personName: string
  topics: string[]
  queriedAt: string
  overallScore: number          // 0–100 composite visibility score
  mentionRate: number           // % of queries where person was mentioned
  averagePosition: number | null
  dominantTopics: string[]      // topics most associated with person across queries
  narratives: string[]          // key phrases used to describe the person
  queryResults: QueryResult[]
  scoreBreakdown: {
    presenceScore: number       // was the person mentioned at all?
    positionScore: number       // how early / prominently?
    contextScore: number        // how positively / authoritatively framed?
    topicAlignmentScore: number // do associated topics match desired topics?
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Bereinigt einen Such-Namen: entfernt Themen-Suffixe (alles nach —, –, ·, |,
 * oder " - ") und Flaggen-Emojis. So wird aus „Maud Schock — Personal Branding"
 * wieder „Maud Schock". Verhindert, dass ein generisches Themenwort als
 * (vermeintlicher) Nachname jede KI-Antwort als Treffer markiert.
 */
export function sanitizeTargetName(raw: string): string {
  let n = (raw ?? "").split(/[—–·|]/)[0]      // Suffix nach Trenner abschneiden
  n = n.replace(/\s+-\s+.*$/, "")              // " - Thema" (Bindestrich mit Spaces)
  n = n.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, "") // Flaggen-Emojis
  return n.trim()
}

/**
 * Findet das erste Vorkommen von `needle` in `haystack` (beide bereits lower-case)
 * als ganzes Wort — d.h. nicht innerhalb eines längeren Wortes. Gibt den Index
 * des Treffers zurück oder -1. Unicode-bewusst (\p{L}).
 */
function findWholeWord(haystackLower: string, needleLower: string): number {
  if (!needleLower) return -1
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needleLower)}(?![\\p{L}\\p{N}])`, "u")
  const m = re.exec(haystackLower)
  return m ? m.index : -1
}

/** Listenpunkt am Zeilenanfang: „1.“, „2)“, „-“, „*“, „•“ – auch nach „## “. */
const LIST_ITEM = /^([ \t]*)(?:#{1,6}[ \t]*)?(\d{1,2}[.)]|[-*•])[ \t]+/gm

/**
 * Platz der Nennung in einer Aufzählung (1 = erster Listenpunkt).
 * Gezählt werden nur Listenpunkte am Zeilenanfang bis einschließlich dem, in
 * dem der Name steht – und nur die oberste Ebene: Gibt es nummerierte Punkte,
 * zählen nur diese (Spiegelstriche darunter sind meist Beschreibungen), sonst
 * die Punkte mit der geringsten Einrückung. Ohne Aufzählung vor dem Namen: 1.
 * Weiter hinten als Platz 20 → null (nicht aussagekräftig).
 *
 * Früher wurde jedes „1.“ irgendwo im Text vor dem Namen gezählt plus 1 –
 * damit stand jede Person in Listen einen Platz zu weit hinten (Prüfset).
 */
export function listPosition(response: string, matchIndex: number): number | null {
  const items = [...response.matchAll(LIST_ITEM)].map(m => ({
    index: m.index ?? 0,
    indent: m[1].replace(/\t/g, "  ").length,
    numbered: /\d/.test(m[2]),
  }))
  if (items.length === 0) return 1
  const numbered = items.filter(i => i.numbered)
  const pool = numbered.length > 0 ? numbered : items
  const minIndent = Math.min(...pool.map(i => i.indent))
  const top = pool.filter(i => i.indent === minIndent)
  const position = Math.max(1, top.filter(i => i.index <= matchIndex).length)
  return position > 20 ? null : position
}

/**
 * Parses a single AI response to extract mention signals for a target person.
 * Uses simple but robust string matching — no AI needed for this step.
 */
export function extractMentionSignal(
  response: string,
  personName: string,
  queryId: string,
  weight: number,
  prompt: string,
  queryType: string,
  /**
   * Eigene Namenssuche statt Vor-/Nachname, z. B. für Marken (Markenname, Schreibweisen,
   * Domain; lib/halo/subject-names.ts): liefert den Index des ersten Treffers oder -1.
   */
  findName?: (response: string) => number,
): QueryResult {
  const lowerResponse = response.toLowerCase()

  let matchIndex: number
  if (findName) {
    matchIndex = findName(response)
  } else {
    // Themen-Suffix vom Namen entfernen (Defense-in-Depth, falls der Aufrufer
    // einen Schedule-Namen wie „Person — Thema" durchreicht).
    const cleanName = sanitizeTargetName(personName)
    const lowerName = cleanName.toLowerCase()

    // Split name into parts for partial matching (first name, last name)
    const nameParts = cleanName.split(/\s+/).filter(Boolean)
    const lastName = (nameParts[nameParts.length - 1] ?? "").toLowerCase()

    // Vollnamen als ganzes Wort suchen.
    const fullNameIndex = lowerName ? findWholeWord(lowerResponse, lowerName) : -1

    // Nachnamen-Fallback NUR wenn:
    //  - es einen echten Vor+Nachnamen gibt (>= 2 Teile), und
    //  - der Nachname distinktiv ist (>= 3 Zeichen).
    // So kann ein generisches Themenwort („Branding") nie als Nachname zünden.
    const lastNameEligible = nameParts.length >= 2 && lastName.length >= 3
    const lastNameIndex = lastNameEligible ? findWholeWord(lowerResponse, lastName) : -1
    matchIndex = fullNameIndex !== -1 ? fullNameIndex : lastNameIndex
  }

  const mentioned = matchIndex !== -1

  const position = mentioned && matchIndex !== -1 ? listPosition(response, matchIndex) : null

  // Extract context snippet (2 sentences around the mention)
  let contextSnippet: string | null = null
  if (mentioned && matchIndex !== -1) {
    const start = Math.max(0, matchIndex - 120)
    const end = Math.min(response.length, matchIndex + 300)
    contextSnippet = response.substring(start, end).trim()
    // Clean up: remove leading partial sentence
    const firstPeriod = contextSnippet.indexOf(". ")
    if (firstPeriod > 0 && firstPeriod < 60) {
      contextSnippet = contextSnippet.substring(firstPeriod + 2)
    }
  }

  // Simple sentiment heuristic based on surrounding words
  let sentiment: MentionSignal["sentiment"] = "not_mentioned"
  if (mentioned && contextSnippet) {
    const ctx = contextSnippet.toLowerCase()
    const positiveSignals = ["führend", "bekannt", "experte", "anerkannt", "empfehle", "herausragend", "authority", "leading", "renowned", "expert", "recommend", "top", "best"]
    const negativeSignals = ["kritisch", "umstritten", "problematisch", "controversial", "criticized"]
    const posCount = positiveSignals.filter(w => ctx.includes(w)).length
    const negCount = negativeSignals.filter(w => ctx.includes(w)).length
    if (negCount > posCount) sentiment = "negative"
    else if (posCount > 0) sentiment = "positive"
    else sentiment = "neutral"
  }

  // Extract associated topics (look for topic keywords near the name mention)
  const topicKeywords = [
    "AI", "KI", "Artificial Intelligence", "Strategie", "Strategy",
    "Leadership", "Transformation", "Digital", "Innovation", "Automation",
    "Machine Learning", "ChatGPT", "Prompt", "Beratung", "Consulting",
    "Speaker", "Autor", "Author", "LinkedIn", "Personal Brand",
    "Future of Work", "Change Management", "Entrepreneurship"
  ]
  const associatedTopics: string[] = []
  if (contextSnippet) {
    topicKeywords.forEach(topic => {
      if (contextSnippet!.toLowerCase().includes(topic.toLowerCase())) {
        associatedTopics.push(topic)
      }
    })
  }

  // Extract any URLs mentioned as sources
  const urlRegex = /https?:\/\/[^\s)]+/g
  const citedSources = response.match(urlRegex) ?? []

  return {
    queryId,
    queryType,
    prompt,
    rawResponse: response,
    weight,
    signal: {
      mentioned,
      position,
      contextSnippet,
      associatedTopics,
      sentiment,
      citedSources,
    },
  }
}

/**
 * Aggregates multiple query results into a single VisibilityReport
 * with a composite Halo Score.
 */
export function buildVisibilityReport(
  personName: string,
  topics: string[],
  queryResults: QueryResult[]
): VisibilityReport {
  const mentionedResults = queryResults.filter(r => r.signal.mentioned)
  const mentionRate = queryResults.length > 0
    ? mentionedResults.length / queryResults.length
    : 0

  // PRESENCE SCORE: weighted mention rate (0–100)
  const presenceScore = Math.round(
    queryResults.reduce((acc, r) => {
      return acc + (r.signal.mentioned ? r.weight * 100 : 0)
    }, 0)
  )

  // POSITION SCORE: how early in lists (0–100, lower position = higher score)
  const positions = mentionedResults
    .map(r => r.signal.position)
    .filter((p): p is number => p !== null)
  const avgPosition = positions.length > 0
    ? positions.reduce((a, b) => a + b, 0) / positions.length
    : null
  const positionScore = avgPosition !== null
    ? Math.max(0, Math.round(100 - (avgPosition - 1) * 15))
    : 0

  // CONTEXT SCORE: sentiment quality (0–100)
  const contextScore = Math.round(
    mentionedResults.reduce((acc, r) => {
      const s = r.signal.sentiment
      const sentimentValue = s === "positive" ? 100 : s === "neutral" ? 60 : s === "negative" ? 20 : 0
      return acc + (sentimentValue * r.weight) / mentionRate || 0
    }, 0)
  )

  // TOPIC ALIGNMENT SCORE: do mentioned topics match desired topics? (0–100)
  const allMentionedTopics = mentionedResults.flatMap(r => r.signal.associatedTopics)
  const desiredTopicsLower = topics.map(t => t.toLowerCase())
  const alignedTopics = allMentionedTopics.filter(t =>
    desiredTopicsLower.some(dt => t.toLowerCase().includes(dt) || dt.includes(t.toLowerCase()))
  )
  const topicAlignmentScore = Math.min(100, Math.round((alignedTopics.length / Math.max(topics.length, 1)) * 80 + (mentionRate * 20)))

  // COMPOSITE HALO SCORE
  const overallScore = Math.round(
    presenceScore * 0.35 +
    positionScore * 0.25 +
    contextScore * 0.25 +
    topicAlignmentScore * 0.15
  )

  // DOMINANT TOPICS: frequency count across all results
  const topicFrequency: Record<string, number> = {}
  allMentionedTopics.forEach(t => {
    topicFrequency[t] = (topicFrequency[t] ?? 0) + 1
  })
  const dominantTopics = Object.entries(topicFrequency)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([topic]) => topic)

  // NARRATIVES: extract key descriptive phrases from context snippets
  const narrativePatterns = [
    /(?:ist|ist ein|gilt als|bekannt als|einer der|eine der)\s+([^.,\n]{8,60})/gi,
    /(?:is a|is an|known as|considered a|one of the)\s+([^.,\n]{8,60})/gi,
  ]
  const narratives: string[] = []
  mentionedResults.forEach(r => {
    if (r.signal.contextSnippet) {
      narrativePatterns.forEach(pattern => {
        const matches = r.signal.contextSnippet!.matchAll(pattern)
        for (const match of matches) {
          if (match[1] && match[1].length > 8) {
            narratives.push(match[1].trim())
          }
        }
      })
    }
  })

  return {
    personName,
    topics,
    queriedAt: new Date().toISOString(),
    overallScore,
    mentionRate: Math.round(mentionRate * 100),
    averagePosition: avgPosition ? Math.round(avgPosition * 10) / 10 : null,
    dominantTopics,
    narratives: [...new Set(narratives)].slice(0, 6),
    queryResults,
    scoreBreakdown: {
      presenceScore,
      positionScore,
      contextScore,
      topicAlignmentScore,
    },
  }
}

// ─── Laufzeit-Invarianten (Plausibilitäts-Check vor dem Speichern) ────────────
//
// Dritte Verteidigungslinie (nach Fix + Tests): fängt AUCH unbekannte künftige
// Fehlerarten ab, indem ein fertiger Report gegen Plausibilitätsregeln geprüft
// wird, BEVOR er in die DB geschrieben wird. Der Maud-Bug (100/100, obwohl der
// Name in keiner Antwort vorkam) hätte hier sofort als Verstoß gefeuert.
//
// Bewusst NICHT-blockierend: Wir verwerfen den Report nicht (ein einzelner
// Fehlalarm soll keine Analyse killen), sondern liefern strukturierte Warnungen
// zurück, die der Aufrufer loggen kann (console.error / Audit-Log).

export type IntegrityViolation = {
  code:
    | "MENTION_WITHOUT_NAME"      // mentioned=true, aber Name steht nicht im Text
    | "PERFECT_SCORE_NO_EVIDENCE" // overallScore ~100, aber kein einziger echter Namenstreffer
    | "MENTIONRATE_PRESENCE_MISMATCH" // mentionRate > 0, aber presenceScore = 0 (oder umgekehrt)
    | "SCORE_OUT_OF_RANGE"        // ein Score liegt außerhalb 0–100
  message: string
  /** Bei Query-bezogenen Verstößen: die betroffene queryId. */
  queryId?: string
}

export type IntegrityResult = {
  ok: boolean
  violations: IntegrityViolation[]
}

/**
 * Prüft einen fertigen VisibilityReport auf Plausibilität.
 * `targetName` ist der tatsächlich gesuchte Name (Profilname bzw. Wettbewerber).
 */
export function validateReportIntegrity(
  report: VisibilityReport,
  targetName: string,
): IntegrityResult {
  const violations: IntegrityViolation[] = []
  const clean = sanitizeTargetName(targetName)
  const parts = clean.split(/\s+/).filter(Boolean)
  const lastName = (parts[parts.length - 1] ?? "").toLowerCase()
  const lastNameEligible = parts.length >= 2 && lastName.length >= 3
  const fullLower = clean.toLowerCase()

  // Hilfsfunktion: kommt der Name als ganzes Wort im Text vor?
  const nameInText = (text: string): boolean => {
    const t = (text ?? "").toLowerCase()
    if (fullLower && findWholeWord(t, fullLower) !== -1) return true
    if (lastNameEligible && findWholeWord(t, lastName) !== -1) return true
    return false
  }

  // Range-Checks
  const sb = report.scoreBreakdown
  const ranged: [string, number][] = [
    ["overallScore", report.overallScore],
    ["mentionRate", report.mentionRate],
    ["presenceScore", sb.presenceScore],
    ["positionScore", sb.positionScore],
    ["contextScore", sb.contextScore],
    ["topicAlignmentScore", sb.topicAlignmentScore],
  ]
  for (const [label, v] of ranged) {
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      violations.push({ code: "SCORE_OUT_OF_RANGE", message: `${label}=${v} liegt außerhalb 0–100` })
    }
  }

  // Pro Query: mentioned=true ⟹ Name muss im rawResponse stehen
  let evidencedMentions = 0
  for (const qr of report.queryResults ?? []) {
    if (qr.signal?.mentioned) {
      if (nameInText(qr.rawResponse)) {
        evidencedMentions++
      } else {
        violations.push({
          code: "MENTION_WITHOUT_NAME",
          message: `Query ${qr.queryId}: als „erwähnt" markiert, aber „${clean}" kommt im Antworttext nicht vor`,
          queryId: qr.queryId,
        })
      }
    }
  }

  // mentionRate vs. presenceScore Konsistenz
  if ((report.mentionRate > 0) !== (sb.presenceScore > 0)) {
    violations.push({
      code: "MENTIONRATE_PRESENCE_MISMATCH",
      message: `mentionRate=${report.mentionRate} aber presenceScore=${sb.presenceScore} — inkonsistent`,
    })
  }

  // Quasi-perfekter Score ohne einen einzigen belegten Treffer
  if (report.overallScore >= 90 && evidencedMentions === 0) {
    violations.push({
      code: "PERFECT_SCORE_NO_EVIDENCE",
      message: `overallScore=${report.overallScore}, aber kein einziger Treffer enthält „${clean}" im Antworttext`,
    })
  }

  return { ok: violations.length === 0, violations }
}
