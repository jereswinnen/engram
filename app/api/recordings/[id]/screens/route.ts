import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { recordingScreens } from "@/db/schema"
import { isAuthFailure, requirePrincipal } from "@/lib/auth/policy"
import { isDirectUploadID } from "@/lib/recordings/direct-upload"
import { getOwnedRecording } from "@/lib/recordings/store"
import { parseScreensInput } from "@/lib/screens/input"
import { SCREEN_CONTENT_TYPE, canAddScreens } from "@/lib/screens/store"
import { buildScreenKey, getStorage } from "@/lib/storage"

type RouteContext = { params: Promise<{ id: string }> }

// Registers pictures of the shared screen for a recording and returns where
// to upload each. Safe to repeat: a picture that is already there is skipped.
export async function POST(request: Request, context: RouteContext) {
  const principal = await requirePrincipal(request, {
    scopes: ["recordings:write"],
    mechanisms: ["oauth"],
  })
  if (isAuthFailure(principal)) return principal

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "A valid JSON body is required" },
      { status: 400 }
    )
  }
  const parsed = parseScreensInput(body)
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const { id } = await context.params
  if (!isDirectUploadID(id)) {
    return NextResponse.json(
      { error: "id must be a valid UUID" },
      { status: 400 }
    )
  }
  const recording = await getOwnedRecording(principal.userId, id)
  if (!recording || !canAddScreens(recording, principal)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  const existing = await db
    .select({
      id: recordingScreens.id,
      recordingId: recordingScreens.recordingId,
      uploadedAt: recordingScreens.uploadedAt,
    })
    .from(recordingScreens)
    .where(eq(recordingScreens.recordingId, recording.id))
  const known = new Map(existing.map((screen) => [screen.id, screen]))

  const fresh = parsed.screens.filter((screen) => !known.has(screen.id))
  if (fresh.length > 0) {
    const inserted = await db
      .insert(recordingScreens)
      .values(
        fresh.map((screen) => ({
          id: screen.id,
          recordingId: recording.id,
          offsetSeconds: screen.offsetSeconds,
          storageKey: buildScreenKey(recording.id, screen.id),
          contentType: SCREEN_CONTENT_TYPE,
          byteCount: screen.byteCount,
          width: screen.width,
          height: screen.height,
          text: screen.text,
        }))
      )
      .onConflictDoNothing({ target: recordingScreens.id })
      .returning({ id: recordingScreens.id })
    // An id that is taken and not of this recording belongs to another one.
    if (inserted.length !== fresh.length) {
      return NextResponse.json(
        { error: "Screen ID is already in use" },
        { status: 409 }
      )
    }
  }

  const storage = getStorage()
  const screens = await Promise.all(
    parsed.screens.map(async (screen) => {
      if (known.get(screen.id)?.uploadedAt) {
        return { id: screen.id, upload: null }
      }
      const url = await storage.presignedPutUrl(
        buildScreenKey(recording.id, screen.id),
        SCREEN_CONTENT_TYPE
      )
      return {
        id: screen.id,
        upload: { url, headers: { "Content-Type": SCREEN_CONTENT_TYPE } },
      }
    })
  )
  return NextResponse.json({ screens })
}
