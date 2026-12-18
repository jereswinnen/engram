import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  recording: null as Record<string, unknown> | null,
  rows: [] as { storageKey: string }[],
  presignedGetUrl: vi.fn(),
}))

vi.mock("@/lib/auth/policy", () => ({
  requirePrincipal: vi.fn(async () => ({
    userId: "user-1",
    mechanism: "session",
    scopes: new Set(["recordings:read"]),
  })),
  isAuthFailure: (value: unknown) => value instanceof Response,
}))
vi.mock("@/lib/recordings/store", () => ({
  getOwnedRecording: vi.fn(async (ownerId: string) =>
    state.recording?.ownerId === ownerId ? state.recording : null
  ),
}))
vi.mock("@/db", () => ({
  db: { select: () => ({ from: () => ({ where: async () => state.rows }) }) },
}))
vi.mock("@/lib/storage", () => ({
  getStorage: () => ({ presignedGetUrl: state.presignedGetUrl }),
}))

import { GET } from "./route"

const recordingID = "386f626f-7d01-4baa-9954-edce960031e6"
const screenID = "0b0e7c1e-58f0-4c53-9d1c-2f6f3a1d2b11"
const get = (screen = screenID) =>
  GET(new NextRequest(`http://localhost/api/recordings/${recordingID}/screens/${screen}`), {
    params: Promise.resolve({ id: recordingID, screenId: screen }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  state.recording = { id: recordingID, ownerId: "user-1" }
  state.rows = [{ storageKey: `screens/${recordingID}/${screenID}.jpg` }]
  state.presignedGetUrl.mockResolvedValue("https://r2.example/picture")
})

describe("GET /api/recordings/[id]/screens/[screenId]", () => {
  it("sends the owner to the picture, for a while", async () => {
    const response = await get()
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("https://r2.example/picture")
    expect(state.presignedGetUrl).toHaveBeenCalledWith(`screens/${recordingID}/${screenID}.jpg`, 3600)
  })

  it("finds nothing of someone else, nothing unknown and nothing that is no id", async () => {
    state.recording = { id: recordingID, ownerId: "user-2" }
    expect((await get()).status).toBe(404)
    state.recording = { id: recordingID, ownerId: "user-1" }
    state.rows = []
    expect((await get()).status).toBe(404)
    expect((await get("../../audio")).status).toBe(404)
    expect(state.presignedGetUrl).not.toHaveBeenCalled()
  })
})
