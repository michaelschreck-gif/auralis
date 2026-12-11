import Link from "next/link"
import type { BrandOverview } from "@/lib/halo/brand-db"
import { isRecent } from "@/lib/halo/brand-view"
import { percent } from "@/lib/halo/company"
import { bandFor } from "@/lib/halo/score"
import { SCORE_WEIGHTS, type TrackingPlan } from "@/lib/halo/tracking-config"
import { BRAND_TEXTS, bandLabel, formatToolDate } from "@/lib/i18n/brands"
import type { Locale } from "@/lib/i18n/site"
import ScoreRing from "./ScoreRing"
import { ManualTrackingButton } from "./PromptControls"
import { CountUp } from "./motion"
import { card, secondaryBtn } from "./ui"

const COLOR: Record<string, string> = { mentions: "#FA5935", citations: "#F7B49B", sentiment: "#EAE2D5", google: "#8CAAAB" }
/** So lange nach dem Anlegen gilt eine fehlende Messung als „läuft gerade“. */
const RUNNING_MINUTES = 20

/**
 * Halo für Marken, Etappe M2: Score-Seite einer Marke. Halo Score nach Tracking 2.0
 * (Mentions, Citations, Sentiment, in Plus Google), Share of Voice gegenüber den
 * Wettbewerbern (zählt nicht zum Score), Ambassadors und nächste Schritte.
 */
