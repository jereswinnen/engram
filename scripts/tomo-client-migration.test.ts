import { readFileSync, readdirSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/db", () => ({ db: {} }))

import { TOMO_CLIENT_REGISTRATION } from "./register-oauth-clients"

describe("the migration that registers Tomo", () => {
  it("says the same as the script that can do it by hand", () => {
    const file = readdirSync("drizzle").find((name) => name.includes("tomo_oauth_client"))
    const sql = readFileSync(`drizzle/${file}`, "utf8")
    const r = TOMO_CLIENT_REGISTRATION
    for (const value of [r.clientId, r.name, ...r.redirectUris, r.tokenEndpointAuthMethod, r.type, ...r.grantTypes, ...r.responseTypes, ...r.scopes]) {
      expect(sql).toContain(`'${value}'`)
    }
    expect(sql).toContain('ON CONFLICT ("client_id") DO NOTHING')
    expect(sql).not.toContain("client_secret")
  })
})
