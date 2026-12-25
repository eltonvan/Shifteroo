// The operator's details for Impressum (§ 5 DDG) and Datenschutz (Art. 13 DSGVO).
// Fill in every value that starts with "[" before the site is advertised: such values
// are shown highlighted on the pages, so a forgotten one is easy to spot.
export const operator = {
  // Natural person or company exactly as registered, e.g. "Max Mustermann" or "Muster GmbH".
  name: '[Name bzw. Firma ergänzen]',
  // Companies also: legal form, register court + number, managing director(s).
  legalForm: '',
  address: '[Straße und Hausnummer]',
  postalCity: '[PLZ Ort]',
  email: '[E-Mail-Adresse ergänzen]',
  phone: '[Telefonnummer ergänzen]',
  // Leave empty if there is none (e.g. small business under § 19 UStG).
  vatId: '',
  // Data protection authority responsible for the operator's place of residence / seat.
  // How long deleted data can survive in backups, e.g. 'höchstens 90 Tage'. Must match the server's settings.
  backupRetention: '[Aufbewahrungsdauer der Sicherungen ergänzen]',
  supervisoryAuthority: '[zuständige Landesdatenschutzbehörde ergänzen]',
}

export const pending = (value: string) => value.startsWith('[')
export const updated = 'Dezember 2026'
