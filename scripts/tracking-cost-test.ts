/**
 * Kostentest Halo Tracking 2.0 (Etappe 0) – nicht Teil des Builds.
 *
 * Schickt 50 realistische Prompts (5 Themen × 10, ca. 70 % ohne, 30 % mit Namen)
 * an alle Modelle mit Websuche und misst je Antwort Kosten, Dauer, Anzahl
 * Quellen und Fehler. Ergebnis: Markdown-Tabelle für den PR plus Rohdaten
 * (JSONL) in scripts/out/, dazu die Hochrechnung für Check und Halo Plus.
 *
 * KOSTET ECHTES GELD (ca. 2–3 $ für alle 200 Antworten). Ohne --run wird nur der
 * Plan mit grober Schätzung ausgegeben.
 *
 *   npm run cost-test                       # nur Plan
 *   npm run cost-test -- --run              # alle 50 Prompts × alle konfigurierten Modelle
 *   npm run cost-test -- --run --limit=5 --providers=perplexity,claude
 *   npm run cost-test -- --run --model.chatgpt=gpt-5.6-luna
 *
 * Schlüssel kommen aus der Umgebung (OPENAI_API_KEY, GOOGLE_AI_API_KEY,
 * PERPLEXITY_API_KEY, ANTHROPIC_API_KEY), z. B. per --env-file=.env.local
 * (im npm-Skript schon gesetzt).
 */

import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { ALL_SEARCH_PROVIDERS, type SearchAnswer, type SearchProvider, type SearchProviderId } from "../lib/auralis/search-providers"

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

/** Halo Plus: 100 Prompts; Check: 10 Prompts × 3 Modelle (ohne Claude). */
const PLUS_PROMPTS = 100
const CHECK_PROMPTS = 10
const CHECK_PROVIDERS: SearchProviderId[] = ["chatgpt", "gemini", "perplexity"]
const PLUS_BUDGET_USD = 5

/** Grobe Schätzung je Antwort für den Plan (ersetzt durch Messwerte, sobald --run läuft). */
const ROUGH_USD: Record<SearchProviderId, number> = { chatgpt: 0.012, gemini: 0.017, perplexity: 0.006, claude: 0.02 }

// ─── Argumente ───────────────────────────────────────────────────────────────

const args = process.argv.slice(2)
const arg = (name: string) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const RUN = args.includes("--run")
const LIMIT = Math.max(1, Math.min(PROMPTS.length, Number(arg("limit") ?? PROMPTS.length)))
const CONCURRENCY = Math.max(1, Number(arg("concurrency") ?? 4))
const wanted = arg("providers")?.split(",").map(s => s.trim()) ?? null
const modelOverride = (id: SearchProviderId) => arg(`model.${id}`)

const providers: SearchProvider[] = ALL_SEARCH_PROVIDERS.filter(p => !wanted || wanted.includes(p.id))
const prompts = PROMPTS.slice(0, LIMIT)

// ─── Auswertung ──────────────────────────────────────────────────────────────

type Row = {
  provider: SearchProviderId
  model: string
  prompt: string
  topic: string
  branded: boolean
  ok: boolean
  error?: string
  answer?: Omit<SearchAnswer, "text"> & { textLength: number; text: string }
  durationMs: number
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
function percentile(xs: number[], p: number) {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]
}
const usd = (n: number) => `$${n.toFixed(4)}`
const usd2 = (n: number) => `$${n.toFixed(2)}`
const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++])
  }))
}

async function measure(provider: SearchProvider): Promise<Row[]> {
  const model = modelOverride(provider.id) ?? provider.model
  const rows: Row[] = []
  let done = 0
  await pool(prompts, CONCURRENCY, async p => {
    const started = Date.now()
    try {
      const a = await provider.ask(p.text, { system: SYSTEM, country: COUNTRY, model })
      rows.push({
        provider: provider.id, model, prompt: p.text, topic: p.topic, branded: p.branded, ok: true,
        answer: { ...a, textLength: a.text.length }, durationMs: a.durationMs,
      })
    } catch (e) {
      rows.push({
        provider: provider.id, model, prompt: p.text, topic: p.topic, branded: p.branded, ok: false,
        error: (e instanceof Error ? e.message : String(e)).slice(0, 300), durationMs: Date.now() - started,
      })
    }
    done++
    process.stdout.write(`\r  ${provider.label}: ${done}/${prompts.length}`)
  })
  process.stdout.write("\n")
  return rows
}

