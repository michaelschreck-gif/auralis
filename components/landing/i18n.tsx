"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { Locale } from "@/lib/i18n/site"
import { de } from "./dict/de"
import { en } from "./dict/en"
import { fr } from "./dict/fr"
import type { SiteDict } from "./dict/types"

export const SITE_DICTS: Record<Locale, SiteDict> = { de, en, fr }

const DictContext = createContext<SiteDict>(de)
/** Halo für Marken (M3): Links „Für Marken“ nur mit HALO_BRANDS für alle Konten. */
const BrandsContext = createContext(false)

export function SiteDictProvider({ locale, brands = false, children }: { locale: Locale; brands?: boolean; children: ReactNode }) {
  return (
    <DictContext.Provider value={SITE_DICTS[locale]}>
      <BrandsContext.Provider value={brands}>{children}</BrandsContext.Provider>
    </DictContext.Provider>
  )
}

export function useBrands(): boolean {
  return useContext(BrandsContext)
}

/** Texte der Startseite in der aktuellen Sprache. */
export function useT(): SiteDict {
  return useContext(DictContext)
}
