import { headers } from "next/headers"
import { isLocale, type Locale } from "./site"
import { TOOL_LANG_HEADER } from "./tool-lang"

/** Sprache der Marken-Oberfläche für Server-Komponenten (siehe lib/i18n/tool-lang.ts), sonst Deutsch. */
export async function toolLocale(): Promise<Locale> {
  const lang = (await headers()).get(TOOL_LANG_HEADER)
  return isLocale(lang) ? lang : "de"
}
