import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  bundle: null as Record<string, unknown> | null,
  requirePrincipal: vi.fn(),
}))

vi.mock("@/lib/auth/policy", () => ({
  requirePrincipal: state.requirePrincipal,
  isAuthFailure: (value: unknown) => value instanceof Response,
}))
vi.mock("@/lib/recordings/store", () => ({
  getOwnedRecordingBundle: vi.fn(async (ownerId: string) =>
    ownerId === "user-1" ? state.bundle : null
  ),
}))
vi.mock("@/lib/speakers/store", () => ({
  getRecordingSpeakerMap: vi.fn(async () => ({ speaker_0: "Bjorn" })),
}))
vi.mock("@/lib/screens/store", () => ({
  listUploadedScreens: vi.fn(async () => [
    { id: "s1", offsetSeconds: 65.2, width: 2560, height: 1600 },
  ]),
}))

import { GET } from "./route"

const id = "386f626f-7d01-4baa-9954-edce960031e6"
const get = () =>
  GET(new NextRequest(`http://localhost/api/recordings/${id}/meeting`), {
    params: Promise.resolve({ id }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  state.requirePrincipal.mockResolvedValue({
    userId: "user-1",
    mechanism: "oauth",
    scopes: new Set(["recordings:read", "transcripts:read"]),
  })
  state.bundle = {
    recording: {
      id,
      title: "Weekly sync",
      createdAt: new Date("2026-12-18T12:02:52.000Z"),
      durationSeconds: 1020,
      status: "done",
      storageKey: "audio/secret.m4a",
    },
    transcription: {
      segments: [
        { start: 5, end: 9, text: "Let me share my screen", speaker: "speaker_0" },
        { start: 10, end: 12, text: "Go ahead" },
      ],
    },
    enhancement: {
      overview: "O",
      keyPoints: ["K"],
      decisions: ["D"],
      actionItems: [{ text: "A", owner: "Bjorn", due: null }],
      chapters: [{ title: "C", gist: "G", startSeconds: 5 }],
      openQuestions: ["Q"],
      model: "not for apps",
    },
  }
})

describe("GET /api/recordings/[id]/meeting", () => {
  it("gives the notes, who said what and the screens, and nothing about where things are stored", async () => {
    const response = await get()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      recording: { id, title: "Weekly sync", startedAt: "2026-12-18T12:02:52.000Z", durationSeconds: 1020, status: "done" },
      notes: {
        overview: "O",
        keyPoints: ["K"],
        decisions: ["D"],
        actionItems: [{ text: "A", owner: "Bjorn", due: null }],
        chapters: [{ title: "C", gist: "G", startSeconds: 5 }],
        openQuestions: ["Q"],
      },
      transcript: [
        { start: 5, end: 9, speaker: "Bjorn", text: "Let me share my screen" },
        { start: 10, end: 12, speaker: "Speaker ?", text: "Go ahead" },
      ],
      screens: [{ id: "s1", offsetSeconds: 65.2, width: 2560, height: 1600 }],
    })
    expect(state.requirePrincipal).toHaveBeenCalledWith(expect.anything(), {
      scopes: ["recordings:read", "transcripts:read"],
    })
  })

  it("says what is not there yet with null", async () => {
    state.bundle = { ...state.bundle, transcription: undefined, enhancement: undefined }
    const body = await (await get()).json()
    expect(body.notes).toBeNull()
    expect(body.transcript).toBeNull()
  })

  it("finds nothing of someone else", async () => {
    state.requirePrincipal.mockResolvedValue({ userId: "user-2", mechanism: "oauth", scopes: new Set() })
    expect((await get()).status).toBe(404)
  })
})
