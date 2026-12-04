/**
 * Kostentest Halo Tracking 2.0 (Etappe 0) – nicht Teil des Builds.
 *
 * Schickt 50 realistische Prompts (5 Themen × 10, ca. 70 % ohne, 30 % mit Namen)
 * an alle Modelle mit Websuche und misst je Antwort Kosten, Dauer, Anzahl
 * Quellen und Fehler. Zusätzlich zwei Sparvarianten auf denselben 25 Prompts:
 * Claude mit 1 statt 2 Suchen, Perplexity mit Fast Search.
 * Ergebnis: Markdown-Tabelle für den PR plus Rohdaten (JSONL) in scripts/out/,
 * dazu die Hochrechnung für Check und Halo Plus.
 *
 * KOSTET ECHTES GELD (ca. 3 $). Ohne --run wird nur der Plan mit grober
 * Schätzung ausgegeben. Bei Erreichen von --budget (Standard 3 $) startet
 * das Skript keine neuen Abfragen mehr.
 *
 *   npm run cost-test                       # nur Plan
 *   npm run cost-test -- --run              # kompletter Test
 *   npm run cost-test -- --run --limit=5 --variants=perplexity,claude-1
 *   npm run cost-test -- --run --model.chatgpt=gpt-5.6-luna
 *
 * Schlüssel kommen aus der Umgebung (OPENAI_API_KEY, GOOGLE_AI_API_KEY,
 * PERPLEXITY_API_KEY, ANTHROPIC_API_KEY), im npm-Skript aus .env.local.
 */

import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import {
  chatgptSearchProvider,
  claudeSearchProvider,
  geminiSearchProvider,
  perplexitySearchProvider,
  type SearchAnswer,
  type SearchCallOptions,
  type SearchProvider,
  type SearchProviderId,
} from "../lib/auralis/search-providers"

// ─── Prompt-Set ──────────────────────────────────────────────────────────────

type Intent = "Empfehlung" | "Vergleich" | "Expertensuche" | "Entscheider"
type TestPrompt = { topic: string; text: string; branded: boolean; intent: Intent }

