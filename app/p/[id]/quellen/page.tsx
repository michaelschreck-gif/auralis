import Link from "next/link"
import { notFound } from "next/navigation"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { loadSourcesData, trackingUi } from "@/lib/halo/tracking-load"
import { SOURCE_KIND_LABELS, groupByKind, type SourceRow } from "@/lib/halo/tracking-view"
import { EmptyState, PageHeader, card, secondaryBtn } from "@/components/halo/ui"

export const dynamic = "force-dynamic"
export const metadata = { title: "Quellen · Halo" }

/** Fremde Domains je Gruppe. */
const ROWS_PER_GROUP = 8

export default async function QuellenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await createHaloServerClient()
  const ui = await trackingUi(db, id)
  if (!ui.enabled) notFound()

  const [data, { data: subject }] = await Promise.all([loadSourcesData(db, id), db.from("persons").select("kind").eq("id", id).maybeSingle()])
  const brand = subject?.kind === "brand"
  const own = data.rows.filter(r => r.own)
  const groups = groupByKind(data.rows)
  const ownRate = data.answersTotal ? Math.round((data.answersWithOwn / data.answersTotal) * 100) : 0

  const header = (
    <PageHeader
      eyebrow="Quellen"
      title="Worauf sich die KI stützt"
      text={`Die Seiten, die ChatGPT, Gemini, Perplexity und Claude in ihren Antworten zitieren. Deine eigenen Quellen sind markiert; die fremden zeigen, wo du vorkommen müsstest.${brand ? " Bewertungsportale stehen in einer eigenen Gruppe." : ""}`}
    />
  )

  const settingsHint = !data.ownConfigured && (
    <section className={`${card} p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between`}>
      <div>
        <h2 className="text-sm font-semibold text-[var(--h-text)]">Eigene Quellen fehlen</h2>
        <p className="text-sm text-[var(--h-muted)] mt-1 max-w-2xl">
          {brand
            ? "Ohne Website und LinkedIn-Unternehmensseite kann Halo nicht erkennen, ob die KI deine Marke als Quelle nutzt – Citations bleiben dann bei 0."
            : "Ohne Website und LinkedIn-Profil kann Halo nicht erkennen, ob die KI dich als Quelle nutzt – Citations bleiben dann bei 0."}
        </p>
      </div>
      <Link href={`/p/${id}/einstellungen`} className={`${secondaryBtn} shrink-0`}>Quellen eintragen</Link>
    </section>
  )

  if (data.answersTotal === 0) {
    return (
      <div className="h-stage max-w-5xl space-y-6">
        {header}
        {settingsHint}
        <EmptyState title="Noch keine Quellen" text="Quellen erscheinen nach der ersten Messung nach neuer Methode, mit Websuche bei allen Modellen." />
      </div>
    )
  }

  return (
    <div className="h-stage max-w-5xl space-y-6">
      {header}
      {settingsHint}

      <section className={`${card} p-5 md:p-6`} aria-labelledby="own-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="own-h" className="h-display font-[family-name:var(--font-display)] text-xl text-[var(--h-text)]">Deine Quellen</h2>
          <span className="text-xs text-[var(--h-dim)]">
            zitiert in {data.answersWithOwn} von {data.answersTotal} Antworten ({ownRate} %)
          </span>
        </div>
        {own.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--h-muted)]">
            Keine Antwort zitiert bisher eine deiner Seiten. Die fremden Quellen unten zeigen, wo die KI stattdessen nachliest.
          </p>
        ) : (
          <SourceTable rows={own} />
        )}
      </section>

      {groups.map(g => (
        <section key={g.kind} className={`${card} p-5 md:p-6`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--h-text)]">{SOURCE_KIND_LABELS[g.kind]}</h2>
            <span className="text-xs text-[var(--h-dim)]">{g.rows.length} Seiten</span>
          </div>
          <SourceTable rows={g.rows.slice(0, ROWS_PER_GROUP)} />
          {g.rows.length > ROWS_PER_GROUP && (
            <p className="mt-2 text-xs text-[var(--h-dim)]">und {g.rows.length - ROWS_PER_GROUP} weitere</p>
          )}
        </section>
      ))}

      <p className="text-xs text-[var(--h-dim)]">Gezählt wird je Antwort einmal, aus der jüngsten Messung je Thema.</p>
    </div>
  )
}

function SourceTable({ rows }: { rows: SourceRow[] }) {
  return (
    <ul className="mt-4 divide-y divide-[var(--h-line-soft)]">
      {rows.map(r => (
        <li key={r.domain} className="py-2.5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <a href={r.urls[0] ?? `https://${r.domain}`} target="_blank" rel="noreferrer nofollow" className="text-sm text-[var(--h-text)] hover:underline">
              {r.own ? "★ " : ""}{r.domain}
            </a>
            {r.urls.length > 1 && (
              <span className="block truncate text-[11px] text-[var(--h-dim)]">{r.urls.slice(1).map(u => u.replace(/^https?:\/\//, "")).join(" · ")}</span>
            )}
          </div>
          <span className="shrink-0 text-sm tabular-nums text-[var(--h-muted)]">{r.answers}×</span>
        </li>
      ))}
    </ul>
  )
}
