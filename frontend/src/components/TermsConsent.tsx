import { Link } from 'react-router-dom'
import { useTermsVersion } from '../services/terms'

const link = 'underline hover:text-accent'

/** Legal part of the sign-up forms. The checkbox appears once AGB and AVV are published. */
export default function TermsConsent({ accepted, onChange }: { accepted: boolean; onChange: (accepted: boolean) => void }) {
  const version = useTermsVersion()
  return (
    <div className="space-y-2 text-xs text-ink/60">
      {version && (
        <label className="flex items-start gap-2">
          <input type="checkbox" required checked={accepted} onChange={(e) => onChange(e.target.checked)} className="mt-0.5" />
          <span>
            Ich handle für ein Unternehmen und akzeptiere die <Link to="/agb" target="_blank" className={link}>AGB</Link> und
            den <Link to="/av-vertrag" target="_blank" className={link}>Vertrag zur Auftragsverarbeitung</Link>.
          </span>
        </label>
      )}
      <p>
        Wie wir Daten verarbeiten, steht in der <Link to="/datenschutz" target="_blank" className={link}>Datenschutzerklärung</Link>.
      </p>
    </div>
  )
}
