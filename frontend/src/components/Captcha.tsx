import { useState } from 'react'

export default function Captcha() {
  const [checked, setChecked] = useState(false)

  return (
    <label className="flex items-center gap-3 px-4 py-3 border border-hairline rounded-xl bg-wash/50 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => setChecked(e.target.checked)}
        className="h-4 w-4 rounded border-hairline text-accent focus:ring-muted"
      />
      <span className="text-sm text-muted">Ich bin kein Roboter</span>
      {checked && (
        <span className="ml-auto text-xs text-sage-700 font-semibold">✓</span>
      )}
    </label>
  )
}
