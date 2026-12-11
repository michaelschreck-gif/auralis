"use client"

import { useState } from "react"
import { BRAND_TEXTS } from "@/lib/i18n/brands"
import type { Locale } from "@/lib/i18n/site"
import BrandWizard, { type BrandPrefill, type WizardMarket } from "./BrandWizard"
import StartWizard, { WizardShell } from "./StartWizard"
import SubjectIcon from "./SubjectIcon"

type Market = WizardMarket & { label: string }

/**
 * Halo für Marken, Etappe M2: erster Schritt des Assistenten „Wen willst du messen?“
 * (hinter HALO_BRANDS). Person → bisheriger Assistent, Marke → BrandWizard.
 * `initialKind` aus /start?kind=brand (Website-CTA) überspringt die Auswahl.
 */
export default function StartChooser({
  locale,
  initialKind,
  markets,
  suggestions,
  maxTopics,
  teamAllowed,
  prefill = null,
}: {
  locale: Locale
  initialKind: "person" | "brand" | null
  markets: Market[]
  suggestions: string[]
  maxTopics: number
  teamAllowed: boolean
  /** Registrierung über /marken: Markenname, Kategorie, Region vorausgefüllt. */
  prefill?: BrandPrefill | null
}) {
  const t = BRAND_TEXTS[locale].kind
  const [kind, setKind] = useState<"person" | "brand" | null>(initialKind)
  const back = () => setKind(null)

  if (kind === "person") {
    return <StartWizard markets={markets} suggestions={suggestions} maxTopics={maxTopics} teamAllowed={teamAllowed} onBack={back} />
  }

  return (
    <WizardShell>
      {kind === "brand" ? (
        <BrandWizard
          locale={locale}
          markets={markets.map(m => ({ id: m.id, flag: m.flag, language: m.language }))}
          maxTopics={maxTopics}
          defaultMarket={prefill?.market ?? (locale === "de" ? "dach" : "eu")}
          prefill={prefill}
          onBack={back}
        />
      ) : (
        <section>
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-[var(--h-text)]">{t.title}</h2>
          <p className="text-sm text-[var(--h-muted)] mt-1">{t.sub}</p>
          <div className="grid sm:grid-cols-2 gap-3 mt-6">
            {(["person", "brand"] as const).map(k => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className="text-left rounded-2xl border border-[var(--h-line)] hover:border-[#FA5935] p-4 transition-colors"
              >
                <SubjectIcon kind={k} className="text-[#F7B49B]" />
                <span className="block font-medium text-[var(--h-text)] mt-3">{t[k].title}</span>
                <span className="block text-sm text-[var(--h-muted)] mt-1">{t[k].text}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </WizardShell>
  )
}

