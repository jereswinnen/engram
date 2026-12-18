import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ find: vi.fn() }))

vi.mock("@/lib/auth/policy", () => ({
  requirePrincipal: vi.fn(async () => ({
    userId: "user-1",
    mechanism: "oauth",
    scopes: new Set(["recordings:write"]),
  })),
  isAuthFailure: (value: unknown) => value instanceof Response,
}))
vi.mock("@/lib/recordings/match", () => ({ findDeviceRecordingDuring: state.find }))

import { GET } from "./route"

const get = (query: string) => GET(new Request(`http://localhost/api/recordings/match?${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  state.find.mockResolvedValue({
    id: "386f626f-7d01-4baa-9954-edce960031e6",
    createdAt: new Date("2026-12-18T12:02:40.000Z"),
    durationSeconds: 1020,
    status: "done",
  })
})

describe("GET /api/recordings/match", () => {
  it("returns the recording of the caller's account that was made then", async () => {
    const response = await get("from=2026-12-18T12:02:54Z&until=2026-12-18T12:19:34Z")

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      id: "386f626f-7d01-4baa-9954-edce960031e6",
      startedAt: "2026-12-18T12:02:40.000Z",
      durationSeconds: 1020,
      status: "done",
    })
    expect(state.find).toHaveBeenCalledWith(
      "user-1",
      new Date("2026-12-18T12:02:54Z"),
      new Date("2026-12-18T12:19:34Z")
    )
  })

  it("says so when there is none", async () => {
    state.find.mockResolvedValue(null)
    expect((await get("from=2026-12-18T12:02:54Z&until=2026-12-18T12:19:34Z")).status).toBe(404)
  })

  it("refuses a span that is none", async () => {
    expect((await get("from=2026-12-18T12:02:54Z")).status).toBe(400)
    expect((await get("from=2026-12-18T12:19:34Z&until=2026-12-18T12:02:54Z")).status).toBe(400)
    expect((await get("from=2026-12-17T00:00:00Z&until=2026-12-18T12:02:54Z")).status).toBe(400)
    expect(state.find).not.toHaveBeenCalled()
  })
})
