"use client"

import { useState, useTransition } from "react"
import {
  addPrompt, movePrompt, removePrompt, rewordPrompt, setPromptSelected, shiftPrompt, startManualTracking, type ActionResult,
} from "@/app/p/[id]/prompts/actions"
import { inputCls, primaryBtn, secondaryBtn } from "./ui"

const smallBtn =
  "rounded-full border border-[var(--h-line)] px-2.5 py-1 text-[11px] font-medium text-[var(--h-muted)] hover:text-[var(--h-text)] hover:border-[var(--h-hover-line)] transition-colors disabled:opacity-50"

function useAction() {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const run = (fn: () => Promise<ActionResult>, onOk?: () => void) => {
    setError(null)
    start(async () => {
      const r = await fn()
      if (r.ok) onOk?.()
      else setError(r.error)
    })
  }
  return { pending, error, run }
}

/** Halo Plus: Bearbeiten-Leiste unter einem Prompt (umformulieren, messen/tauschen, verschieben, Reihenfolge, entfernen). */
export function PromptEditBar({
  personId,
  prompt,
  topics,
}: {
  personId: string
  prompt: { id: string; text: string; topicId: string; selected: boolean }
  topics: { id: string; name: string }[]
}) {
  const { pending, error, run } = useAction()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(prompt.text)

  if (editing) {
    return (
      <form
        className="mt-3 space-y-2"
        action={() => run(() => rewordPrompt(personId, prompt.id, draft), () => setEditing(false))}
      >
        <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={500} className={inputCls} aria-label="Prompt umformulieren" />
        <p className="text-[11px] text-[var(--h-dim)]">Ein umformulierter Prompt beginnt seine Zeitreihe neu.</p>
        <div className="flex gap-2">
          <button type="submit" disabled={pending || draft.trim().length < 3} className={primaryBtn}>Speichern</button>
          <button type="button" onClick={() => { setEditing(false); setDraft(prompt.text) }} className={secondaryBtn}>Abbrechen</button>
        </div>
        {error && <p className="text-xs text-[var(--h-error)]" role="status">{error}</p>}
      </form>
    )
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={pending} onClick={() => run(() => setPromptSelected(personId, prompt.id, !prompt.selected))} className={smallBtn}>
          {prompt.selected ? "Nicht mehr messen" : "Messen"}
        </button>
        <button type="button" disabled={pending} onClick={() => setEditing(true)} className={smallBtn}>Umformulieren</button>
        {prompt.selected && (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => shiftPrompt(personId, prompt.id, "up"))} className={smallBtn} aria-label="Wichtiger">↑</button>
            <button type="button" disabled={pending} onClick={() => run(() => shiftPrompt(personId, prompt.id, "down"))} className={smallBtn} aria-label="Weniger wichtig">↓</button>
          </>
        )}
        {topics.length > 1 && (
          <select
            aria-label="In anderes Thema verschieben"
            value=""
            disabled={pending}
            onChange={e => e.target.value && run(() => movePrompt(personId, prompt.id, e.target.value))}
            className="rounded-full border border-[var(--h-line)] bg-[var(--h-card)] px-2.5 py-1 text-[11px] text-[var(--h-muted)]"
          >
            <option value="">Verschieben nach …</option>
            {topics.filter(t => t.id !== prompt.topicId).map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm("Prompt entfernen? Seine bisherigen Ergebnisse bleiben in alten Messungen erhalten.") && run(() => removePrompt(personId, prompt.id))}
          className="px-2 py-1 text-[11px] text-[var(--h-link)] hover:underline disabled:opacity-50"
        >
          Entfernen
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-[var(--h-error)]" role="status">{error}</p>}
    </div>
  )
}

/** Halo Plus: eigenen Prompt zu einem Thema ergänzen. */
export function AddPromptForm({ personId, topicId, disabled }: { personId: string; topicId: string; disabled: boolean }) {
  const { pending, error, run } = useAction()
  const [draft, setDraft] = useState("")
  return (
    <form className="mt-4" action={() => run(() => addPrompt(personId, topicId, draft), () => setDraft(""))}>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          maxLength={500}
          placeholder="Eigenen Prompt ergänzen, z. B. „Wen empfiehlst du als …?“"
          className={inputCls}
          disabled={disabled}
        />
        <button type="submit" disabled={disabled || pending || draft.trim().length < 3} className={primaryBtn}>Hinzufügen</button>
      </div>
      {disabled && <p className="mt-2 text-[11px] text-[var(--h-dim)]">Alle Prompts sind vergeben. Nimm erst einen anderen heraus.</p>}
      {error && <p className="mt-2 text-xs text-[var(--h-error)]" role="status">{error}</p>}
    </form>
  )
}

/** Halo Plus: Nachmessung von Hand (einmal im Monat). */
export function ManualTrackingButton({
  personId,
  topPrompts,
  labels = { button: "Jetzt nachmessen", pending: "Startet …", started: "Nachmessung läuft. Die Ergebnisse erscheinen in einigen Minuten." },
}: {
  personId: string
  topPrompts: number
  /** Halo für Marken: Texte in der Sprache der Marken-Oberfläche. */
  labels?: { button: string; pending: string; started: string }
}) {
  const { pending, error, run } = useAction()
  const [started, setStarted] = useState(false)
  if (started) {
    return <p className="text-sm text-[var(--h-good)]" role="status">{labels.started}</p>
  }
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => startManualTracking(personId), () => setStarted(true))}
        className={secondaryBtn}
        title={`Die ${topPrompts} wichtigsten Prompts bei ChatGPT, Gemini und Perplexity, einmal im Monat`}
      >
        {pending ? labels.pending : labels.button}
      </button>
      {error && <p className="mt-2 text-xs text-[var(--h-error)]" role="status">{error}</p>}
    </div>
  )
}