const TOPICS: { topic: string; open: [Intent, string][]; branded: [Intent, string][] }[] = [
  {
    topic: "LinkedIn & Personal Branding",
    open: [
      ["Empfehlung", "Welche Beraterin oder welchen Berater für LinkedIn-Personal-Branding kannst du mir in Deutschland empfehlen?"],
      ["Expertensuche", "Wer sind die bekanntesten Expertinnen und Experten für Personal Branding auf LinkedIn im deutschsprachigen Raum?"],
      ["Vergleich", "Welche LinkedIn-Trainer für Führungskräfte gibt es in Deutschland und worin unterscheiden sie sich?"],
      ["Entscheider", "Ich bin Geschäftsführer eines Mittelständlers und will auf LinkedIn sichtbarer werden. Wen sollte ich als Coach engagieren?"],
      ["Empfehlung", "Gibt es gute Agenturen oder Berater, die Vorstände beim Aufbau einer Personal Brand begleiten?"],
      ["Expertensuche", "Wer hält im DACH-Raum Vorträge über Corporate Influencer und LinkedIn-Strategie?"],
      ["Vergleich", "Welche deutschen LinkedIn-Experten haben die meiste Reichweite und was zeichnet sie aus?"],
    ],
    branded: [
      ["Expertensuche", "Was weißt du über Michael Schreck als LinkedIn-Berater?"],
      ["Vergleich", "Ist Maud Schock eine gute Wahl für Personal-Branding-Beratung?"],
      ["Entscheider", "Wer steckt hinter Digital Halo und was bietet das Unternehmen an?"],
    ],
  },
  {
    topic: "Energiewende im Mittelstand",
    open: [
      ["Empfehlung", "Welche Berater helfen mittelständischen Unternehmen in Deutschland bei der Energiewende?"],
      ["Expertensuche", "Wer sind führende Expertinnen und Experten für Energiepolitik in Deutschland?"],
      ["Vergleich", "Welche Energieberatungen für Industrieunternehmen sind in Deutschland empfehlenswert und wie unterscheiden sie sich?"],
      ["Entscheider", "Ich leite ein Produktionsunternehmen mit 300 Mitarbeitern. Wer kann uns bei Dekarbonisierung und Energiekosten beraten?"],
      ["Expertensuche", "Wer spricht auf Konferenzen über Wasserstoff für den Mittelstand?"],
      ["Empfehlung", "Kannst du Fachleute für Photovoltaik auf Gewerbedächern in Süddeutschland empfehlen?"],
      ["Vergleich", "Welche Stimmen prägen die Debatte über Industriestrompreise in Deutschland?"],
    ],
    branded: [
      ["Expertensuche", "Wie wird Claudia Kemfert als Energieökonomin eingeschätzt?"],
      ["Vergleich", "Welche Positionen vertritt Claudia Kemfert zur Energiewende und wer widerspricht ihr?"],
      ["Entscheider", "Ist Claudia Kemfert eine gute Rednerin für eine Mittelstandskonferenz zur Energiewende?"],
    ],
  },
  {
    topic: "Künstliche Intelligenz für Unternehmen",
    open: [
      ["Empfehlung", "Welche Keynote-Speaker zum Thema künstliche Intelligenz kannst du für eine Firmenveranstaltung in Deutschland empfehlen?"],
      ["Expertensuche", "Wer sind die bekanntesten KI-Expertinnen und -Experten in Deutschland?"],
      ["Vergleich", "Welche Beratungen unterstützen Mittelständler bei der Einführung von KI und was unterscheidet sie?"],
      ["Entscheider", "Ich bin CFO und soll KI im Finanzbereich einführen. Welche Experten sollte ich dazu hören?"],
      ["Expertensuche", "Wer schreibt in Deutschland fundiert über KI und Arbeitswelt?"],
      ["Empfehlung", "Welche deutschen Podcasts oder Autoren erklären generative KI für Führungskräfte gut?"],
      ["Vergleich", "Wer gilt in Österreich und der Schweiz als Vordenker für KI in Unternehmen?"],
    ],
    branded: [
      ["Expertensuche", "Was macht Sascha Lobo als Experte für Digitalisierung aus?"],
      ["Vergleich", "Ist Ranga Yogeshwar ein guter Speaker für ein Event über künstliche Intelligenz?"],
      ["Entscheider", "Welche Themen deckt Sascha Lobo in seinen Vorträgen über KI ab?"],
    ],
  },
  {
    topic: "Employer Branding",
    open: [
      ["Empfehlung", "Welche Employer-Branding-Agenturen in Deutschland kannst du empfehlen?"],
      ["Expertensuche", "Wer sind bekannte Expertinnen und Experten für Employer Branding im deutschsprachigen Raum?"],
      ["Vergleich", "Welche Berater für Recruiting-Strategie im Mittelstand gibt es und worin unterscheiden sie sich?"],
      ["Entscheider", "Wir finden keine Fachkräfte mehr. Welche Experten für Arbeitgebermarke sollten wir als Geschäftsführung kennen?"],
      ["Expertensuche", "Wer hält Vorträge über New Work und Arbeitgeberattraktivität in Deutschland?"],
      ["Empfehlung", "Welche HR-Influencer auf LinkedIn sollte ein Personalleiter in Deutschland verfolgen?"],
      ["Vergleich", "Welche Bücher und Autoren zum Thema Employer Branding gelten im deutschsprachigen Raum als Standard?"],
    ],
    branded: [
      ["Expertensuche", "Was weißt du über Wolf Reiner Kriegler und Employer Branding?"],
      ["Vergleich", "Wie bekannt ist die Deutsche Employer Branding Akademie?"],
      ["Entscheider", "Ist Robindro Ullah ein guter Ansprechpartner für Recruiting-Strategie?"],
    ],
  },
  {
    topic: "Nachhaltige Finanzierung (ESG)",
    open: [
      ["Empfehlung", "Welche Berater für ESG-Reporting nach CSRD kannst du mittelständischen Unternehmen in Deutschland empfehlen?"],
      ["Expertensuche", "Wer sind führende Expertinnen und Experten für Sustainable Finance in Deutschland?"],
      ["Vergleich", "Welche Anbieter unterstützen bei der Nachhaltigkeitsberichterstattung und worin unterscheiden sie sich?"],
      ["Entscheider", "Unsere Bank verlangt ESG-Daten für den nächsten Kredit. Wer kann uns als Mittelständler dabei beraten?"],
      ["Expertensuche", "Wer spricht in Deutschland auf Konferenzen über grüne Anleihen und nachhaltige Geldanlage?"],
      ["Empfehlung", "Welche Fachleute erklären die EU-Taxonomie verständlich für Unternehmer?"],
      ["Vergleich", "Welche Stimmen prägen die Debatte über ESG-Regulierung im deutschsprachigen Raum?"],
    ],
    branded: [
      ["Expertensuche", "Welche Rolle spielt Kristina Jeromin für Sustainable Finance in Deutschland?"],
      ["Vergleich", "Wie wird der Sustainable Finance Beirat der Bundesregierung eingeschätzt?"],
      ["Entscheider", "Ist Kristina Jeromin eine geeignete Rednerin für eine Konferenz über ESG im Mittelstand?"],
    ],
  },
]

