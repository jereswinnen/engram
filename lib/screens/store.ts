import { and, asc, eq, isNotNull } from "drizzle-orm"
import { db } from "@/db"
import { recordingScreens } from "@/db/schema"
import type { AuthPrincipal } from "@/lib/auth/principal"

export const SCREEN_CONTENT_TYPE = "image/jpeg"

/**
 * Screens are made by another app on the same Mac than the one that made the
 * recording, so they come in over another connection of the same account.
 * Adding them is limited to that: the owner's own device recordings, over
 * OAuth. It grants nothing else on the recording.
 */
export function canAddScreens(
  recording: { ownerId: string | null; source: string },
  principal: AuthPrincipal
): boolean {
  return (
    principal.mechanism === "oauth" &&
    recording.ownerId === principal.userId &&
    recording.source === "mac"
  )
}

/** The pictures that arrived, in the order they were shown. */
export async function listUploadedScreens(recordingId: string) {
  return db
    .select({
      id: recordingScreens.id,
      offsetSeconds: recordingScreens.offsetSeconds,
      width: recordingScreens.width,
      height: recordingScreens.height,
    })
    .from(recordingScreens)
    .where(
      and(
        eq(recordingScreens.recordingId, recordingId),
        isNotNull(recordingScreens.uploadedAt)
      )
    )
    .orderBy(asc(recordingScreens.offsetSeconds))
}

export async function listRecordingScreens(recordingId: string) {
  return db
    .select()
    .from(recordingScreens)
    .where(eq(recordingScreens.recordingId, recordingId))
    .orderBy(asc(recordingScreens.offsetSeconds))
}
