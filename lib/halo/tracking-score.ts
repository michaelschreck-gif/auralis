/**
 * Halo Tracking 2.0: Kennzahlen je Thema (docs/tracking-2.0-konzept.md, „Kennzahlen“).
 *
 *   Mentions   Prompts ohne Namen: Anteil der Antworten mit Nennung, gewichtet nach Platz
 *   Citations  alle Prompts: Anteil der Antworten, die mindestens eine eigene Quelle zitieren
 *   Sentiment  Antworten, die die Person nennen: positiv 100, neutral 60, negativ 0
 *
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler); Gewichte
 * kommen vom Aufrufer aus lib/halo/tracking-config.ts.
 */

export type Sentiment = "positive" | "neutral" | "negative"

export type ScoredAnswer = {
  branded: boolean
  ok: boolean
  mentioned: boolean
  position: number | null
  ownCited: boolean
  sentiment: Sentiment | null
}

export type ScoreWeights = { mentions: number; citations: number; sentiment: number }

export type TopicScores = {
  mentions: number | null
  citations: number | null
  sentiment: number | null
  ai: number | null
  halo: number | null
}

/**
 * Gewicht einer Nennung nach Platz: 1. Platz 1,0, dann je Platz −0,15, ab Platz 5 0,4.
 * Ohne erkennbare Liste (Nennung im Fließtext) zählt sie wie Platz 2.
 */
export const PROSE_MENTION_WEIGHT = 0.85

export function positionWeight(position: number | null): number {
  if (position === null) return PROSE_MENTION_WEIGHT
  if (position <= 1) return 1
  if (position >= 5) return 0.4
  return Math.round((1 - (position - 1) * 0.15) * 100) / 100
}

const SENTIMENT_POINTS: Record<Sentiment, number> = { positive: 100, neutral: 60, negative: 0 }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const pct = (x: number | null) => (x === null ? null : Math.round(x * 100))

/**
 * Kennzahlen eines Themas. `googleAiOverview` (nur Halo Plus) zählt als zusätzliche
 * Antwort bei Mentions; null = keine Google-Messung oder Tarif ohne Google.
 */
export function scoreTopic(
  answers: ScoredAnswer[],
  options: { weights: ScoreWeights; googleWeight: number; googleScore: number | null; googleAiOverview?: boolean | null },
): TopicScores {
  const ok = answers.filter(a => a.ok)

  const mentionValues = ok.filter(a => !a.branded).map(a => (a.mentioned ? positionWeight(a.position) : 0))
  if (options.googleAiOverview !== undefined && options.googleAiOverview !== null) mentionValues.push(options.googleAiOverview ? 1 : 0)
  const mentions = pct(mean(mentionValues))

  const citations = pct(mean(ok.map(a => (a.ownCited ? 1 : 0))))

  const sentimentValues = ok.filter(a => a.mentioned && a.sentiment).map(a => SENTIMENT_POINTS[a.sentiment!])
  const sentimentMean = mean(sentimentValues)
  const sentiment = sentimentMean === null ? null : Math.round(sentimentMean)

  const ai = combine([
    [mentions, options.weights.mentions],
    [citations, options.weights.citations],
    // Ohne Nennung kein Sentiment: fällt weg, sein Gewicht geht auf die anderen über.
    [sentiment, options.weights.sentiment],
  ])

  const halo =
    ai === null ? null
    : options.googleWeight > 0 && options.googleScore !== null
      ? Math.round((1 - options.googleWeight) * ai + options.googleWeight * options.googleScore)
      : ai

  return { mentions, citations, sentiment, ai, halo }
}

/** Gewichteter Mittelwert; fehlende Werte fallen weg und ihr Gewicht wird verteilt. */
export function combine(parts: [number | null, number][]): number | null {
  const present = parts.filter((p): p is [number, number] => p[0] !== null)
  const total = present.reduce((a, [, w]) => a + w, 0)
  if (total === 0) return null
  return Math.round(present.reduce((a, [v, w]) => a + v * w, 0) / total)
}

// ─── Zusatzwerte (nicht im Score) ────────────────────────────────────────────

export type ExtraAnswer = {
  branded: boolean
  ok: boolean
  mentioned: boolean
  companyMentioned: boolean | null
  competitorsMentioned: string[]
  citedDomains: { domain: string; own: boolean }[]
}

export type TopicExtras = {
  /** Anteil der Nennungen der Person an allen Nennungen (Person + Wettbewerber) auf Prompts ohne Namen, 0–100. */
  shareOfVoice: number | null
  competitorMentions: Record<string, number>
  /** Anteil der Antworten, die das Unternehmen nennen (nur mit hinterlegtem Unternehmen), 0–100. */
  companyMentionRate: number | null
  /** Häufigste fremde Quellen: Domain, Zahl der Antworten, Art. */
  topForeignSources: { domain: string; answers: number; kind: SourceKind }[]
}

