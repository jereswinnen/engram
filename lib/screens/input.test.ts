import { describe, expect, it } from "vitest"
import { parseScreenIDs, parseScreensInput } from "./input"

const id = "386f626f-7d01-4baa-9954-edce960031e6"
const screen = { id, offsetSeconds: 12.5, byteCount: 204_800, width: 2560, height: 1600, text: "Dashboard" }

describe("parseScreensInput", () => {
  it("accepts a list of pictures", () => {
    expect(parseScreensInput({ screens: [screen] })).toEqual({ screens: [screen] })
    expect(parseScreensInput({ screens: [{ ...screen, text: undefined }] })).toEqual({
      screens: [{ ...screen, text: "" }],
    })
  })

  it.each([
    [{}, "screens must be a non-empty array"],
    [{ screens: [] }, "screens must be a non-empty array"],
    [{ screens: [{ ...screen, id: "nope" }] }, "id must be a valid UUID"],
    [{ screens: [screen, screen] }, "screen ids must be unique"],
    [{ screens: [{ ...screen, offsetSeconds: -1 }] }, "offsetSeconds must be a non-negative number"],
    [{ screens: [{ ...screen, byteCount: 9 * 1024 * 1024 }] }, "byteCount must be a positive integer of 8 MB or less"],
    [{ screens: [{ ...screen, width: 0 }] }, "width and height must be positive integers"],
    [{ screens: [{ ...screen, text: "x".repeat(20_001) }] }, "text must be a string of 20000 characters or fewer"],
    [{ screens: Array.from({ length: 201 }, () => screen) }, "screens must have 200 items or fewer"],
  ])("refuses %j", (input, error) => {
    expect(parseScreensInput(input)).toEqual({ error })
  })
})

describe("parseScreenIDs", () => {
  it("accepts UUIDs once each, and nothing else", () => {
    expect(parseScreenIDs({ ids: [id, id.toUpperCase()] })).toEqual([id])
    expect(parseScreenIDs({ ids: [] })).toBeNull()
    expect(parseScreenIDs({ ids: ["x"] })).toBeNull()
    expect(parseScreenIDs(null)).toBeNull()
  })
})
