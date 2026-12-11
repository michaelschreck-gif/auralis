"use client"

import { useEffect, useRef, useState } from "react"
import { addBrand, completeBrandStart, suggestCompetitors } from "@/app/start/brand-actions"
import { BRAND_TEXTS, bandLabel } from "@/lib/i18n/brands"
import type { Locale } from "@/lib/i18n/site"
import { bandFor } from "@/lib/halo/score"
import ScoreRing from "./ScoreRing"

export type WizardMarket = { id: string; flag: string; language: "de" | "en" }
export type BrandPrefill = { brandName: string; topics: string[]; market: string }

const inputCls =
  "w-full bg-[var(--h-input)] border border-[var(--h-line)] rounded-xl px-4 py-3 text-sm text-[var(--h-text)] placeholder-[var(--h-dim)] focus:outline-none focus:border-[#FA5935] focus:ring-1 focus:ring-[#FA5935]/20 transition-colors"
const primaryBtn =
  "h-btn h-btn--primary px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#FA5935] hover:bg-[#C8431F] text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
const ghostBtn = "px-4 py-2.5 rounded-lg text-sm text-[var(--h-muted)] hover:text-[var(--h-text)] transition-colors"
const chip = "inline-flex items-center gap-1.5 rounded-full bg-[var(--h-toggle)] text-white text-sm pl-3 pr-1.5 py-1"
const choice = (active: boolean) =>
  `text-left rounded-xl border px-3.5 py-3 transition-colors ${active ? "border-[#FA5935] bg-[var(--h-bad-bg)]/40" : "border-[var(--h-line)] hover:border-[var(--h-hover-line)]"}`

/** Nach so vielen Sekunden ohne Ergebnis: Hinweis und Link zur Marke. */
const SLOW_SECONDS = 360
const POLL_MS = 4000
const HINT_SECONDS = 8

function Field({ id, label, children, help }: { id: string; label: string; children: React.ReactNode; help?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs text-[var(--h-muted)] font-medium" htmlFor={id}>{label}</label>
      {children}
      {help && <p className="text-[11px] text-[var(--h-dim)]">{help}</p>}
    </div>
  )
}

/**
 * Halo für Marken, Etappe M2: Assistent für eine Marke (hinter HALO_BRANDS).
 * Schritte: Marke → Region → Kategorie → Wettbewerber, dann erste Messung nach Tracking 2.0.
 * `mode` "start": neues Konto (/start); "addBrand": weitere Marke im Konto (/personen/neu?kind=brand).
 */
