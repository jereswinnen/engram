import Link from "next/link"

type Screen = { id: string; offsetSeconds: number; width: number; height: number }

function clock(seconds: number) {
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = (total % 60).toString().padStart(2, "0")
  return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${s}` : `${m}:${s}`
}

// What was shared on screen, in order. The picture opens at full size; its
// time starts the recording there.
export function SharedScreens({
  recordingId,
  screens,
}: {
  recordingId: string
  screens: Screen[]
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {screens.map((screen) => {
        const src = `/api/recordings/${recordingId}/screens/${screen.id}`
        return (
          <li key={screen.id} className="min-w-0">
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              className="block overflow-hidden rounded-lg border bg-muted/40 transition-shadow hover:shadow-sm"
            >
              {/* Served from storage through a short-lived address: not for the image optimizer. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`Shared screen at ${clock(screen.offsetSeconds)}`}
                width={screen.width}
                height={screen.height}
                loading="lazy"
                decoding="async"
                className="aspect-[16/10] w-full object-cover object-top"
              />
            </a>
            <Link
              href={`/recordings/${recordingId}?t=${Math.floor(screen.offsetSeconds)}`}
              className="mt-1.5 inline-block text-[11px] text-muted-foreground tabular-nums hover:text-foreground"
            >
              {clock(screen.offsetSeconds)}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
