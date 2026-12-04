import Link from "next/link"
import { bandFor } from "@/lib/halo/score"
import { SCORE_WEIGHTS, type TrackingPlan } from "@/lib/halo/tracking-config"
import type { TrackingOverview } from "@/lib/halo/tracking-load"
import ScoreRing from "./ScoreRing"
import { ManualTrackingButton } from "./PromptControls"
import { CountUp } from "./motion"
import { card, formatDate } from "./ui"

type Pillar = { key: string; label: string; weight: number; value: number | null; measured: boolean; text: string; missing: string; href: string }

const COLOR: Record<string, string> = { mentions: "#FA5935", citations: "#F7B49B", sentiment: "#EAE2D5", google: "#8CAAAB" }

/**
 * Halo Score nach neuer Messmethode (Halo Tracking 2.0): Mentions, Citations, Sentiment,
 * in Halo Plus zusätzlich Google. Gewichte am Ring = Anteil am Halo Score.
 */
export default function TrackingScore({ personId, overview, plan }: { personId: string; overview: TrackingOverview; plan: TrackingPlan }) {
  const s = overview.scores
  const ai = 1 - plan.googleWeight
  const base = `/p/${personId}`
  const pillars: Pillar[] = [
    {
      key: "mentions", label: "Mentions", weight: SCORE_WEIGHTS.mentions * ai, value: s.mentions, measured: s.mentions !== null,
      text: "Wie oft und wie weit oben dich die KI nennt, wenn nach Fachleuten gefragt wird.", missing: "Noch nicht gemessen.", href: `${base}/prompts`,
    },
    {
      key: "citations", label: "Citations", weight: SCORE_WEIGHTS.citations * ai, value: s.citations, measured: s.citations !== null,
      text: "Wie oft die KI deine eigenen Seiten als Quelle zitiert.", missing: "Noch nicht gemessen.", href: `${base}/quellen`,
    },
    {
      key: "sentiment", label: "Sentiment", weight: SCORE_WEIGHTS.sentiment * ai, value: s.sentiment, measured: s.sentiment !== null,
      text: "Wie positiv die KI über dich spricht.", missing: "Erst messbar, wenn dich die KI nennt.", href: `${base}/prompts`,
    },
  ]
  if (plan.googleWeight > 0) {
    pillars.push({
      key: "google", label: "Google", weight: plan.googleWeight, value: s.google, measured: s.google !== null,
      text: "Was man findet, wenn man dich googelt.", missing: "Noch keine Google-Messung.", href: `${base}/google`,
    })
  }
  const score = s.halo ?? 0
  const band = s.halo === null ? null : bandFor(s.halo)

  return (
    <>
      <section className={`${card} mt-8 p-6 md:p-10 grid md:grid-cols-[auto_1fr] gap-8 md:gap-12 items-center overflow-hidden`}>
        <div className="flex flex-col items-center">
          <ScoreRing score={score} size={232} pillars={pillars} label={band?.label} />
        </div>
        <div>
          <span className="inline-block rounded-full bg-[var(--h-fill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--h-muted)]">Neue Messmethode</span>
          <h2 className="h-display font-[family-name:var(--font-display)] text-2xl md:text-3xl text-[var(--h-text)] mt-3">
            {band ? <>Dein Halo ist <span className="h-em">{band.label.toLowerCase()}</span>.</> : "Dein Halo Score"}
          </h2>
          <p className="text-sm text-[var(--h-muted)] mt-3 leading-relaxed">
            Gemessen am {formatDate(s.measuredAt)} mit Websuche, wie deine Kunden fragen.{" "}
            {overview.nextAt ? `Nächste Messung am ${formatDate(overview.nextAt.toISOString())}.` : "Die nächste Messung folgt in Kürze."}
          </p>
          <p className="text-xs text-[var(--h-dim)] mt-2 leading-relaxed">
            Der Wert ist mit der bisherigen Messung nicht vergleichbar: Halo zählt jetzt neben Nennungen auch zitierte Quellen und den Ton.
            {plan.googleWeight > 0 && ` Google zählt mit ${Math.round(plan.googleWeight * 100)} %.`}{" "}
            <Link href={`${base}/ki`} className="text-[var(--h-link)] hover:underline">Bisherige Messung ansehen</Link>
          </p>
          {overview.manual && (
            <div className="mt-5">
              {overview.manual.available ? (
                <ManualTrackingButton personId={personId} topPrompts={overview.manual.topPrompts} />
              ) : (
                <p className="text-xs text-[var(--h-dim)]">Die Nachmessung für diesen Monat ist schon gelaufen.</p>
              )}
            </div>
          )}
        </div>
      </section>

      <section className={`mt-6 grid gap-4 ${pillars.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"}`} aria-label="Säulen des Halo Scores">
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
              {p.measured && p.value !== null ? <CountUp value={p.value} delay={400} /> : <span className="font-sans text-base font-normal text-[var(--h-dim)]">nicht gemessen</span>}
            </div>
            <p className="text-xs text-[var(--h-muted)] mt-2 leading-relaxed">{p.measured ? p.text : p.missing}</p>
          </Link>
        ))}
      </section>
    </>
  )
}
