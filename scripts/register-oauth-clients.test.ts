import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  existing: null as { id: string; clientSecret: string | null } | null,
  inserted: [] as Record<string, unknown>[],
  updated: [] as Record<string, unknown>[],
}))

vi.mock("@/db", () => {
  const tx = {
    query: {
      oauthClient: {
        findFirst: vi.fn(async () => state.existing),
      },
    },
    insert: vi.fn(() => ({
      values: vi.fn(async (value: Record<string, unknown>) => {
        state.inserted.push(value)
      }),
    })),
    update: vi.fn(() => ({
      set: vi.fn((value: Record<string, unknown>) => ({
        where: vi.fn(async () => {
          state.updated.push(value)
        }),
      })),
    })),
  }
  return {
    db: {
      transaction: vi.fn(async (callback: (value: typeof tx) => unknown) =>
        callback(tx)
      ),
    },
  }
})

import {
  MAC_CLIENT_REGISTRATION,
  TOMO_CLIENT_REGISTRATION,
  provisionOAuthClients,
} from "./register-oauth-clients"

describe("Mac OAuth client provisioning", () => {
  beforeEach(() => {
    state.existing = null
    state.inserted = []
    state.updated = []
  })

  it("creates the fixed public PKCE clients without a secret", async () => {
    await expect(provisionOAuthClients()).resolves.toEqual({
      "engram-macos": "created",
      "tomo-macos": "created",
    })
    expect(state.inserted).toHaveLength(2)
    expect(state.inserted[0]).toMatchObject({
      ...MAC_CLIENT_REGISTRATION,
      clientId: "engram-macos",
      tokenEndpointAuthMethod: "none",
      public: true,
      requirePKCE: true,
    })
    expect(state.inserted[1]).toMatchObject({
      ...TOMO_CLIENT_REGISTRATION,
      clientId: "tomo-macos",
      redirectUris: ["be.jeremys.tomo://oauth/callback"],
      tokenEndpointAuthMethod: "none",
      public: true,
      requirePKCE: true,
    })
    for (const inserted of state.inserted) {
      expect(inserted).not.toHaveProperty("clientSecret")
    }
  })

  it("updates the same rows on repeat and refuses a confidential collision", async () => {
    state.existing = { id: "stable-row-id", clientSecret: null }
    await expect(provisionOAuthClients()).resolves.toEqual({
      "engram-macos": "updated",
      "tomo-macos": "updated",
    })
    await provisionOAuthClients()
    expect(state.inserted).toHaveLength(0)
    expect(state.updated).toHaveLength(4)

    state.existing = { id: "stable-row-id", clientSecret: "secret" }
    await expect(provisionOAuthClients()).rejects.toThrow(
      "refusing to replace it"
    )
  })
})