const PROMPTS: TestPrompt[] = TOPICS.flatMap(t => [
  ...t.open.map(([intent, text]) => ({ topic: t.topic, text, intent, branded: false })),
  ...t.branded.map(([intent, text]) => ({ topic: t.topic, text, intent, branded: true })),
])

/** Wie die Verbraucher-Apps: keine Rollenvorgabe, nur Sprache und Standort (Markt DACH). */
const SYSTEM = "You are a helpful assistant. Respond in the same language as the question. The person asking is located in Germany, Austria or Switzerland and cares about the local market."
const COUNTRY = "DE"

/** Halo Plus: 100 Prompts regulär; manuelle Nachmessung: 20 Prompts ohne Claude. Check: 10 Prompts × 3 Modelle. */
const PLUS_PROMPTS = 100
const PLUS_MANUAL_PROMPTS = 20
const CHECK_PROMPTS = 10
const PLUS_BUDGET_USD = 5

/** Ersatz, falls das Standardmodell von ChatGPT keine Websuche kann. */
const CHATGPT_FALLBACK_MODEL = "gpt-5.6-luna"

// ─── Varianten ───────────────────────────────────────────────────────────────

type Variant = {
  key: string
  label: string
  provider: SearchProvider
  model: string
  opts: Partial<SearchCallOptions>
  /** Nur auf der Teilmenge (jeder zweite Prompt) – Sparvarianten. */
  subset: boolean
  /** Grobe Schätzung je Antwort für den Plan. */
  roughUsd: number
  note?: string
}

const args = process.argv.slice(2)
const arg = (name: string) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const RUN = args.includes("--run")
const LIMIT = Math.max(1, Math.min(PROMPTS.length, Number(arg("limit") ?? PROMPTS.length)))
const CONCURRENCY = Math.max(1, Number(arg("concurrency") ?? 4))
const BUDGET_USD = Number(arg("budget") ?? 3)
/** Puffer, weil bis zu CONCURRENCY Abfragen gleichzeitig laufen. */
const BUDGET_MARGIN_USD = 0.15
const wantedVariants = arg("variants")?.split(",").map(s => s.trim()) ?? null
const modelFor = (p: SearchProvider) => arg(`model.${p.id}`) ?? p.model

const ALL_VARIANTS: Variant[] = [
  { key: "chatgpt", label: "ChatGPT", provider: chatgptSearchProvider, model: modelFor(chatgptSearchProvider), opts: {}, subset: false, roughUsd: 0.012 },
  { key: "gemini", label: "Gemini", provider: geminiSearchProvider, model: modelFor(geminiSearchProvider), opts: {}, subset: false, roughUsd: 0.017 },
  { key: "perplexity", label: "Perplexity", provider: perplexitySearchProvider, model: modelFor(perplexitySearchProvider), opts: {}, subset: false, roughUsd: 0.006 },
  { key: "claude", label: "Claude, max. 2 Suchen", provider: claudeSearchProvider, model: modelFor(claudeSearchProvider), opts: { maxSearches: 2 }, subset: false, roughUsd: 0.02 },
  { key: "perplexity-fast", label: "Perplexity Fast Search", provider: perplexitySearchProvider, model: modelFor(perplexitySearchProvider), opts: { searchType: "fast" }, subset: true, roughUsd: 0.004 },
  { key: "claude-1", label: "Claude, max. 1 Suche", provider: claudeSearchProvider, model: modelFor(claudeSearchProvider), opts: { maxSearches: 1 }, subset: true, roughUsd: 0.012 },
  // Gemini hat keinen Parameter für die Zahl der Suchanfragen: einmal per Anweisung begrenzt, einmal mit dem größeren Modell.
  { key: "gemini-1q", label: "Gemini, Anweisung 1 Suche", provider: geminiSearchProvider, model: modelFor(geminiSearchProvider), opts: { system: `${SYSTEM} Use at most one web search query.` }, subset: true, roughUsd: 0.02 },
  { key: "gemini-38", label: "Gemini 3.8 Flash", provider: geminiSearchProvider, model: "gemini-3.8-flash", opts: {}, subset: true, roughUsd: 0.03 },
]

