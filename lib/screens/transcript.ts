const MAX_CHARS_PER_SCREEN = 1_200
const MAX_CHARS_TOTAL = 24_000
const MIN_LINE_LENGTH = 4

type Screen = { offsetSeconds: number; text: string }

function mmss(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

function key(line: string): string {
  return line.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
}

/**
 * What appeared on the shared screen, as lines for the notes model: for each
 * picture only what was not on an earlier one, since a page that is scrolled
 * or shown again repeats nearly all of its text.
 */
export function buildScreenLines(
  screens: Screen[]
): { offsetSeconds: number; line: string }[] {
  const known = new Set<string>()
  const out: { offsetSeconds: number; line: string }[] = []
  let total = 0
  const ordered = [...screens].sort((a, b) => a.offsetSeconds - b.offsetSeconds)

  for (const screen of ordered) {
    const fresh: string[] = []
    for (const raw of screen.text.split(/\r?\n/)) {
      const line = raw.replace(/\s+/g, " ").trim()
      const k = key(line)
      if (k.length < MIN_LINE_LENGTH || known.has(k)) continue
      known.add(k)
      fresh.push(line)
    }
    if (fresh.length === 0) continue
    let text = fresh.join(" | ")
    if (text.length > MAX_CHARS_PER_SCREEN) {
      text = `${text.slice(0, MAX_CHARS_PER_SCREEN)}…`
    }
    if (total + text.length > MAX_CHARS_TOTAL) break
    total += text.length
    out.push({
      offsetSeconds: screen.offsetSeconds,
      line: `[${mmss(screen.offsetSeconds)}] [Screen] ${text}`,
    })
  }
  return out
}

/** Puts the screen lines between the spoken ones, by time. */
export function mergeScreensIntoTranscript(
  segments: { start: number }[],
  transcriptLines: string[],
  screens: Screen[]
): string {
  const screenLines = buildScreenLines(screens)
  const out: string[] = []
  let next = 0
  segments.forEach((segment, i) => {
    while (
      next < screenLines.length &&
      screenLines[next].offsetSeconds <= segment.start
    ) {
      out.push(screenLines[next++].line)
    }
    out.push(transcriptLines[i])
  })
  while (next < screenLines.length) out.push(screenLines[next++].line)
  return out.join("\n")
}
