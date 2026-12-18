import { NextResponse } from "next/server"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "@/db"
import { recordingScreens } from "@/db/schema"
import { isAuthFailure, requirePrincipal } from "@/lib/auth/policy"
import { runEnhancement } from "@/lib/pipeline"
import { isDirectUploadID } from "@/lib/recordings/direct-upload"
import { getOwnedRecording } from "@/lib/recordings/store"
import { parseScreenIDs } from "@/lib/screens/input"
import { canAddScreens } from "@/lib/screens/store"
import { getStorage } from "@/lib/storage"

type RouteContext = { params: Promise<{ id: string }> }

// Confirms the pictures that were uploaded. When the notes of the recording
// were already written, they are written again with what was on screen.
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
  const ids = parseScreenIDs(body)
  if (!ids) {
    return NextResponse.json(
      { error: "ids must be a non-empty array of UUIDs" },
      { status: 400 }
    )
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

  const pending = await db
    .select()
    .from(recordingScreens)
    .where(
      and(
        eq(recordingScreens.recordingId, recording.id),
        inArray(recordingScreens.id, ids),
        isNull(recordingScreens.uploadedAt)
      )
    )

  const storage = getStorage()
  const uploaded: string[] = []
  const missing: string[] = []
  await Promise.all(
    pending.map(async (screen) => {
      const object = await storage.head(screen.storageKey)
      if (object?.size === screen.byteCount) uploaded.push(screen.id)
      else missing.push(screen.id)
    })
  )

  if (uploaded.length > 0) {
    await db
      .update(recordingScreens)
      .set({ uploadedAt: new Date() })
      .where(
        and(
          eq(recordingScreens.recordingId, recording.id),
          inArray(recordingScreens.id, uploaded)
        )
      )
    // Notes that are being written take the screens along by themselves.
    if (recording.status === "done") {
      runEnhancement(principal.userId, recording.id).catch(() => {})
    }
  }

  return NextResponse.json({ uploaded: uploaded.length, missing })
}
