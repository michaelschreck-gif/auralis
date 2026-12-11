/**
 * Sprache der Marken-Oberfläche im Tool (Halo für Marken, Etappe M2).
 * proxy.ts liest ?lang=en|fr bzw. dieses Cookie und reicht die Sprache als Header
 * x-halo-tool-lang weiter; Seiten lesen sie mit toolLocale() (lib/i18n/tool-locale.ts).
 * Reine Daten, auch im Proxy nutzbar.
 */
export const TOOL_LANG_COOKIE = "halo_lang"
export const TOOL_LANG_HEADER = "x-halo-tool-lang"
