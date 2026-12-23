import LegalLayout, { Fill, LegalSection } from '../components/LegalLayout'
import { operator } from '../legal'

export default function Impressum() {
  return (
    <LegalLayout title="Impressum">
      <LegalSection title="Angaben gemäß § 5 DDG">
        <p>
          <Fill value={operator.name} /><br />
          {operator.legalForm && <>{operator.legalForm}<br /></>}
          <Fill value={operator.address} /><br />
          <Fill value={operator.postalCity} /><br />
          Deutschland
        </p>
      </LegalSection>
      <LegalSection title="Kontakt">
        <p>
          Telefon: <Fill value={operator.phone} /><br />
          E-Mail: <Fill value={operator.email} />
        </p>
      </LegalSection>
      {operator.vatId && (
        <LegalSection title="Umsatzsteuer-ID">
          <p>Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: {operator.vatId}</p>
        </LegalSection>
      )}
      <LegalSection title="Verbraucherstreitbeilegung">
        <p>
          Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer
          Verbraucherschlichtungsstelle teilzunehmen. Shifteroo richtet sich ausschließlich an Unternehmer.
        </p>
      </LegalSection>
    </LegalLayout>
  )
}
