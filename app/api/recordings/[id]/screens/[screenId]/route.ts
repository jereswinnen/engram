import { NextRequest, NextResponse } from "next/server"
import { and, eq, isNotNull } from "drizzle-orm"
import { db } from "@/db"
import { recordingScreens } from "@/db/schema"
import { isAuthFailure, requirePrincipal } from "@/lib/auth/policy"
import { isDirectUploadID } from "@/lib/recordings/direct-upload"
import { getOwnedRecording } from "@/lib/recordings/store"
import { getStorage } from "@/lib/storage"

// One picture of the shared screen, for whoever may read the recording.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; screenId: string }> }
) {
  const principal = await requirePrincipal(req, { scopes: ["recordings:read"] })
  if (isAuthFailure(principal)) return principal

  const { id, screenId } = await params
  const recording = isDirectUploadID(screenId)
    ? await getOwnedRecording(principal.userId, id)
    : null
  if (!recording) {
    return NextResponse.json({ error: "not found" }, { status: 404 })
  }
  const [screen] = await db
    .select({ storageKey: recordingScreens.storageKey })
    .from(recordingScreens)
    .where(
      and(
        eq(recordingScreens.recordingId, recording.id),
        eq(recordingScreens.id, screenId.toLowerCase()),
        isNotNull(recordingScreens.uploadedAt)
      )
    )
  if (!screen) {
    return NextResponse.json({ error: "not found" }, { status: 404 })
  }
  const url = await getStorage().presignedGetUrl(screen.storageKey, 3600)
  return NextResponse.redirect(url)
}