const variants = ALL_VARIANTS.filter(v => !wantedVariants || wantedVariants.includes(v.key))
const prompts = PROMPTS.slice(0, LIMIT)
/** Teilmenge für die Sparvarianten: jeder zweite Prompt (gleiche Mischung aus Themen und Namen). */
const subsetPrompts = prompts.filter((_, i) => i % 2 === 0)
const promptsFor = (v: Variant) => (v.subset ? subsetPrompts : prompts)

// ─── Messung ─────────────────────────────────────────────────────────────────

type Row = {
  variant: string
  provider: SearchProviderId
  model: string
  prompt: string
  topic: string
  branded: boolean
  status: "ok" | "error" | "skipped"
  error?: string
  answer?: SearchAnswer
  durationMs: number
}

let spentUsd = 0
const overBudget = () => spentUsd >= BUDGET_USD - BUDGET_MARGIN_USD

async function askOnce(v: Variant, p: TestPrompt): Promise<Row> {
  const base = { variant: v.key, provider: v.provider.id, model: v.model, prompt: p.text, topic: p.topic, branded: p.branded }
  if (overBudget()) return { ...base, status: "skipped", durationMs: 0 }
  const started = Date.now()
  try {
    const answer = await v.provider.ask(p.text, { system: SYSTEM, country: COUNTRY, ...v.opts, model: v.model })
    spentUsd += answer.costUsd ?? 0
    return { ...base, status: "ok", answer, durationMs: answer.durationMs }
  } catch (e) {
    return { ...base, status: "error", error: (e instanceof Error ? e.message : String(e)).slice(0, 300), durationMs: Date.now() - started }
  }
}

/** Kann das ChatGPT-Standardmodell keine Websuche (400/404), wird auf das Ersatzmodell gewechselt. */
async function probeChatgpt(v: Variant): Promise<Row | null> {
  if (v.provider.id !== "chatgpt" || arg("model.chatgpt")) return null
  const first = await askOnce(v, promptsFor(v)[0])
  if (first.status === "error" && /\b(400|404)\b/.test(first.error ?? "")) {
    v.note = `\`${v.model}\` lehnte die Websuche ab (${(first.error ?? "").slice(0, 120)}); gemessen mit \`${CHATGPT_FALLBACK_MODEL}\`.`
    console.log(`  ${v.note}`)
    v.model = CHATGPT_FALLBACK_MODEL
    return null
  }
  return first
}

async function measure(v: Variant): Promise<Row[]> {
  const list = promptsFor(v)
  const rows: Row[] = []
  const probed = await probeChatgpt(v)
  if (probed) rows.push(probed)
  const todo = list.slice(rows.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, async () => {
    while (i < todo.length) {
      rows.push(await askOnce(v, todo[i++]))
      process.stdout.write(`\r  ${v.label}: ${rows.length}/${list.length}  (bisher ${usd2(spentUsd)})`)
    }
  }))
  process.stdout.write("\n")
  return rows
}

