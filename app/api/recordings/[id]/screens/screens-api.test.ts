import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  principal: {} as Record<string, unknown>,
  recording: null as Record<string, unknown> | null,
  rows: [] as Record<string, unknown>[],
  taken: new Set<string>(),
  head: vi.fn(),
  presignedPutUrl: vi.fn(),
  runEnhancement: vi.fn(),
}))

vi.mock("@/lib/auth/policy", () => ({
  requirePrincipal: vi.fn(async () => state.principal),
  isAuthFailure: (value: unknown) => value instanceof Response,
}))

vi.mock("@/lib/recordings/store", () => ({
  getOwnedRecording: vi.fn(async (ownerId: string) =>
    state.recording?.ownerId === ownerId ? state.recording : null
  ),
}))

// The routes read all rows of the recording, or the ones still to confirm.
vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => state.rows }) }),
    insert: () => ({
      values: (values: Record<string, unknown>[]) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            const added = values.filter((v) => !state.taken.has(v.id as string))
            state.rows.push(...added.map((v) => ({ ...v, uploadedAt: null })))
            return added.map((v) => ({ id: v.id }))
          },
        }),
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          state.rows = state.rows.map((row) => ({ ...row, ...values }))
        },
      }),
    }),
  },
}))

vi.mock("@/lib/storage", () => ({
  buildScreenKey: (recordingId: string, id: string) => `screens/${recordingId}/${id}.jpg`,
  getStorage: () => ({ head: state.head, presignedPutUrl: state.presignedPutUrl }),
}))

vi.mock("@/lib/pipeline", () => ({ runEnhancement: state.runEnhancement }))

import { POST as addScreens } from "./route"
import { POST as completeScreens } from "./complete/route"

const recordingID = "386f626f-7d01-4baa-9954-edce960031e6"
const screenID = "0b0e7c1e-58f0-4c53-9d1c-2f6f3a1d2b11"
const otherID = "7a1d9a52-0a41-4c0b-8a55-5d3a0a1b2c33"
const context = { params: Promise.resolve({ id: recordingID }) }
const screen = (id = screenID) => ({ id, offsetSeconds: 65.2, byteCount: 204_800, width: 2560, height: 1600, text: "Dashboard" })

function post(path: string, body: unknown) {
  return new Request(`http://localhost/api/recordings/${recordingID}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  state.principal = {
    userId: "user-1",
    mechanism: "oauth",
    connectionId: "another-app",
    scopes: new Set(["recordings:write"]),
  }
  state.recording = { id: recordingID, ownerId: "user-1", source: "mac", status: "done", createdByConnectionId: "the-recorder" }
  state.rows = []
  state.taken = new Set()
  state.head.mockResolvedValue({ size: 204_800 })
  state.presignedPutUrl.mockResolvedValue("https://r2.example/upload")
  state.runEnhancement.mockResolvedValue(undefined)
})

describe("POST /api/recordings/[id]/screens", () => {
  it("registers pictures from another app of the same account and says where to upload them", async () => {
    const response = await addScreens(post("screens", { screens: [screen()] }), context)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      screens: [{ id: screenID, upload: { url: "https://r2.example/upload", headers: { "Content-Type": "image/jpeg" } } }],
    })
    expect(state.rows).toEqual([
      expect.objectContaining({
        id: screenID,
        recordingId: recordingID,
        offsetSeconds: 65.2,
        storageKey: `screens/${recordingID}/${screenID}.jpg`,
        contentType: "image/jpeg",
        text: "Dashboard",
      }),
    ])
    expect(state.presignedPutUrl).toHaveBeenCalledWith(`screens/${recordingID}/${screenID}.jpg`, "image/jpeg")
  })

  it("can be repeated: what is uploaded is skipped, what is not gets a new address", async () => {
    state.rows = [
      { id: screenID, recordingId: recordingID, uploadedAt: new Date() },
      { id: otherID, recordingId: recordingID, uploadedAt: null },
    ]
    const response = await addScreens(post("screens", { screens: [screen(), screen(otherID)] }), context)

    const body = await response.json()
    expect(body.screens[0]).toEqual({ id: screenID, upload: null })
    expect(body.screens[1].upload.url).toBe("https://r2.example/upload")
    expect(state.rows).toHaveLength(2)
  })

  it("refuses an id that belongs to another recording", async () => {
    state.taken.add(screenID)
    const response = await addScreens(post("screens", { screens: [screen()] }), context)
    expect(response.status).toBe(409)
  })

  it("does not find a recording of someone else, an upload from the web, or one over the old token", async () => {
    state.recording = { ...state.recording, ownerId: "user-2" }
    expect((await addScreens(post("screens", { screens: [screen()] }), context)).status).toBe(404)

    state.recording = { ...state.recording, ownerId: "user-1", source: "upload" }
    expect((await addScreens(post("screens", { screens: [screen()] }), context)).status).toBe(404)

    state.recording = { ...state.recording, source: "mac" }
    state.principal = { ...state.principal, mechanism: "legacy-mac" }
    expect((await addScreens(post("screens", { screens: [screen()] }), context)).status).toBe(404)
    expect(state.rows).toHaveLength(0)
  })

  it("refuses what is no list of pictures", async () => {
    const response = await addScreens(post("screens", { screens: [{ ...screen(), byteCount: 0 }] }), context)
    expect(response.status).toBe(400)
  })
})

describe("POST /api/recordings/[id]/screens/complete", () => {
  beforeEach(() => {
    state.rows = [{ id: screenID, recordingId: recordingID, storageKey: "k", byteCount: 204_800, uploadedAt: null }]
  })

  it("confirms what is there and has finished notes written again", async () => {
    const response = await completeScreens(post("screens/complete", { ids: [screenID] }), context)

    expect(await response.json()).toEqual({ uploaded: 1, missing: [] })
    expect(state.rows[0].uploadedAt).toBeInstanceOf(Date)
    expect(state.runEnhancement).toHaveBeenCalledWith("user-1", recordingID)
  })

  it("leaves notes that are still being made alone", async () => {
    state.recording = { ...state.recording, status: "transcribing" }
    await completeScreens(post("screens/complete", { ids: [screenID] }), context)
    expect(state.runEnhancement).not.toHaveBeenCalled()
  })

  it("reports a picture that did not arrive whole, and writes no notes for it", async () => {
    state.head.mockResolvedValue({ size: 100 })
    const response = await completeScreens(post("screens/complete", { ids: [screenID] }), context)

    expect(await response.json()).toEqual({ uploaded: 0, missing: [screenID] })
    expect(state.rows[0].uploadedAt).toBeNull()
    expect(state.runEnhancement).not.toHaveBeenCalled()
  })

  it("refuses what is no list of ids", async () => {
    expect((await completeScreens(post("screens/complete", { ids: [] }), context)).status).toBe(400)
  })
})
