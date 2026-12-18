import { NextResponse } from "next/server"
import { isAuthFailure, requirePrincipal } from "@/lib/auth/policy"
import { findDeviceRecordingDuring } from "@/lib/recordings/match"

const LONGEST_SPAN_MS = 12 * 60 * 60 * 1000

function parseDate(value: string | null): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

// Finds the device recording that was being made during a call, for another
// app of the same account that has something to add to it.
export async function GET(request: Request) {
  const principal = await requirePrincipal(request, {
    scopes: ["recordings:write"],
    mechanisms: ["oauth"],
  })
  if (isAuthFailure(principal)) return principal

  const params = new URL(request.url).searchParams
  const from = parseDate(params.get("from"))
  const until = parseDate(params.get("until"))
  if (
    !from ||
    !until ||
    until <= from ||
    until.getTime() - from.getTime() > LONGEST_SPAN_MS
  ) {
    return NextResponse.json(
      { error: "from and until must be dates at most 12 hours apart" },
      { status: 400 }
    )
  }

  const recording = await findDeviceRecordingDuring(
    principal.userId,
    from,
    until
  )
  if (!recording) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  return NextResponse.json({
    id: recording.id,
    startedAt: recording.createdAt.toISOString(),
    durationSeconds: recording.durationSeconds,
    status: recording.status,
  })
}
