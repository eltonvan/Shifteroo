const BREAK_OPTIONS = [0, 15, 30, 45, 60]

// Statutory minimum break (ArbZG § 4) for the time since clock-in.
export function requiredBreak(clockedInAt: string, now: Date) {
  const hours = (now.getTime() - new Date(clockedInAt).getTime()) / 3_600_000
  return hours > 9 ? 45 : hours > 6 ? 30 : 0
}

export default function BreakPicker({ value, onChange, clockedInAt, now = new Date() }: {
  value: number | null
  onChange: (minutes: number) => void
  clockedInAt: string
  now?: Date
}) {
  const needed = requiredBreak(clockedInAt, now)
  return (
    <>
      <fieldset className="mt-5">
        <legend className="text-body mb-2 w-full">Wie lange war die Pause? (Minuten)</legend>
        <div className="grid grid-cols-5 gap-2">
          {BREAK_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={value === m}
              onClick={() => onChange(m)}
              className={`h-12 rounded-xl border ${value === m ? 'bg-accent border-accent text-white' : 'bg-paper border-hairline text-ink'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </fieldset>
      {value !== null && value < needed && (
        <p className="text-sm text-terracotta mt-2">
          Gesetzlich vorgeschrieben sind hier mindestens {needed} Minuten. Bitte nur tatsächlich genommene Pausen angeben.
        </p>
      )}
    </>
  )
}
