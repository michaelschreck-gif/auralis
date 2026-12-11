import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { crossDomainRedirect, domainConfigFromEnv } from "@/lib/domains"
import { safeNextPath } from "@/lib/halo/onboarding"
import { isLocale, localeFromPath } from "@/lib/i18n/site"
import { TOOL_LANG_COOKIE, TOOL_LANG_HEADER } from "@/lib/i18n/tool-lang"

const PROTECTED_PREFIXES = ["/start", "/weiter", "/p", "/personen", "/konto", "/admin"]

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // Webseite (digital-halo.de) ↔ Tool (app.digital-halo.de) – siehe lib/domains.ts
  const host = request.headers.get("host") ?? ""
  const target = crossDomainRedirect(host, pathname, search, domainConfigFromEnv())
  if (target) return NextResponse.redirect(target, 308)

  const isProtected = PROTECTED_PREFIXES.some(p => pathname === p || pathname.startsWith(p + "/"))
  const isAuthPage = pathname === "/login" || pathname === "/registrieren"

  // Sprache der Seite für <html lang> (app/layout.tsx): Pfad /en, /fr – auf Login/Registrierung ?lang=
  const langParam = request.nextUrl.searchParams.get("lang")
  const lang = isAuthPage && langParam && isLocale(langParam) ? langParam : localeFromPath(pathname)
  request.headers.set("x-halo-lang", lang)

  if (!isProtected && !isAuthPage) return NextResponse.next({ request })

  // Sprache der Marken-Oberfläche im Tool (lib/i18n/tool-locale.ts): ?lang= merkt sich ein Cookie,
  // damit sie nach Login und Registrierung erhalten bleibt. Der Rest des Tools bleibt Deutsch.
  const langCookie = request.cookies.get(TOOL_LANG_COOKIE)?.value
  const toolLang = langParam && isLocale(langParam) ? langParam : isLocale(langCookie) ? langCookie : "de"
  request.headers.set(TOOL_LANG_HEADER, toolLang)
  const rememberLang = <T extends NextResponse>(res: T): T => {
    if (langParam && isLocale(langParam) && langParam !== langCookie) {
      res.cookies.set(TOOL_LANG_COOKIE, langParam, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" })
    }
    return res
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Ziel nach dem Login mitgeben – auf admin.digital-halo.de sonst /weiter → Tool-Domain ohne Sitzung.
  if (!user && isProtected) {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", pathname + search)
    return rememberLang(NextResponse.redirect(login))
  }

  if (user && isAuthPage) {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/weiter")
    return rememberLang(NextResponse.redirect(new URL(next, request.url)))
  }

  return rememberLang(supabaseResponse)
}

export const config = {
  matcher: [
    "/", "/en", "/en/:path*", "/fr", "/fr/:path*", "/login", "/registrieren",
    "/start", "/weiter", "/p/:path*", "/personen/:path*", "/konto/:path*",
    "/auth/:path*", "/admin/:path*",
    "/warteliste", "/kontakt", "/demo", "/marken", "/legal/:path*", "/docs/:path*", "/u/:path*",
  ],
}