export function topicExtras(answers: ExtraAnswer[], competitorNames: string[] = []): TopicExtras {
  const ok = answers.filter(a => a.ok)
  const open = ok.filter(a => !a.branded)

  const competitorMentions: Record<string, number> = {}
  for (const a of open) for (const c of a.competitorsMentioned) competitorMentions[c] = (competitorMentions[c] ?? 0) + 1
  const own = open.filter(a => a.mentioned).length
  const others = Object.values(competitorMentions).reduce((x, y) => x + y, 0)
  const shareOfVoice = own + others > 0 ? Math.round((own / (own + others)) * 100) : null

  const withCompany = ok.filter(a => a.companyMentioned !== null)
  const companyMentionRate = withCompany.length ? Math.round((withCompany.filter(a => a.companyMentioned).length / withCompany.length) * 100) : null

  const counts = new Map<string, number>()
  for (const a of ok) {
    for (const d of new Set(a.citedDomains.filter(x => !x.own).map(x => x.domain))) counts.set(d, (counts.get(d) ?? 0) + 1)
  }
  const topForeignSources = [...counts.entries()]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, 10)
    .map(([domain, n]) => ({ domain, answers: n, kind: sourceKind(domain, competitorNames) }))

  return { shareOfVoice, competitorMentions, companyMentionRate, topForeignSources }
}

// ─── Eigene und fremde Quellen ───────────────────────────────────────────────

/** Seiten, auf denen viele Personen ein Profil haben: hier zählt das Profil (Pfad), nicht die Domain. */
const PROFILE_HOSTS = [
  "linkedin.com", "xing.com", "x.com", "twitter.com", "instagram.com", "facebook.com", "youtube.com",
  "medium.com", "github.com", "tiktok.com", "threads.net", "substack.com", "speakerhub.com",
]

export type OwnSource = { host: string; path: string | null }

function parseUrl(raw: string): { host: string; path: string } | null {
  const s = raw.trim()
  if (!s) return null
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    const host = u.hostname.toLowerCase().replace(/^(www|m|de|at|ch)\./, "")
    const path = decodeURIComponent(u.pathname).toLowerCase().replace(/\/+$/, "")
    return { host, path }
  } catch {
    return null
  }
}

const isProfileHost = (host: string) => PROFILE_HOSTS.some(h => host === h || host.endsWith(`.${h}`))

/** Eigene Quellen aus Website, LinkedIn und weiteren hinterlegten Seiten. */
export function ownSources(urls: (string | null | undefined)[]): OwnSource[] {
  const out: OwnSource[] = []
  for (const raw of urls) {
    if (!raw) continue
    const u = parseUrl(raw)
    if (!u) continue
    // Ein Profil ohne Pfad (z. B. nur „linkedin.com“) würde jede Seite des Netzwerks treffen.
    if (isProfileHost(u.host)) {
      if (u.path && u.path !== "/") out.push({ host: u.host, path: u.path })
    } else {
      out.push({ host: u.host, path: null })
    }
  }
  return out
}

/** Gehört die URL zu einer eigenen Quelle? Website: gleiche Domain inkl. Subdomains; Profil: gleicher Pfad oder darunter. */
export function isOwnSource(url: string, own: OwnSource[]): boolean {
  const u = parseUrl(url)
  if (!u) return false
  return own.some(o =>
    o.path === null
      ? u.host === o.host || u.host.endsWith(`.${o.host}`)
      : (u.host === o.host || u.host.endsWith(`.${o.host}`)) && (u.path === o.path || u.path.startsWith(`${o.path}/`)),
  )
}

export type SourceKind = "wikipedia" | "reddit" | "youtube" | "linkedin" | "social" | "review" | "competitor" | "other"

/**
 * Bewertungsportale als eigene Quellengruppe (Halo für Marken; offener Punkt, Vorschlag bis zu
 * Michaels Entscheidung). Liste hier pflegen.
 */
export const REVIEW_HOSTS = [
  "trustpilot.com", "trustedshops.de", "trustedshops.com", "provenexpert.com", "kununu.com", "glassdoor.com",
  "glassdoor.de", "yelp.com", "yelp.de", "g2.com", "capterra.com", "capterra.de", "omr.com", "ekomi.de",
  "golocal.de", "jameda.de", "check24.de", "idealo.de", "tripadvisor.com", "tripadvisor.de",
]

const SOCIAL_HOSTS = ["xing.com", "x.com", "twitter.com", "instagram.com", "facebook.com", "tiktok.com", "threads.net", "medium.com"]

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "")

/** Art einer fremden Quelle, Grundlage für Maßnahmen (Konzept: „Fremde Quellen“). */
export function sourceKind(domain: string, competitorNames: string[] = []): SourceKind {
  const d = domain.toLowerCase().replace(/^www\./, "")
  const on = (h: string) => d === h || d.endsWith(`.${h}`)
  if (on("wikipedia.org")) return "wikipedia"
  if (on("reddit.com")) return "reddit"
  if (on("youtube.com") || d === "youtu.be") return "youtube"
  if (on("linkedin.com")) return "linkedin"
  if (SOCIAL_HOSTS.some(on)) return "social"
  if (REVIEW_HOSTS.some(on)) return "review"
  const label = slug(d.split(".").slice(0, -1).join(""))
  if (label && competitorNames.some(n => { const s = slug(n); return s.length >= 4 && label.includes(s) })) return "competitor"
  return "other"
}
