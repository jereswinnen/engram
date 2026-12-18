import { and, eq, gte, lte } from "drizzle-orm"
import { db } from "@/db"
import { recordings } from "@/db/schema"
import { ownerPredicate } from "@/lib/auth/ownership"

const LONGEST_RECORDING_MS = 6 * 60 * 60 * 1000
const MIN_OVERLAP_MS = 30 * 1000

type Candidate = {
  id: string
  createdAt: Date
  durationSeconds: number | null
  status: string
}

/**
 * The recording that was being made during a span of time: the one that
 * overlaps it most. A recording starts at `createdAt`, which a device sets to
 * the moment it began.
 */
export function pickOverlappingRecording<T extends Candidate>(
  candidates: T[],
  from: Date,
  until: Date
): T | null {
  let best: T | null = null
  let bestOverlap = 0
  for (const candidate of candidates) {
    const start = candidate.createdAt.getTime()
    const end = start + (candidate.durationSeconds ?? 0) * 1000
    const overlap =
      Math.min(end, until.getTime()) - Math.max(start, from.getTime())
    if (overlap >= MIN_OVERLAP_MS && overlap > bestOverlap) {
      best = candidate
      bestOverlap = overlap
    }
  }
  return best
}

export async function findDeviceRecordingDuring(
  ownerId: string,
  from: Date,
  until: Date
) {
  const candidates = await db
    .select({
      id: recordings.id,
      createdAt: recordings.createdAt,
      durationSeconds: recordings.durationSeconds,
      status: recordings.status,
    })
    .from(recordings)
    .where(
      and(
        ownerPredicate(recordings.ownerId, ownerId),
        eq(recordings.source, "mac"),
        gte(recordings.createdAt, new Date(from.getTime() - LONGEST_RECORDING_MS)),
        lte(recordings.createdAt, until)
      )
    )
  return pickOverlappingRecording(candidates, from, until)
}