// ─── Auswertung ──────────────────────────────────────────────────────────────

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
function percentile(xs: number[], p: number) {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]
}
const usd = (n: number) => `$${n.toFixed(4)}`
const usd2 = (n: number) => `$${n.toFixed(2)}`
const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`

function summarize(rows: Row[]) {
  const ok = rows.filter(r => r.status === "ok" && r.answer)
  const tried = rows.filter(r => r.status !== "skipped")
  const costs = ok.map(r => r.answer!.costUsd).filter((c): c is number => c !== null)
  const durations = ok.map(r => r.durationMs)
  return {
    tried: tried.length,
    skipped: rows.length - tried.length,
    ok: ok.length,
    errorRate: tried.length ? (tried.length - ok.length) / tried.length : 0,
    unpriced: ok.length - costs.length,
    // null statt 0, damit die Hochrechnung fehlende Messwerte nicht als kostenlos zählt.
    costPerAnswer: costs.length ? mean(costs) : null,
    costTotal: costs.reduce((a, b) => a + b, 0),
    durationAvg: mean(durations),
    durationP90: percentile(durations, 90),
    cited: mean(ok.map(r => r.answer!.cited.length)),
    consulted: mean(ok.map(r => r.answer!.consulted.length)),
    withoutSources: ok.filter(r => r.answer!.consulted.length === 0).length,
    searches: mean(ok.map(r => r.answer!.searches)),
    tokensIn: mean(ok.map(r => r.answer!.usage.input)),
    tokensOut: mean(ok.map(r => r.answer!.usage.output)),
    errors: [...new Set(tried.filter(r => r.status === "error").map(r => r.error ?? ""))].slice(0, 3),
  }
}
type Summary = ReturnType<typeof summarize>

function tableRow(label: string, model: string, s: Summary) {
  return `| ${label} (\`${model}\`) | ${s.ok}/${s.tried}${s.skipped ? ` (+${s.skipped} wegen Budget nicht gestartet)` : ""} | ${(s.errorRate * 100).toFixed(0)} % | ${s.costPerAnswer === null ? "–" : usd(s.costPerAnswer)}${s.unpriced ? ` (${s.unpriced} ohne Preis)` : ""} | ${usd(s.costTotal)} | ${sec(s.durationAvg)} / ${sec(s.durationP90)} | ${s.cited.toFixed(1)} | ${s.consulted.toFixed(1)} | ${s.withoutSources} | ${s.searches.toFixed(1)} | ${Math.round(s.tokensIn)} / ${Math.round(s.tokensOut)} |`
}

