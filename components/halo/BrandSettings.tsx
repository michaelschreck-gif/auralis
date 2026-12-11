"use client"

import { useState, useTransition } from "react"
import {
  addBrandTopic, confirmCompetitors, deleteBrandTopic, removeCompetitor, setPersonBrand, updateBrand, type BrandActionResult,
} from "@/app/p/[id]/einstellungen/brand-actions"
import { BRAND_TEXTS } from "@/lib/i18n/brands"
import type { Locale } from "@/lib/i18n/site"
import { card, inputCls, primaryBtn, secondaryBtn } from "./ui"

type Brand = {
  id: string
  brand_name: string | null
  aliases: string[]
  industry: string | null
  market: string
  website_url: string | null
  linkedin_url: string | null
  own_source_urls: string[]
}

const label = "text-xs text-[var(--h-muted)] font-medium"
const help = "block text-[11px] text-[var(--h-dim)]"

/** Ruft eine Server-Action auf und zeigt Erfolg oder Fehler in der Sprache der Oberfläche. */
function useBrandAction(locale: Locale) {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const t = BRAND_TEXTS[locale]
  function run(fn: () => Promise<BrandActionResult>, success?: string, after?: () => void) {
    setMessage(null)
    start(async () => {
      const r = await fn()
      if (r.ok) after?.()
      setMessage(r.ok ? (success ? { ok: true, text: success } : null) : { ok: false, text: t.errors[r.error] })
    })
  }
  const status = message && (
    <p className={`text-sm ${message.ok ? "text-[var(--h-good)]" : "text-[var(--h-error)]"}`} role="status">{message.text}</p>
  )
  return { pending, run, status }
}

/**
 * Halo für Marken, Etappe M2: Einstellungen einer Marke – Name, Schreibweisen, Website,
 * LinkedIn-Unternehmensseite, eigene Quellen, Branche, Region, Kategorien und Wettbewerber.
 */
