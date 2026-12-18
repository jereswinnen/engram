import { NextRequest, NextResponse } from "next/server"
import { isAuthFailure, requirePrincipal } from "@/lib/auth/policy"
import { getOwnedRecordingBundle } from "@/lib/recordings/store"
import { listUploadedScreens } from "@/lib/screens/store"
import { getRecordingSpeakerMap } from "@/lib/speakers/store"
import { nameForLabel } from "@/lib/transcript/speaker-names"

// All there is to show of one recording, for an app: its notes, who said
// what, and when which screen was shared. The sound and the pictures have
// routes of their own.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const principal = await requirePrincipal(request, {
    scopes: ["recordings:read", "transcripts:read"],
  })
  if (isAuthFailure(principal)) return principal

  const { id } = await params
  const bundle = await getOwnedRecordingBundle(principal.userId, id)
  if (!bundle) return NextResponse.json({ error: "not found" }, { status: 404 })
  const { recording, transcription, enhancement } = bundle

  const [speakers, screens] = await Promise.all([
    getRecordingSpeakerMap(principal.userId, id).catch(
      () => ({}) as Record<string, string>
    ),
    listUploadedScreens(recording.id).catch(() => []),
  ])

  return NextResponse.json({
    recording: {
      id: recording.id,
      title: recording.title,
      startedAt: recording.createdAt.toISOString(),
      durationSeconds: recording.durationSeconds,
      status: recording.status,
    },
    notes: enhancement
      ? {
          overview: enhancement.overview,
          keyPoints: enhancement.keyPoints,
          decisions: enhancement.decisions,
          actionItems: enhancement.actionItems,
          chapters: enhancement.chapters,
          openQuestions: enhancement.openQuestions,
        }
      : null,
    transcript: transcription
      ? transcription.segments.map((segment) => ({
          start: segment.start,
          end: segment.end,
          speaker: nameForLabel(segment.speaker ?? "Speaker ?", speakers),
          text: segment.text,
        }))
      : null,
    screens,
  })
}