export default function BrandWizard({
  locale,
  markets,
  maxTopics,
  mode = "start",
  defaultMarket = "dach",
  onBack,
  prefill = null,
}: {
  locale: Locale
  markets: WizardMarket[]
  maxTopics: number
  mode?: "start" | "addBrand"
  defaultMarket?: string
  /** Zurück zur Auswahl Person/Marke. */
  onBack?: () => void
  /** Angaben aus der Registrierung über /marken. */
  prefill?: BrandPrefill | null
}) {
  const t = BRAND_TEXTS[locale]
  const w = t.wizard
  const [step, setStep] = useState(0)
  const [brandName, setBrandName] = useState(prefill?.brandName ?? "")
  const [aliases, setAliases] = useState("")
  const [websiteUrl, setWebsiteUrl] = useState("")
  const [linkedinUrl, setLinkedinUrl] = useState("")
  const [industry, setIndustry] = useState("")
  const [market, setMarket] = useState(defaultMarket)
  const [topics, setTopics] = useState<string[]>(prefill?.topics.slice(0, maxTopics) ?? [])
  const [topicDraft, setTopicDraft] = useState("")
  const [competitors, setCompetitors] = useState<string[]>([])
  const [competitorDraft, setCompetitorDraft] = useState("")
  const [suggesting, setSuggesting] = useState(false)
  const [suggestedFor, setSuggestedFor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Messphase
  const [brandId, setBrandId] = useState<string | null>(null)
  const [result, setResult] = useState<{ done: boolean; score: number | null } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const startedAt = useRef(0)

  const allTopics = topicDraft.trim() ? [...topics, topicDraft.trim()] : topics

  function addTo(list: string[], raw: string, max: number, set: (v: string[]) => void, clear: () => void) {
    const v = raw.replace(/\s+/g, " ").trim()
    if (!v || list.length >= max || list.some(x => x.toLowerCase() === v.toLowerCase())) return
    set([...list, v])
    clear()
  }

  function canContinue(): boolean {
    if (step === 0) return brandName.trim().length >= 2
    if (step === 1) return market !== ""
    if (step === 2) return allTopics.length > 0
    return true
  }

  // Beim Wechsel auf „Wettbewerber“ einmal je Marke und Kategorie Vorschläge holen.
  async function goNext() {
    setError(null)
    if (step === 2) {
      const finalTopics = allTopics.slice(0, maxTopics)
      setTopics(finalTopics)
      setTopicDraft("")
      const key = [brandName, aliases, websiteUrl, industry, market, finalTopics[0]].join("|").toLowerCase()
      setStep(3)
      if (suggestedFor !== key) {
        setSuggestedFor(key)
        setSuggesting(true)
        const names = await suggestCompetitors({ brandName, aliases, websiteUrl, industry, market, topic: finalTopics[0] }).catch(() => [])
        setSuggesting(false)
        setCompetitors(names)
      }
      return
    }
    setStep(step + 1)
  }

  async function submit() {
    setSubmitting(true)
    setError(null)
    const draft = competitorDraft.trim()
    const payload = {
      brandName, aliases, websiteUrl, linkedinUrl, industry, market, topics: allTopics,
      competitors: draft ? [...competitors, draft] : competitors,
    }
    const res = await (mode === "addBrand" ? addBrand(payload) : completeBrandStart(payload)).catch(() => ({ ok: false as const, error: "create_failed" as const }))
    setSubmitting(false)
    if (!res.ok) {
      setError(t.errors[res.error])
      return
    }
    startedAt.current = Date.now()
    setBrandId(res.brandId)
  }

  // Auf die erste Messung warten (läuft per after() auf dem Server).
  const waiting = brandId !== null && !result?.done
  useEffect(() => {
    if (!waiting || !brandId) return
    const poll = setInterval(async () => {
      const r = await fetch(`/api/persons/${brandId}/tracking-status`, { cache: "no-store" }).catch(() => null)
      if (r?.ok) {
        const j = await r.json()
        if (j.done) setResult({ done: true, score: j.score })
      }
    }, POLL_MS)
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - startedAt.current) / 1000)), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [waiting, brandId])

  // ─── Messphase / Ergebnis ──────────────────────────────────────────────────
  if (brandId) {
    const p = t.progress
    if (result?.done) {
      const band = result.score === null ? null : bandFor(result.score)
      return (
        <div className="text-center py-4">
          {result.score !== null ? (
            <>
              <span className="h-eyebrow text-xs font-semibold uppercase tracking-wider text-[#FA5935]">{t.score.eyebrow}</span>
              <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)] mt-2">{p.doneTitle}</h2>
              <div className="mt-6 flex justify-center">
                <ScoreRing score={result.score} size={220} label={band ? bandLabel(band.label, locale) : undefined} />
              </div>
            </>
          ) : (
            <>
              <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{p.failedTitle}</h2>
              <p className="text-sm text-[var(--h-muted)] mt-2">{p.failedText}</p>
            </>
          )}
          <a href={`/p/${brandId}`} className={`${primaryBtn} inline-block mt-8`}>{p.toScore}</a>
        </div>
      )
    }
    const phase = elapsed < 20 ? 0 : 1
    const hint = p.hints[Math.floor(elapsed / HINT_SECONDS) % p.hints.length]
    const phases = [p.phases.prompts, p.phases.answers, p.phases.score]
    return (
      <div className="py-4">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-full border-2 border-[var(--h-hover-line)] border-t-[#FA5935] animate-spin" />
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)] mt-6">{p.title(brandName.trim())}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-2">{[topics.join(", "), w.markets[market]].filter(Boolean).join(" · ")}</p>
          <p className="text-xs text-[var(--h-dim)] mt-3">{p.elapsed(elapsed)} · {p.sub}</p>
        </div>
        <ol className="mt-6 space-y-2.5 text-left">
          {phases.map((label, i) => (
            <li key={label} className="flex items-center gap-3 text-sm">
              {i < phase ? (
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#FA5935] text-[11px] text-white" aria-hidden>✓</span>
              ) : i === phase ? (
                <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--h-hover-line)] border-t-[#FA5935]" aria-hidden />
              ) : (
                <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[var(--h-line)]" aria-hidden />
              )}
              <span className={i > phase ? "text-[var(--h-dim)]" : "text-[var(--h-text)]"}>{label}</span>
            </li>
          ))}
        </ol>
        <div className="mt-6 rounded-xl bg-[var(--h-inset)] px-4 py-3 text-left">
          <p key={hint} className="text-[13px] leading-relaxed text-[var(--h-text)]" aria-live="polite">{hint}</p>
        </div>
        {elapsed >= SLOW_SECONDS && (
          <p className="text-xs text-[var(--h-muted)] mt-5">
            {p.slow}{" "}
            <a href={`/p/${brandId}`} className="text-[var(--h-link)] hover:underline">{p.toScore}</a>
          </p>
        )}
      </div>
    )
  }

  // ─── Assistent ────────────────────────────────────────────────────────────
  return (
    <>
      <ol className="flex items-center gap-2 mb-8">
        {w.steps.map((label, i) => (
          <li key={label} className="flex-1">
            <div className={`h-1 rounded-full ${i <= step ? "bg-[#FA5935]" : "bg-[var(--h-fill)]"}`} />
            <span className={`block text-[11px] mt-1.5 ${i === step ? "text-[var(--h-text)] font-medium" : "text-[var(--h-dim)]"}`}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section>
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{w.brandTitle}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-1">{w.brandSub}</p>
          <div className="mt-6 space-y-3">
            <Field id="brandName" label={w.brandName}>
              <input id="brandName" value={brandName} onChange={e => setBrandName(e.target.value)} placeholder={w.brandNamePlaceholder} autoFocus className={inputCls} />
            </Field>
            <Field id="aliases" label={w.aliases} help={w.aliasesHelp}>
              <input id="aliases" value={aliases} onChange={e => setAliases(e.target.value)} className={inputCls} />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field id="websiteUrl" label={w.website}>
                <input id="websiteUrl" value={websiteUrl} onChange={e => setWebsiteUrl(e.target.value)} placeholder="https://" inputMode="url" className={inputCls} />
              </Field>
              <Field id="industry" label={w.industry}>
                <input id="industry" value={industry} onChange={e => setIndustry(e.target.value)} placeholder={w.industryPlaceholder} className={inputCls} />
              </Field>
            </div>
            <Field id="linkedinUrl" label={w.linkedin}>
              <input id="linkedinUrl" value={linkedinUrl} onChange={e => setLinkedinUrl(e.target.value)} placeholder="https://www.linkedin.com/company/…" inputMode="url" className={inputCls} />
            </Field>
          </div>
        </section>
      )}

      {step === 1 && (
        <section>
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{w.marketTitle}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-1">{w.marketSub}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-6">
            {markets.map(m => (
              <button key={m.id} type="button" onClick={() => setMarket(m.id)} className={choice(market === m.id)}>
                <span className="text-lg" aria-hidden>{m.flag}</span>
                <span className="block text-sm font-medium text-[var(--h-text)] mt-1">{w.markets[m.id] ?? m.id}</span>
                <span className="block text-[11px] text-[var(--h-dim)]">{w.languages[m.language]}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && (
        <section>
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{w.topicTitle}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-1">{w.topicSub(maxTopics)}</p>
          <div className="flex flex-wrap gap-2 mt-6">
            {topics.map(x => (
              <span key={x} className={chip}>
                {x}
                <button type="button" onClick={() => setTopics(topics.filter(y => y !== x))} className="w-5 h-5 rounded-full hover:bg-white/15 text-xs" aria-label={w.removeAria(x)}>✕</button>
              </span>
            ))}
          </div>
          {topics.length < maxTopics && (
            <input
              value={topicDraft}
              onChange={e => setTopicDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault()
                  addTo(topics, topicDraft, maxTopics, setTopics, () => setTopicDraft(""))
                }
              }}
              placeholder={w.topicPlaceholder}
              autoFocus
              className={`${inputCls} mt-3`}
            />
          )}
          <div className="flex flex-wrap gap-2 mt-4">
            {w.topicSuggestions
              .filter(s => !topics.some(x => x.toLowerCase() === s.toLowerCase()))
              .map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => addTo(topics, s, maxTopics, setTopics, () => undefined)}
                  disabled={topics.length >= maxTopics}
                  className="rounded-full border border-[var(--h-line)] px-3 py-1 text-xs text-[var(--h-muted)] hover:border-[#FA5935] hover:text-[var(--h-text)] disabled:opacity-40"
                >
                  + {s}
                </button>
              ))}
          </div>
        </section>
      )}

      {step === 3 && (
        <section>
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{w.competitorsTitle}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-1">{w.competitorsSub}</p>
          {suggesting ? (
            <p className="mt-6 flex items-center gap-3 text-sm text-[var(--h-muted)]">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--h-hover-line)] border-t-[#FA5935]" aria-hidden />
              {w.competitorsLoading}
            </p>
          ) : (
            <>
              {competitors.length === 0 && <p className="mt-6 text-sm text-[var(--h-dim)]">{w.competitorsNone}</p>}
              <div className="flex flex-wrap gap-2 mt-6">
                {competitors.map(c => (
                  <span key={c} className={chip}>
                    {c}
                    <button type="button" onClick={() => setCompetitors(competitors.filter(x => x !== c))} className="w-5 h-5 rounded-full hover:bg-white/15 text-xs" aria-label={w.removeAria(c)}>✕</button>
                  </span>
                ))}
              </div>
              {competitors.length < 8 && (
                <input
                  value={competitorDraft}
                  onChange={e => setCompetitorDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault()
                      addTo(competitors, competitorDraft, 8, setCompetitors, () => setCompetitorDraft(""))
                    }
                  }}
                  placeholder={w.competitorPlaceholder}
                  className={`${inputCls} mt-3`}
                />
              )}
            </>
          )}
        </section>
      )}

      {error && (
        <div className="mt-6 rounded-lg bg-[var(--h-error-bg)] border border-[var(--h-error-line)] px-4 py-3">
          <p className="text-xs text-[var(--h-error)]">{error}</p>
        </div>
      )}

      <div className="flex items-center justify-between mt-8">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} className={ghostBtn}>{w.back}</button>
        ) : onBack ? (
          <button type="button" onClick={onBack} className={ghostBtn}>{w.back}</button>
        ) : <span />}
        {step < 3 ? (
          <button type="button" onClick={goNext} disabled={!canContinue()} className={primaryBtn}>{w.next}</button>
        ) : (
          <button type="button" onClick={submit} disabled={submitting || suggesting} className={primaryBtn}>
            {submitting ? w.submitting : w.submit}
          </button>
        )}
      </div>
    </>
  )
}
