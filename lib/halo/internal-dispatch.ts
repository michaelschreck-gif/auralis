/**
 * Ziel für interne Aufrufe aus dem Cron (/api/internal/run-job, /api/internal/run-tracking).
 *
 * Vercel ruft den Cron über die Deployment-URL (auralis-….vercel.app) auf; die ist per
 * Vercel Authentication geschützt und beantwortet interne Aufrufe mit 401, bevor unsere
 * Route läuft. In Production geht der Aufruf deshalb an die öffentliche App-Domain
 * (NEXT_PUBLIC_APP_URL). Ist „Protection Bypass for Automation“ aktiv, liegt dessen Secret
 * in VERCEL_AUTOMATION_BYPASS_SECRET und wird zusätzlich mitgeschickt (z. B. für Previews).
 * Reine Funktion ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

export type InternalTarget = { origin: string; headers: Record<string, string> }

export function internalTarget(requestOrigin: string, env: Record<string, string | undefined>): InternalTarget {
  const app = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "")
  const origin = env.VERCEL_ENV === "production" && app && /^https?:\/\//.test(app) ? app : requestOrigin
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${env.CRON_SECRET}`,
  }
  const bypass = env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim()
  if (bypass) headers["x-vercel-protection-bypass"] = bypass
  return { origin, headers }
}