function summarize(rows: Row[]) {
  const ok = rows.filter(r => r.ok && r.answer)
  const costs = ok.map(r => r.answer!.costUsd).filter((c): c is number => c !== null)
  const durations = ok.map(r => r.durationMs)
  return {
    total: rows.length,
    ok: ok.length,
    errorRate: rows.length ? (rows.length - ok.length) / rows.length : 0,
    unpriced: ok.length - costs.length,
    costPerAnswer: mean(costs),
    costTotal: costs.reduce((a, b) => a + b, 0),
    durationAvg: mean(durations),
    durationP90: percentile(durations, 90),
    cited: mean(ok.map(r => r.answer!.cited.length)),
    consulted: mean(ok.map(r => r.answer!.consulted.length)),
    withoutSources: ok.filter(r => r.answer!.consulted.length === 0).length,
    searches: mean(ok.map(r => r.answer!.searches)),
    tokensIn: mean(ok.map(r => r.answer!.usage.input)),
    tokensOut: mean(ok.map(r => r.answer!.usage.output)),
    textLength: mean(ok.map(r => r.answer!.textLength)),
    errors: [...new Set(rows.filter(r => !r.ok).map(r => r.error ?? ""))].slice(0, 3),
  }
}

// ─── Ablauf ──────────────────────────────────────────────────────────────────

async function main() {
  console.log(`Halo Tracking 2.0 – Kostentest: ${prompts.length} Prompts × ${providers.length} Modelle`)
  for (const p of providers) {
    const model = modelOverride(p.id) ?? p.model
    console.log(`  ${p.label.padEnd(11)} ${model.padEnd(24)} ${p.isConfigured() ? "Schlüssel da" : "SCHLÜSSEL FEHLT – wird übersprungen"}`)
  }
  const ready = providers.filter(p => p.isConfigured())

  if (!RUN) {
    const est = providers.reduce((a, p) => a + ROUGH_USD[p.id] * prompts.length, 0)
    console.log(`\nGrobe Schätzung für alle gewählten Modelle: ~${usd2(est)}. Zum Ausführen --run anhängen.`)
    return
  }
  if (ready.length === 0) throw new Error("Kein Modell konfiguriert – API-Schlüssel per --env-file mitgeben.")

  const rows: Row[] = []
  // Modelle nacheinander, Prompts je Modell parallel (Rate-Limits schonen).
  for (const p of ready) rows.push(...await measure(p))

  const byProvider = new Map(ready.map(p => [p.id, summarize(rows.filter(r => r.provider === p.id))]))
  const date = new Date().toISOString().slice(0, 10)
  const lines: string[] = []
  lines.push(`### Kostentest Halo Tracking 2.0 (${date})`, "")
  lines.push(`${prompts.length} Prompts (5 Themen, ${prompts.filter(p => p.branded).length} mit Namen), Markt DACH, je Prompt und Modell 1 Antwort.`, "")
  lines.push("| Modell | Antworten | Fehler | Kosten/Antwort | Kosten gesamt | Dauer Ø / P90 | Quellen zitiert Ø | Quellen gelesen Ø | ohne Quellen | Suchen Ø | Tokens ein/aus Ø |")
  lines.push("|---|---|---|---|---|---|---|---|---|---|---|")
  for (const p of ready) {
    const s = byProvider.get(p.id)!
    const model = rows.find(r => r.provider === p.id)?.model ?? p.model
    lines.push(`| ${p.label} (\`${model}\`) | ${s.ok}/${s.total} | ${(s.errorRate * 100).toFixed(0)} % | ${usd(s.costPerAnswer)}${s.unpriced ? ` (${s.unpriced} ohne Preis)` : ""} | ${usd(s.costTotal)} | ${sec(s.durationAvg)} / ${sec(s.durationP90)} | ${s.cited.toFixed(1)} | ${s.consulted.toFixed(1)} | ${s.withoutSources} | ${s.searches.toFixed(1)} | ${Math.round(s.tokensIn)} / ${Math.round(s.tokensOut)} |`)
  }

  const perAnswer = (id: SearchProviderId) => byProvider.get(id)?.costPerAnswer
  const plusModels = ready.map(p => p.id)
  const plus = plusModels.reduce((a, id) => a + (perAnswer(id) ?? 0) * PLUS_PROMPTS, 0)
  const check = CHECK_PROVIDERS.reduce((a, id) => a + (perAnswer(id) ?? 0) * CHECK_PROMPTS, 0)
  lines.push("", "**Hochrechnung je Konto und Monat (nur KI-Antworten, ohne Sentiment-Bewertung und Google/DataForSEO):**", "")
  lines.push(`- Halo Plus: ${PLUS_PROMPTS} Prompts × ${plusModels.length} Modelle (${plusModels.join(", ")}) = **${usd2(plus)}**${plusModels.length < 4 ? " – nicht alle vier KI-Modelle gemessen" : ""}; mit manueller Nachmessung (2 Läufe) ${usd2(plus * 2)}`)
  lines.push(`- Check: ${CHECK_PROMPTS} Prompts × ${CHECK_PROVIDERS.length} Modelle = **${usd2(check)}**`)
  lines.push(`- Rahmen Halo Plus: ≤ ~${usd2(PLUS_BUDGET_USD)} → ${plus <= PLUS_BUDGET_USD ? "eingehalten (1 Lauf)" : "**ÜBERSCHRITTEN – Michael fragen**"}`)
  const errs = ready.flatMap(p => byProvider.get(p.id)!.errors.map(e => `- ${p.label}: ${e}`))
  if (errs.length) lines.push("", "**Fehlermeldungen (Auszug):**", "", ...errs)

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
