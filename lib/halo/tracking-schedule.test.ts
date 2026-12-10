import { test } from "node:test"
import assert from "node:assert/strict"
import {
  berlinMonthStart, isRegularDue, manualAvailable, manualRunsSince, nextRegularAt, pickDueTrackingTopics, shadowAllowsAccount, shadowConfig,
  uiAllowsAccount, uiConfig,
} from "./tracking-schedule.ts"

test("Schattenbetrieb: aus ohne Variable, Kontenliste und Tageslimit", () => {
  assert.equal(shadowConfig({}).enabled, false)
  const c = shadowConfig({ HALO_TRACKING_V2_SHADOW: "1", HALO_TRACKING_V2_SHADOW_ACCOUNTS: " a, b ,", HALO_TRACKING_V2_SHADOW_MAX_PER_DAY: "5" })
  assert.deepEqual(c, { enabled: true, accountIds: ["a", "b"], maxPerDay: 5 })
  assert.ok(shadowAllowsAccount(c, "a"))
  assert.ok(!shadowAllowsAccount(c, "z"))
  assert.ok(shadowAllowsAccount(shadowConfig({ HALO_TRACKING_V2_SHADOW: "1" }), "z"))
  assert.equal(shadowConfig({ HALO_TRACKING_V2_SHADOW: "1", HALO_TRACKING_V2_SHADOW_MAX_PER_DAY: "x" }).maxPerDay, 20)
})

test("Reguläre Messung: fällig ohne Vorgänger und nach dem Intervall", () => {
  const now = new Date("2026-12-04T06:00:00Z")
  assert.ok(isRegularDue(null, 28, now))
  assert.ok(!isRegularDue("2026-11-20T06:00:00Z", 28, now))
  assert.ok(isRegularDue("2026-11-06T06:00:00Z", 28, now))
  assert.equal(nextRegularAt("2026-11-20T06:00:00Z", 28)!.toISOString(), "2026-12-18T06:00:00.000Z")
  assert.equal(nextRegularAt(null, 28), null)
})

test("Nachmessung: eine je Monat", () => {
  assert.ok(manualAvailable(1, 0))
  assert.ok(!manualAvailable(1, 1))
  assert.ok(!manualAvailable(0, 0))
})

test("Monatsanfang in Berlin, Winter- und Sommerzeit", () => {
  assert.equal(berlinMonthStart(new Date("2026-12-04T10:00:00Z")), "2026-11-30T23:00:00.000Z")
  assert.equal(berlinMonthStart(new Date("2026-07-15T10:00:00Z")), "2026-06-30T22:00:00.000Z")
  // 31.12. 23:30 UTC ist in Berlin schon Januar.
  assert.equal(berlinMonthStart(new Date("2026-12-31T23:30:00Z")), "2026-12-31T23:00:00.000Z")
})

test("Oberfläche: aus ohne Variable, sonst für alle oder die genannten Konten", () => {
  assert.ok(!uiAllowsAccount(uiConfig({}), "a"))
  assert.ok(uiAllowsAccount(uiConfig({ HALO_TRACKING_V2: "1" }), "a"))
  const c = uiConfig({ HALO_TRACKING_V2: "1", HALO_TRACKING_V2_ACCOUNTS: "a,b" })
  assert.ok(uiAllowsAccount(c, "b"))
  assert.ok(!uiAllowsAccount(c, "z"))
})

test("Nachmessungen: Zeilen eines Laufs (ein Tag) zählen einmal", () => {
  assert.equal(manualRunsSince([]), 0)
  assert.equal(manualRunsSince(["2026-12-03T10:00:00Z", "2026-12-03T10:01:00Z", "2026-12-03T10:02:00Z"]), 1)
  assert.equal(manualRunsSince(["2026-12-03T10:00:00Z", "2026-12-10T10:00:00Z"]), 2)
})

test("Halo für Marken: Marken immer fällig, Personen nur im Schattenbetrieb freigegebener Konten", () => {
  const topics = [
    { id: "t1", person_id: "p1" },
    { id: "t2", person_id: "b1" },
    { id: "t3", person_id: "b1" },
    { id: "t4", person_id: "p2" },
    { id: "t5", person_id: "b2" },
  ]
  const subjects = new Map([
    ["p1", { accountId: "a1", kind: "person" as const }],
    ["p2", { accountId: "a2", kind: "person" as const }],
    ["b1", { accountId: "a1", kind: "brand" as const }],
    ["b2", { accountId: "a2", kind: "brand" as const }],
  ])
  const off = shadowConfig({})
  assert.deepEqual(
    pickDueTrackingTopics({ topics, subjects, measured: new Set(["t3"]), shadow: off, brandMaxPerDay: 20 }),
    { brands: ["t2", "t5"], persons: [] },
  )
  const onlyA1 = shadowConfig({ HALO_TRACKING_V2_SHADOW: "1", HALO_TRACKING_V2_SHADOW_ACCOUNTS: "a1" })
  assert.deepEqual(
    pickDueTrackingTopics({ topics, subjects, measured: new Set(), shadow: onlyA1, brandMaxPerDay: 1 }),
    { brands: ["t2"], persons: ["t1"] },
  )
  // Unbekannter Messgegenstand (gelöscht) wird übersprungen.
  assert.deepEqual(
    pickDueTrackingTopics({ topics: [{ id: "tx", person_id: "weg" }], subjects, measured: new Set(), shadow: onlyA1, brandMaxPerDay: 5 }),
    { brands: [], persons: [] },
  )
})
