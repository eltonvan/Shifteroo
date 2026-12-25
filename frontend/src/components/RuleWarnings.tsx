/** Working-time rules that the last save breaks. It was saved; this is for the manager to know. */
export default function RuleWarnings({ warnings, onClose }: { warnings: string[]; onClose: () => void }) {
  if (!warnings.length) return null
  return (
    <div role="status" className="mb-3 flex items-start justify-between gap-3 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-900">
      <div>
        <strong>Gespeichert. Hinweis zum Arbeitszeitgesetz:</strong>
        <ul className="ml-5 list-disc">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      </div>
      <button type="button" onClick={onClose} aria-label="Hinweis schließen">✕</button>
    </div>
  )
}
