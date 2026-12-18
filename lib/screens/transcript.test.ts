import { describe, expect, it } from "vitest"
import { buildScreenLines, mergeScreensIntoTranscript } from "./transcript"

describe("buildScreenLines", () => {
  it("gives for each picture only what was not on an earlier one", () => {
    const lines = buildScreenLines([
      { offsetSeconds: 65, text: "Dashboard\nOpen tickets 1\nImport contacts" },
      { offsetSeconds: 72, text: "Open tickets 1\nImport contacts\nStep 2: confirm each company" },
      { offsetSeconds: 80, text: "Dashboard\nOpen tickets 1" },
    ])
    expect(lines.map((l) => l.line)).toEqual([
      "[1:05] [Screen] Dashboard | Open tickets 1 | Import contacts",
      "[1:12] [Screen] Step 2: confirm each company",
    ])
  })

  it("orders by time, skips scraps and tolerates reading differences in spacing and case", () => {
    const lines = buildScreenLines([
      { offsetSeconds: 30, text: "floor  PLAN, level 1\nok" },
      { offsetSeconds: 10, text: "Floor plan level 1" },
    ])
    expect(lines).toEqual([
      { offsetSeconds: 10, line: "[0:10] [Screen] Floor plan level 1" },
    ])
  })

  it("keeps one picture and the whole of them within bounds", () => {
    const long = Array.from({ length: 400 }, (_, i) => `Row number ${i} of the table`).join("\n")
    const [one] = buildScreenLines([{ offsetSeconds: 0, text: long }])
    expect(one.line.length).toBeLessThan(1_300)

    const many = Array.from({ length: 200 }, (_, n) => ({
      offsetSeconds: n,
      text: Array.from({ length: 60 }, (_, i) => `Page ${n} row ${i} of the table`).join("\n"),
    }))
    const total = buildScreenLines(many).reduce((sum, l) => sum + l.line.length, 0)
    expect(total).toBeLessThan(30_000)
  })
})

describe("mergeScreensIntoTranscript", () => {
  it("puts what was on screen between what was said, by time", () => {
    const out = mergeScreensIntoTranscript(
      [{ start: 5 }, { start: 40 }],
      ["[0:05] Ruben: Let me share my screen", "[0:40] Bjorn: Looks good"],
      [
        { offsetSeconds: 20, text: "Import of contacts" },
        { offsetSeconds: 90, text: "Seventy-five new companies" },
      ]
    )
    expect(out.split("\n")).toEqual([
      "[0:05] Ruben: Let me share my screen",
      "[0:20] [Screen] Import of contacts",
      "[0:40] Bjorn: Looks good",
      "[1:30] [Screen] Seventy-five new companies",
    ])
  })

  it("is the transcript itself when there are no screens", () => {
    expect(mergeScreensIntoTranscript([{ start: 0 }], ["[0:00] A: hi"], [])).toBe("[0:00] A: hi")
  })
})
