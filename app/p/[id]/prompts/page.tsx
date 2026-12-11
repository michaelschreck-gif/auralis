import { notFound } from "next/navigation"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { highlightNames, stripMarkdown } from "@/lib/halo/text"
import { isBrand, subjectDisplayName, subjectSearchNames } from "@/lib/halo/subject-names"
import { loadPromptsData, trackingUi, type PromptAnswerDetail, type PromptView } from "@/lib/halo/tracking-load"
import { MODEL_LABELS, promptCells, promptQuota, providersIn, type ViewAnswer } from "@/lib/halo/tracking-view"
import { AddPromptForm, PromptEditBar } from "@/components/halo/PromptControls"
import { EmptyState, PageHeader, card, formatDate } from "@/components/halo/ui"

export const dynamic = "force-dynamic"
export const metadata = { title: "Prompts · Halo" }

const TONE: Record<string, { label: string; cls: string }> = {
  positive: { label: "positiv", cls: "text-[var(--h-good)]" },
  neutral: { label: "neutral", cls: "text-[var(--h-muted)]" },
  negative: { label: "negativ", cls: "text-[var(--h-link)]" },
}

export default async function PromptsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await createHaloServerClient()
  const ui = await trackingUi(db, id)
  if (!ui.enabled) notFound()

  const [{ data: person }, data] = await Promise.all([
    db.from("persons").select("first_name, last_name, kind, brand_name, aliases, website_url").eq("id", id).single(),
    loadPromptsData(db, id),
  ])
  const editable = ui.plan.promptsEditable
  // Markiert in Antworten: Person = voller Name und Nachname, Marke = Markenname, Schreibweisen, Domain.
  const brand = !!person && isBrand(person)
  const names = !person ? [] : brand ? subjectSearchNames(person) : [subjectDisplayName(person), ...(person.last_name.trim().length >= 3 ? [person.last_name.trim()] : [])]
  const providers = providersIn(data.answers)
  const quota = promptQuota(data.prompts.filter(p => p.selected).length, ui.plan.promptsTotal)

  const header = (
    <PageHeader
      eyebrow="Prompts"
      title="Was Halo die KI fragt"
      text={
        editable
          ? `Halo stellt diese Prompts einmal im Monat ChatGPT, Gemini, Perplexity und Claude – mit Websuche, wie deine Kunden. Du kannst sie tauschen, umformulieren, verschieben und eigene ergänzen. Gemini und Claude messen die ${ui.plan.models.find(m => m.id === "gemini")?.topPrompts ?? 50} wichtigsten.`
          : "Halo stellt diese Prompts einmal im Monat ChatGPT, Gemini und Perplexity – mit Websuche, wie deine Kunden. Im kostenlosen Check ist das Set fest; mit Halo Plus wählst du bis zu 100 Prompts selbst."
      }
    />
  )

  if (data.prompts.length === 0) {
    return (
      <div className="h-stage max-w-5xl space-y-8">
        {header}
        <EmptyState title="Noch keine Prompts" text="Dein Prompt-Set entsteht mit der ersten Messung nach neuer Methode. Danach siehst du hier jede Frage und jede Antwort." />
      </div>
    )
  }

  return (
    <div className="h-stage max-w-5xl space-y-6">
      {header}

      {quota.total !== null && (
        <p className="text-sm text-[var(--h-muted)]">
          <span className="font-medium text-[var(--h-text)] tabular-nums">{quota.used} von {quota.total}</span> Prompts werden gemessen
          {quota.free ? ` · ${quota.free} frei` : ""}. Die Verteilung auf die Themen bestimmst du.
        </p>
      )}

      {data.topics.map(topic => {
        const prompts = data.prompts.filter(p => p.topicId === topic.id)
        const selected = prompts.filter(p => p.selected)
        const spare = prompts.filter(p => !p.selected)
        const measuredAt = data.measuredAt.get(topic.id) ?? null
        return (
          <section key={topic.id} className={`${card} p-5 md:p-6`} aria-labelledby={`t-${topic.id}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`t-${topic.id}`} className="h-display font-[family-name:var(--font-display)] text-xl text-[var(--h-text)]">{topic.name}</h2>
              <span className="text-xs text-[var(--h-dim)]">
                {selected.length} Prompts{measuredAt ? ` · gemessen am ${formatDate(measuredAt)}` : " · noch nicht gemessen"}
              </span>
            </div>

            {selected.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--h-muted)]">In {brand ? "dieser Kategorie" : "diesem Thema"} wird gerade kein Prompt gemessen.</p>
            ) : (
              <ol className="mt-4 space-y-2">
                {selected.map((p, i) => (
                  <PromptItem
                    key={p.id}
                    index={i + 1}
                    prompt={p}
                    answers={data.answers.filter(a => a.promptId === p.id)}
                    providers={providers}
                    names={names}
                    edit={editable ? { personId: id, topics: data.topics } : null}
                  />
                ))}
              </ol>
            )}

            {editable && spare.length > 0 && (
              <details className="mt-5 group">
                <summary className="cursor-pointer list-none text-sm font-medium text-[var(--h-link)]">
                  {spare.length} Vorschläge zum Tauschen <span className="inline-block group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <ul className="mt-3 space-y-2">
                  {spare.map(p => (
                    <li key={p.id} className="rounded-xl border border-dashed border-[var(--h-line)] p-4">
                      <span className="text-sm text-[var(--h-muted)]">{p.text}</span>
                      {p.branded && <BrandedBadge />}
                      <PromptEditBar personId={id} prompt={p} topics={data.topics} />
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {editable && <AddPromptForm personId={id} topicId={topic.id} disabled={quota.free === 0} />}
          </section>
        )
      })}

      <p className="text-xs text-[var(--h-dim)]">
        ✓ genannt (mit Platz in Aufzählungen) · – nicht genannt · ! Modell hat nicht geantwortet. Prompts mit {brand ? "deinem Markennamen" : "deinem Namen"} zählen nicht für die Nennungen, sondern für Quellen und Ton.
      </p>
    </div>
  )
}

function BrandedBadge() {
  return <span className="ml-2 inline-block rounded-full bg-[var(--h-fill)] px-2 py-0.5 text-[10px] font-medium text-[var(--h-muted)] align-middle">mit Namen</span>
}

function PromptItem({
  index,
  prompt,
  answers,
  providers,
  names,
  edit,
}: {
  index: number
  prompt: PromptView
  answers: PromptAnswerDetail[]
  providers: string[]
  names: string[]
  edit: { personId: string; topics: { id: string; name: string }[] } | null
}) {
  const cells = promptCells(prompt.id, answers, providers)
  return (
    <li className="rounded-xl border border-[var(--h-line)] p-4">
      <details className="group">
        <summary className="cursor-pointer list-none flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <span className="mt-0.5 w-5 shrink-0 text-right text-xs tabular-nums text-[var(--h-dim)]">{index}</span>
            <span className="text-sm text-[var(--h-text)]">
              {prompt.text}
              {prompt.branded && <BrandedBadge />}
              {prompt.origin === "custom" && <span className="ml-2 text-[10px] text-[var(--h-dim)]">eigener</span>}
            </span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-8 md:pl-0">
            {cells.map(c => (
              <Cell key={c.provider} provider={c.provider} answer={c.answer} />
            ))}
            <span className="text-[var(--h-dim)] text-xs group-open:rotate-180 transition-transform" aria-hidden>▾</span>
          </div>
        </summary>

        <div className="mt-4 space-y-3">
          {answers.length === 0 && <p className="text-sm text-[var(--h-muted)]">Noch nicht gemessen.</p>}
          {answers.map(a => (
            <div key={a.id} className="rounded-xl bg-[var(--h-inset)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--h-text)]">{MODEL_LABELS[a.provider] ?? a.provider}</span>
                <span className="flex items-center gap-3">
                  {a.sentiment && <span className={TONE[a.sentiment].cls}>Ton {TONE[a.sentiment].label}</span>}
                  <span className={a.mentioned ? "text-[var(--h-good)]" : "text-[var(--h-dim)]"}>
                    {a.error ? "keine Antwort" : a.mentioned ? (a.position ? `genannt · Platz ${a.position}` : "genannt") : "nicht genannt"}
                  </span>
                </span>
              </div>
              {a.sentimentReason && <p className="mt-1 text-[11px] text-[var(--h-dim)]">{a.sentimentReason}</p>}
              {a.response && (
                <p className="mt-2 text-sm text-[var(--h-text-2)] whitespace-pre-line leading-relaxed">
                  {highlightNames(stripMarkdown(a.response), names).map((s, i) =>
                    s.match ? (
                      <mark key={i} className="bg-[var(--h-bad-bg)] text-[var(--h-text)] rounded px-0.5">{s.text}</mark>
                    ) : (
                      <span key={i}>{s.text}</span>
                    ),
                  )}
                </p>
              )}
              {a.cited.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {a.cited.slice(0, 12).map(s => (
                    <li key={s.url}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer nofollow"
                        className={`inline-block rounded-full border px-2 py-0.5 text-[11px] ${
                          s.own ? "border-[#FA5935] text-[var(--h-text)]" : "border-[var(--h-line)] text-[var(--h-muted)] hover:text-[var(--h-text)]"
                        }`}
                        title={s.title ?? s.url}
                      >
                        {s.own ? "★ " : ""}{s.domain.replace(/^www\./, "")}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </details>
      {edit && <PromptEditBar personId={edit.personId} prompt={prompt} topics={edit.topics} />}
    </li>
  )
}

function Cell({ provider, answer }: { provider: string; answer: ViewAnswer | null }) {
  const label = MODEL_LABELS[provider] ?? provider
  let mark = "·"
  let cls = "text-[var(--h-dim)]"
  let title = `${label}: nicht gemessen`
  if (answer?.error) {
    mark = "!"
    title = `${label}: keine Antwort`
  } else if (answer?.mentioned) {
    mark = answer.position ? `✓ ${answer.position}` : "✓"
    cls = "text-[var(--h-good)]"
    title = `${label}: genannt${answer.position ? `, Platz ${answer.position}` : ""}`
  } else if (answer) {
    mark = "–"
    title = `${label}: nicht genannt`
  }
  return (
    <span title={title} className="inline-flex items-center gap-1 rounded-full bg-[var(--h-fill)] px-2 py-0.5 text-[11px] tabular-nums">
      <span className="text-[var(--h-dim)]">{label}</span>
      <span className={cls}>{mark}</span>
    </span>
  )
}
