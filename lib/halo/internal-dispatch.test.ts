import { test } from "node:test"
import assert from "node:assert/strict"
import { internalTarget } from "./internal-dispatch.ts"

const DEPLOYMENT = "https://auralis-abc123-auralis-projects1.vercel.app"

test("internalTarget: Production geht an die öffentliche App-Domain statt an die geschützte Deployment-URL", () => {
  const t = internalTarget(DEPLOYMENT, { VERCEL_ENV: "production", NEXT_PUBLIC_APP_URL: "https://app.digital-halo.de/", CRON_SECRET: "s" })
  assert.equal(t.origin, "https://app.digital-halo.de")
  assert.equal(t.headers.Authorization, "Bearer s")
  assert.equal(t.headers["x-vercel-protection-bypass"], undefined)
})

test("internalTarget: außerhalb von Production oder ohne gültige App-URL bleibt die Anfrage-URL", () => {
  assert.equal(internalTarget(DEPLOYMENT, { VERCEL_ENV: "preview", NEXT_PUBLIC_APP_URL: "https://app.digital-halo.de" }).origin, DEPLOYMENT)
  assert.equal(internalTarget(DEPLOYMENT, { VERCEL_ENV: "production" }).origin, DEPLOYMENT)
  assert.equal(internalTarget(DEPLOYMENT, { VERCEL_ENV: "production", NEXT_PUBLIC_APP_URL: "kaputt" }).origin, DEPLOYMENT)
})

test("internalTarget: Bypass-Secret wird mitgeschickt, wenn vorhanden", () => {
  const t = internalTarget(DEPLOYMENT, { VERCEL_ENV: "preview", VERCEL_AUTOMATION_BYPASS_SECRET: "b", CRON_SECRET: "s" })
  assert.equal(t.headers["x-vercel-protection-bypass"], "b")
})
