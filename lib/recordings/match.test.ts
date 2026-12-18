import { describe, expect, it, vi } from "vitest"

vi.mock("@/db", () => ({ db: {} }))

import { pickOverlappingRecording } from "./match"

const at = (time: string) => new Date(`2026-12-18T${time}Z`)
const recording = (id: string, start: string, minutes: number) => ({
  id,
  createdAt: at(start),
  durationSeconds: minutes * 60,
  status: "done",
})

describe("pickOverlappingRecording", () => {
  it("takes the recording that was running during the call", () => {
    const morning = recording("morning", "09:06:10", 55)
    const noon = recording("noon", "12:02:40", 17)
    expect(pickOverlappingRecording([morning, noon], at("12:02:54"), at("12:19:34"))).toBe(noon)
  })

  it("takes the one that overlaps most when two touch the call", () => {
    const first = recording("first", "12:02:40", 17)
    const second = recording("second", "12:19:20", 29)
    expect(pickOverlappingRecording([first, second], at("12:19:39"), at("12:48:08"))).toBe(second)
  })

  it("finds none when nothing was recorded then, or hardly", () => {
    const morning = recording("morning", "09:06:10", 55)
    expect(pickOverlappingRecording([morning], at("12:02:54"), at("12:19:34"))).toBeNull()
    expect(pickOverlappingRecording([morning], at("10:01:00"), at("10:30:00"))).toBeNull()
    expect(pickOverlappingRecording([{ ...morning, durationSeconds: null }], at("09:06:24"), at("10:01:20"))).toBeNull()
  })
})