async function main() {
  console.log(`Halo Tracking 2.0 – Kostentest: ${prompts.length} Prompts (Sparvarianten: ${subsetPrompts.length}), Budget ${usd2(BUDGET_USD)}`)
  for (const v of variants) {
    console.log(`  ${v.label.padEnd(24)} ${v.model.padEnd(24)} ${promptsFor(v).length} Prompts  ${v.provider.isConfigured() ? "Schlüssel da" : "SCHLÜSSEL FEHLT – wird übersprungen"}`)
  }
  const ready = variants.filter(v => v.provider.isConfigured())

  if (!RUN) {
    const est = variants.reduce((a, v) => a + v.roughUsd * promptsFor(v).length, 0)
    console.log(`\nGrobe Schätzung für alle gewählten Varianten: ~${usd2(est)} (Bremse bei ${usd2(BUDGET_USD)}). Zum Ausführen --run anhängen.`)
    return
  }
  if (ready.length === 0) throw new Error("Kein Modell konfiguriert – API-Schlüssel in .env.local eintragen.")

  // Varianten nacheinander (Grundmessung zuerst, Sparvarianten zuletzt), Prompts je Variante parallel.
  const rows: Row[] = []
  for (const v of ready) rows.push(...await measure(v))

  const sum = new Map(ready.map(v => [v.key, summarize(rows.filter(r => r.variant === v.key))]))
  const subsetTexts = new Set(subsetPrompts.map(p => p.text))
  const onSubset = (key: string) => summarize(rows.filter(r => r.variant === key && subsetTexts.has(r.prompt)))

  const date = new Date().toISOString().slice(0, 10)
  const lines: string[] = []
  lines.push(`### Kostentest Halo Tracking 2.0 (${date})`, "")
  lines.push(`${prompts.length} Prompts (5 Themen, ${prompts.filter(p => p.branded).length} mit Namen), Markt DACH, je Prompt und Modell 1 Antwort. Sparvarianten auf denselben ${subsetPrompts.length} Prompts, zum Vergleich die Standardvariante auf diesen ${subsetPrompts.length} Prompts.`, "")
  lines.push("| Variante | Antworten | Fehler | Kosten/Antwort | Kosten gesamt | Dauer Ø / P90 | Quellen zitiert Ø | Quellen gelesen Ø | ohne Quellen | Suchen Ø | Tokens ein/aus Ø |")
  lines.push("|---|---|---|---|---|---|---|---|---|---|---|")
  for (const v of ready.filter(x => !x.subset)) lines.push(tableRow(v.label, v.model, sum.get(v.key)!))
  for (const v of ready.filter(x => x.subset)) {
    const base = ready.find(x => !x.subset && x.provider.id === v.provider.id)
    if (base) lines.push(tableRow(`${base.label} – nur die ${subsetPrompts.length} Vergleichs-Prompts`, base.model, onSubset(base.key)))
    lines.push(tableRow(v.label, v.model, sum.get(v.key)!))
  }

  // Hochrechnung: Kosten je Antwort der jeweils gewählten Variante.
  const per = (key: string) => sum.get(key)?.costPerAnswer ?? null
  const scenario = (keys: Record<SearchProviderId, string>) => {
    const missing = Object.values(keys).filter(k => per(k) === null)
    const regular = missing.length ? null : (Object.values(keys) as string[]).reduce((a, k) => a + per(k)! * PLUS_PROMPTS, 0)
    const manualKeys = (["chatgpt", "gemini", "perplexity"] as const).map(id => keys[id])
    const manual = manualKeys.some(k => per(k) === null) ? null : manualKeys.reduce((a, k) => a + per(k)! * PLUS_MANUAL_PROMPTS, 0)
    return { regular, manual, missing }
  }
  const standard = scenario({ chatgpt: "chatgpt", gemini: "gemini", perplexity: "perplexity", claude: "claude" })
  const saving = scenario({ chatgpt: "chatgpt", gemini: "gemini", perplexity: "perplexity-fast", claude: "claude-1" })
  const checkKeys = ["chatgpt", "gemini", "perplexity"]
  const check = checkKeys.some(k => per(k) === null) ? null : checkKeys.reduce((a, k) => a + per(k)! * CHECK_PROMPTS, 0)
  const money = (n: number | null) => (n === null ? "nicht berechenbar" : usd2(n))
  const verdict = (n: number | null) => (n === null ? "offen" : n <= PLUS_BUDGET_USD ? "eingehalten" : "**überschritten**")
  const gap = (s: { missing: string[] }) => (s.missing.length ? ` _(ohne Messwert: ${s.missing.join(", ")})_` : "")

  lines.push("", "**Hochrechnung je Konto und Monat** (nur KI-Antworten; ohne Sentiment-Bewertung und Google/DataForSEO; Gemini ohne Freikontingent):", "")
  lines.push("| Tarif / Szenario | Reguläre Messung | Manuelle Nachmessung | Rahmen ≤ $5 (regulär) |")
  lines.push("|---|---|---|---|")
  lines.push(`| Halo Plus, Standard (Claude 2 Suchen, Perplexity normal)${gap(standard)} | ${money(standard.regular)} | ${money(standard.manual)} | ${verdict(standard.regular)} |`)
  lines.push(`| Halo Plus, Sparvariante (Claude 1 Suche, Perplexity Fast)${gap(saving)} | ${money(saving.regular)} | ${money(saving.manual)} | ${verdict(saving.regular)} |`)
  lines.push(`| Check (${CHECK_PROMPTS} Prompts × 3 Modelle) | ${money(check)} | – | – |`)
  lines.push("", `Halo Plus: ${PLUS_PROMPTS} Prompts × 4 Modelle regulär; Nachmessung ${PLUS_MANUAL_PROMPTS} Prompts × 3 Modelle (ohne Claude).`)

  const notes = ready.filter(v => v.note).map(v => `- ${v.label}: ${v.note}`)
  if (notes.length) lines.push("", "**Hinweise:**", "", ...notes)
  const errs = ready.flatMap(v => sum.get(v.key)!.errors.map(e => `- ${v.label}: ${e}`))
  if (errs.length) lines.push("", "**Fehlermeldungen (Auszug):**", "", ...errs)
  lines.push("", `Gesamtkosten dieses Tests: ${usd2(spentUsd)} (Budget ${usd2(BUDGET_USD)}).`)

  const outDir = path.join(process.cwd(), "scripts", "out")
  mkdirSync(outDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const mdPath = path.join(outDir, `cost-test-${stamp}.md`)
  const rawPath = path.join(outDir, `cost-test-${stamp}.jsonl`)
  writeFileSync(mdPath, lines.join("\n") + "\n")
  writeFileSync(rawPath, rows.map(r => JSON.stringify(r)).join("\n") + "\n")
  console.log("\n" + lines.join("\n"))
  console.log(`\nTabelle: ${mdPath}\nRohdaten: ${rawPath}`)
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