export default function BrandScore({
  brandId,
  name,
  industry,
  createdAt,
  overview,
  plan,
  locale,
}: {
  brandId: string
  name: string
  industry: string | null
  createdAt: string
  overview: BrandOverview
  plan: TrackingPlan
  locale: Locale
}) {
  const t = BRAND_TEXTS[locale].score
  const base = `/p/${brandId}`
  const settings = `${base}/einstellungen`
  const s = overview.tracking.scores
  const date = (iso: string | null) => formatToolDate(iso, locale)

  const header = (
    <div>
      <span className="h-eyebrow text-xs font-semibold uppercase tracking-wider text-[#FA5935]">{t.eyebrow}</span>
      <h1 className="font-[family-name:var(--font-display)] text-3xl md:text-[2.6rem] text-[var(--h-text)] mt-2">{name}</h1>
      {industry && <p className="text-sm text-[var(--h-muted)] mt-1">{industry}</p>}
    </div>
  )

  if (s.halo === null) {
    const running = isRecent(createdAt, RUNNING_MINUTES)
    return (
      <div className="h-stage max-w-5xl">
        {header}
        <section className={`${card} mt-8 p-8 text-center`}>
          {running && <div className="w-10 h-10 mx-auto mb-5 rounded-full border-2 border-[var(--h-hover-line)] border-t-[#FA5935] animate-spin" />}
          <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--h-text)]">{running ? t.runningTitle : t.emptyTitle}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-2">{running ? t.runningText : t.emptyText}</p>
        </section>
      </div>
    )
  }

  const ai = 1 - plan.googleWeight
  const pillars = [
    { key: "mentions", label: "Mentions", weight: SCORE_WEIGHTS.mentions * ai, value: s.mentions, info: t.pillars.mentions, href: `${base}/prompts` },
    { key: "citations", label: "Citations", weight: SCORE_WEIGHTS.citations * ai, value: s.citations, info: t.pillars.citations, href: `${base}/quellen` },
    { key: "sentiment", label: "Sentiment", weight: SCORE_WEIGHTS.sentiment * ai, value: s.sentiment, info: t.pillars.sentiment, href: `${base}/prompts` },
    ...(plan.googleWeight > 0
      ? [{ key: "google", label: "Google", weight: plan.googleWeight, value: s.google, info: t.pillars.google, href: `${base}/google` }]
      : []),
  ]
  const band = bandLabel(bandFor(s.halo).label, locale)
  const { sov } = overview
  const maxMentions = Math.max(1, sov.own, ...sov.competitors.map(c => c.mentions))
  const sovRows = [{ name: t.sov.you, mentions: sov.own, share: sov.share ?? 0, own: true }, ...sov.competitors.map(c => ({ ...c, own: false }))]

  return (
    <div className="h-stage max-w-5xl">
      {header}

      {/* Score */}
      <section className={`${card} mt-8 p-6 md:p-10 grid md:grid-cols-[auto_1fr] gap-8 md:gap-12 items-center overflow-hidden`}>
        <div className="flex flex-col items-center">
          <ScoreRing score={s.halo} size={232} pillars={pillars.map(p => ({ key: p.key, label: p.label, weight: p.weight, value: p.value, measured: p.value !== null }))} label={band} />
        </div>
        <div>
          <h2 className="h-display font-[family-name:var(--font-display)] text-2xl md:text-3xl text-[var(--h-text)]">{t.bandTitle(band)}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-3 leading-relaxed">
            {t.measuredAt(date(s.measuredAt))}{" "}
            {overview.tracking.nextAt ? t.nextAt(date(overview.tracking.nextAt.toISOString())) : t.nextSoon}
            {plan.googleWeight > 0 && ` ${t.googleShare(Math.round(plan.googleWeight * 100))}`}
          </p>
          {overview.tracking.manual && (
            <div className="mt-5">
              {overview.tracking.manual.available ? (
                <ManualTrackingButton personId={brandId} topPrompts={overview.tracking.manual.topPrompts} labels={t.manual} />
              ) : (
                <p className="text-xs text-[var(--h-dim)]">{t.manualDone}</p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Säulen */}
      <section className={`mt-6 grid gap-4 ${pillars.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"}`} aria-label="Halo Score">
        {pillars.map(p => (
          <Link key={p.key} href={p.href} className={`${card} p-5 md:p-6 hover:border-[var(--h-hover-line)] transition-colors block`}>
            <div className="flex items-baseline justify-between">
              <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--h-text)]">
                <span className="h-2 w-2 rounded-full" style={{ background: COLOR[p.key], boxShadow: `0 0 12px ${COLOR[p.key]}` }} aria-hidden />
                {p.label}
              </span>
              <span className="text-xs text-[var(--h-dim)]">{Math.round(p.weight * 100)} %</span>
            </div>
            <div className="mt-4 font-[family-name:var(--font-display)] font-light text-[2.6rem] leading-none tabular-nums text-[var(--h-text)]">
              {p.value !== null ? <CountUp value={p.value} delay={400} /> : <span className="font-sans text-base font-normal text-[var(--h-dim)]">{t.notMeasured}</span>}
            </div>
            <p className="text-xs text-[var(--h-muted)] mt-2 leading-relaxed">{p.value !== null ? p.info.text : p.info.missing}</p>
          </Link>
        ))}
      </section>

      {/* Share of Voice */}
      <section className={`${card} mt-6 p-5 md:p-6`} aria-labelledby="sov-h">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <span className="h-eyebrow text-xs font-semibold uppercase tracking-wider text-[#FA5935]">{t.sov.eyebrow}</span>
            <h2 id="sov-h" className="h-display font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)] mt-2">{t.sov.title}</h2>
            <p className="text-sm text-[var(--h-muted)] mt-1 max-w-2xl">{t.sov.text}</p>
          </div>
          <div className="shrink-0 font-[family-name:var(--font-display)] font-light text-[3.2rem] leading-none tabular-nums text-[var(--h-text)]">
            {sov.share === null ? "–" : <><CountUp value={sov.share} delay={400} /><span className="text-2xl"> %</span></>}
          </div>
        </div>
        {sov.competitors.length === 0 ? (
          <p className="text-sm text-[var(--h-dim)] mt-5">{t.sov.noCompetitors}</p>
        ) : sov.share === null ? (
          <p className="text-sm text-[var(--h-dim)] mt-5">{t.sov.empty}</p>
        ) : (
          <ul className="mt-6 space-y-3">
            {sovRows.map(r => (
              <li key={r.name}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className={`truncate ${r.own ? "font-semibold text-[var(--h-text)]" : "text-[var(--h-muted)]"}`}>{r.name}</span>
                  <span className="shrink-0 tabular-nums text-xs text-[var(--h-muted)]">{t.sov.mentions(r.mentions)} · {r.share} %</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-[var(--h-fill)] overflow-hidden">
                  <div className={`h-full ${r.own ? "bg-[#FA5935]" : "bg-[#8CAAAB]"}`} style={{ width: `${Math.round((r.mentions / maxMentions) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {overview.competitorSource === "suggested" && <p className="text-xs text-[var(--h-dim)] flex-1 min-w-[16rem]">{t.sov.suggested}</p>}
          <Link href={`${settings}#wettbewerber`} className="text-xs font-medium text-[var(--h-link)] hover:underline">{t.sov.edit}</Link>
        </div>
      </section>

      {/* Ambassadors */}
      <section className={`${card} mt-6 p-5 md:p-6`} aria-labelledby="amb-h">
        <span className="h-eyebrow text-xs font-semibold uppercase tracking-wider text-[#FA5935]">{t.ambassadors.eyebrow}</span>
        <h2 id="amb-h" className="h-display font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)] mt-2">{t.ambassadors.title}</h2>
        <p className="text-sm text-[var(--h-muted)] mt-1 max-w-2xl">{t.ambassadors.text}</p>
        {overview.ambassadors.length === 0 ? (
          <p className="text-sm text-[var(--h-dim)] mt-5">{t.ambassadors.empty}</p>
        ) : (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {overview.ambassadors.map(a => (
              <li key={a.id} className="rounded-xl bg-[var(--h-inset)] p-4">
                <Link href={`/p/${a.id}`} className="text-sm font-medium text-[var(--h-text)] hover:text-[var(--h-link)]">{a.name}</Link>
                {a.stats === null ? (
                  <p className="text-xs text-[var(--h-dim)] mt-1">{t.ambassadors.noData}</p>
                ) : a.stats.personMentioned === 0 ? (
                  <p className="text-xs text-[var(--h-dim)] mt-1">{t.ambassadors.notMentioned}</p>
                ) : (
                  <>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-[var(--h-text)]">{percent(a.stats.together, a.stats.personMentioned)} %</div>
                    <div className="text-[11px] text-[var(--h-dim)]">
                      {t.ambassadors.together} · {t.ambassadors.ofAnswers(a.stats.together, a.stats.personMentioned)}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Nächste Schritte */}
      {overview.steps.length > 0 && (
        <section className={`${card} mt-6 p-5 md:p-6`} aria-labelledby="steps-h">
          <h2 id="steps-h" className="h-display font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{t.steps.title}</h2>
          <ol className="mt-5 space-y-3">
            {overview.steps.map((key, i) => (
              <li key={key} className="rounded-2xl border border-[var(--h-line)] p-4 md:p-5 flex items-start gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--h-bad-bg)] text-sm font-semibold text-[#F7B49B]" aria-hidden>{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[var(--h-text)]">{t.steps.items[key].title}</p>
                  <p className="mt-1 text-sm text-[var(--h-muted)] leading-relaxed">{t.steps.items[key].text}</p>
                </div>
              </li>
            ))}
          </ol>
          <Link href={settings} className={`${secondaryBtn} mt-5`}>{t.steps.settings}</Link>
        </section>
      )}

      <Link href={`${base}/leistungen`} className={`${card} h-featured group mt-6 flex items-center justify-between gap-4 p-5 md:p-6`}>
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F7B49B]">{BRAND_TEXTS[locale].shell.partner}</span>
        <span className="text-sm font-medium text-[var(--h-link)] transition-transform duration-500 group-hover:translate-x-1">→</span>
      </Link>
    </div>
  )
}
