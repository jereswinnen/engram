import { isDirectUploadID } from "@/lib/recordings/direct-upload"

export const MAX_SCREENS_PER_REQUEST = 200
export const MAX_SCREEN_BYTES = 8 * 1024 * 1024
const MAX_TEXT_LENGTH = 20_000
const MAX_OFFSET_SECONDS = 24 * 60 * 60
const MAX_DIMENSION = 16_384

export type ScreenInput = {
  id: string
  offsetSeconds: number
  byteCount: number
  width: number
  height: number
  text: string
}

type ParseResult =
  | { screens: ScreenInput[]; error?: never }
  | { screens?: never; error: string }

function isIntegerBetween(value: unknown, min: number, max: number) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  )
}

export function parseScreensInput(value: unknown): ParseResult {
  const list =
    value && typeof value === "object"
      ? (value as Record<string, unknown>).screens
      : null
  if (!Array.isArray(list) || list.length === 0) {
    return { error: "screens must be a non-empty array" }
  }
  if (list.length > MAX_SCREENS_PER_REQUEST) {
    return {
      error: `screens must have ${MAX_SCREENS_PER_REQUEST} items or fewer`,
    }
  }

  const screens: ScreenInput[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (!item || typeof item !== "object") {
      return { error: "each screen must be an object" }
    }
    const input = item as Record<string, unknown>
    const id = typeof input.id === "string" ? input.id.trim().toLowerCase() : ""
    if (!isDirectUploadID(id)) return { error: "id must be a valid UUID" }
    if (seen.has(id)) return { error: "screen ids must be unique" }
    seen.add(id)

    const offsetSeconds = input.offsetSeconds
    if (
      typeof offsetSeconds !== "number" ||
      !Number.isFinite(offsetSeconds) ||
      offsetSeconds < 0 ||
      offsetSeconds > MAX_OFFSET_SECONDS
    ) {
      return { error: "offsetSeconds must be a non-negative number" }
    }
    if (!isIntegerBetween(input.byteCount, 1, MAX_SCREEN_BYTES)) {
      return { error: "byteCount must be a positive integer of 8 MB or less" }
    }
    if (
      !isIntegerBetween(input.width, 1, MAX_DIMENSION) ||
      !isIntegerBetween(input.height, 1, MAX_DIMENSION)
    ) {
      return { error: "width and height must be positive integers" }
    }
    const text = input.text ?? ""
    if (typeof text !== "string" || text.length > MAX_TEXT_LENGTH) {
      return { error: "text must be a string of 20000 characters or fewer" }
    }

    screens.push({
      id,
      offsetSeconds,
      byteCount: input.byteCount as number,
      width: input.width as number,
      height: input.height as number,
      text,
    })
  }
  return { screens }
}

export function parseScreenIDs(value: unknown): string[] | null {
  const list =
    value && typeof value === "object"
      ? (value as Record<string, unknown>).ids
      : null
  if (
    !Array.isArray(list) ||
    list.length === 0 ||
    list.length > MAX_SCREENS_PER_REQUEST
  ) {
    return null
  }
  const ids: string[] = []
  for (const item of list) {
    if (typeof item !== "string" || !isDirectUploadID(item.trim())) return null
    ids.push(item.trim().toLowerCase())
  }
  return [...new Set(ids)]
}