export default function BrandSettings({
  locale,
  brand,
  markets,
  topics,
  maxTopics,
  competitors,
  suggestions,
}: {
  locale: Locale
  brand: Brand
  markets: { id: string }[]
  topics: { id: string; name: string; is_active: boolean }[]
  maxTopics: number
  competitors: { id: string; name: string }[]
  suggestions: string[]
}) {
  const t = BRAND_TEXTS[locale]
  const s = t.settings
  const form = useBrandAction(locale)
  const rivals = useBrandAction(locale)
  const cats = useBrandAction(locale)
  const [competitorDraft, setCompetitorDraft] = useState("")
  const [topicDraft, setTopicDraft] = useState("")
  const active = topics.filter(x => x.is_active).length

  return (
    <div className="space-y-6">
      <section className={`${card} p-5 sm:p-6`}>
        <form action={f => form.run(() => updateBrand(brand.id, f), s.saved)} className="grid sm:grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className={label}>{s.brandName}</span>
            <input name="brandName" defaultValue={brand.brand_name ?? ""} required className={inputCls} />
          </label>
          <label className="space-y-1.5">
            <span className={label}>{s.industry}</span>
            <input name="industry" defaultValue={brand.industry ?? ""} placeholder={t.wizard.industryPlaceholder} className={inputCls} />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className={label}>{s.aliases}</span>
            <input name="aliases" defaultValue={brand.aliases.join(", ")} className={inputCls} />
            <span className={help}>{s.aliasesHelp}</span>
          </label>
          <label className="space-y-1.5">
            <span className={label}>{s.website}</span>
            <input name="websiteUrl" defaultValue={brand.website_url ?? ""} placeholder="https://" inputMode="url" className={inputCls} />
          </label>
          <label className="space-y-1.5">
            <span className={label}>{s.linkedin}</span>
            <input name="linkedinUrl" defaultValue={brand.linkedin_url ?? ""} placeholder="https://www.linkedin.com/company/…" inputMode="url" className={inputCls} />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className={label}>{s.ownSources}</span>
            <textarea name="ownSourceUrls" defaultValue={brand.own_source_urls.join("\n")} rows={3} className={inputCls} />
            <span className={help}>{s.ownSourcesHelp}</span>
          </label>
          <label className="space-y-1.5">
            <span className={label}>{s.market}</span>
            <select name="market" defaultValue={brand.market} className={inputCls}>
              {markets.map(m => (
                <option key={m.id} value={m.id}>{t.wizard.markets[m.id] ?? m.id}</option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2 flex items-center gap-4">
            <button type="submit" disabled={form.pending} className={primaryBtn}>{form.pending ? s.saving : s.save}</button>
            {form.status}
          </div>
        </form>
      </section>

      <section id="wettbewerber" className={`${card} p-5 sm:p-6 scroll-mt-6`}>
        <h2 className="text-sm font-semibold text-[var(--h-text)]">{s.competitorsTitle}</h2>
        <p className="text-sm text-[var(--h-muted)] mt-1">{s.competitorsText}</p>
        {competitors.length === 0 ? (
          <p className="text-sm text-[var(--h-dim)] mt-4">{s.empty}</p>
        ) : (
          <div className="flex flex-wrap gap-2 mt-4">
            {competitors.map(c => (
              <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--h-toggle)] text-white text-sm pl-3 pr-1.5 py-1">
                {c.name}
                <button
                  type="button"
                  disabled={rivals.pending}
                  onClick={() => rivals.run(() => removeCompetitor(brand.id, c.id))}
                  className="w-5 h-5 rounded-full hover:bg-white/15 text-xs"
                  aria-label={s.remove(c.name)}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
        {competitors.length < 8 && (
          <form
            className="mt-4 flex gap-2"
            action={() => rivals.run(() => confirmCompetitors(brand.id, [competitorDraft]), undefined, () => setCompetitorDraft(""))}
          >
            <input value={competitorDraft} onChange={e => setCompetitorDraft(e.target.value)} placeholder={s.competitorPlaceholder} className={inputCls} />
            <button type="submit" disabled={rivals.pending || !competitorDraft.trim()} className={primaryBtn}>{s.add}</button>
          </form>
        )}
        {suggestions.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[var(--h-line)]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs text-[var(--h-muted)]">{s.suggestionsTitle}</span>
              <button
                type="button"
                disabled={rivals.pending}
                onClick={() => rivals.run(() => confirmCompetitors(brand.id, suggestions.slice(0, 8 - competitors.length)))}
                className="text-xs font-medium text-[var(--h-link)] hover:underline disabled:opacity-60"
              >
                {s.acceptAll}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {suggestions.map(n => (
                <button
                  key={n}
                  type="button"
                  disabled={rivals.pending || competitors.length >= 8}
                  onClick={() => rivals.run(() => confirmCompetitors(brand.id, [n]))}
                  className="rounded-full border border-[var(--h-line)] px-3 py-1 text-xs text-[var(--h-muted)] hover:border-[#FA5935] hover:text-[var(--h-text)] disabled:opacity-40"
                >
                  + {n}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mt-3">{rivals.status}</div>
      </section>

      <section className={`${card} p-5 sm:p-6`}>
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[var(--h-text)]">{s.topicsTitle}</h2>
          <span className="text-xs text-[var(--h-dim)]">{s.activeOf(active, maxTopics)}</span>
        </div>
        <p className="text-sm text-[var(--h-muted)] mt-1">{s.topicsText}</p>
        <ul className="mt-4 divide-y divide-[var(--h-line-soft)]">
          {topics.map(x => (
            <li key={x.id} className="py-3 flex items-center justify-between gap-3">
              <span className={`text-sm ${x.is_active ? "text-[var(--h-text)]" : "text-[var(--h-dim)] line-through"}`}>{x.name}</span>
              <button
                type="button"
                disabled={cats.pending}
                onClick={() => {
                  if (confirm(s.deleteTopicConfirm(x.name))) cats.run(() => deleteBrandTopic(brand.id, x.id))
                }}
                className="px-2 py-1.5 text-sm text-[var(--h-link)] hover:underline disabled:opacity-60"
              >
                {s.deleteTopic}
              </button>
            </li>
          ))}
        </ul>
        {active < maxTopics && (
          <form className="mt-4 flex gap-2" action={() => cats.run(() => addBrandTopic(brand.id, topicDraft), undefined, () => setTopicDraft(""))}>
            <input value={topicDraft} onChange={e => setTopicDraft(e.target.value)} placeholder={s.topicPlaceholder} className={inputCls} />
            <button type="submit" disabled={cats.pending || !topicDraft.trim()} className={primaryBtn}>{s.add}</button>
          </form>
        )}
        <div className="mt-3">{cats.status}</div>
      </section>
    </div>
  )
}

/** Einstellungen einer Person: „Gehört zu Marke“ (Ambassadors). */
export function PersonBrandSelect({
  locale,
  personId,
  brandId,
  brands,
}: {
  locale: Locale
  personId: string
  brandId: string | null
  brands: { id: string; name: string }[]
}) {
  const t = BRAND_TEXTS[locale].personBrand
  const { pending, run, status } = useBrandAction(locale)
  const [value, setValue] = useState(brandId ?? "")
  return (
    <section className={`${card} p-5 sm:p-6`}>
      <h2 className="text-sm font-semibold text-[var(--h-text)]">{t.title}</h2>
      <p className="text-sm text-[var(--h-muted)] mt-1 max-w-2xl">{t.text}</p>
      <div className="mt-4 flex flex-col sm:flex-row gap-2">
        <select value={value} onChange={e => setValue(e.target.value)} aria-label={t.title} className={`${inputCls} sm:max-w-xs`}>
          <option value="">{t.none}</option>
          {brands.map(b => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending || value === (brandId ?? "")}
          onClick={() => run(() => setPersonBrand(personId, value || null), t.saved)}
          className={secondaryBtn}
        >
          {t.save}
        </button>
      </div>
      <div className="mt-3">{status}</div>
    </section>
  )
}
