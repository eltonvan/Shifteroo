import { Link } from 'react-router-dom'
import LegalLayout, { Fill, LegalSection } from '../components/LegalLayout'
import { operator, updated } from '../legal'
import { usePublicConfig } from '../services/terms'

export default function Datenschutz() {
  const google = Boolean(usePublicConfig()?.google_client_id)
  return (
    <LegalLayout title="Datenschutzerklärung">
      <p className="mt-2 text-sm text-ink/55">Stand: {updated}</p>

      <LegalSection title="1. Verantwortlicher">
        <p>
          Verantwortlich für die Verarbeitung personenbezogener Daten auf dieser Website ist:<br />
          <Fill value={operator.name} />, <Fill value={operator.address} />, <Fill value={operator.postalCity} /><br />
          E-Mail: <Fill value={operator.email} />, Telefon: <Fill value={operator.phone} />
        </p>
        <p>
          Shifteroo ist eine Software zur Zeiterfassung und Schichtplanung für Betriebe. Zwei Rollen sind zu unterscheiden:
          Für die Website, die Registrierung und das Benutzerkonto der Betriebsinhaber sind wir Verantwortlicher.
          Die Daten der Beschäftigten eines Betriebs (Arbeitszeiten, Schichten, PIN) verarbeiten wir im Auftrag des jeweiligen
          Betriebs als Auftragsverarbeiter nach Art. 28 DSGVO; verantwortlich ist dort der Betrieb. Die Betriebe schließen dazu
          mit uns einen Vertrag zur Auftragsverarbeitung.
        </p>
      </LegalSection>

      <LegalSection title="2. Aufruf der Website und Server-Protokolle">
        <p>
          Beim Aufruf verarbeitet unser Server technisch notwendige Daten: IP-Adresse, Datum und Uhrzeit, aufgerufene Adresse,
          Statuscode und Browserkennung. Das dient dem sicheren und stabilen Betrieb sowie der Abwehr von Angriffen
          (Art. 6 Abs. 1 lit. f DSGVO). Die Größe der Protokolle ist begrenzt; ältere Einträge werden automatisch überschrieben.
        </p>
        <p>
          Der Server steht in Deutschland. Der Datenverkehr läuft über die Infrastruktur von Cloudflare (Cloudflare, Inc., USA;
          Tunnel und Schutz vor Angriffen). Dabei werden Ihre IP-Adresse und die übertragenen Daten durch Cloudflare
          verarbeitet. Cloudflare ist unter dem EU-US Data Privacy Framework zertifiziert; ergänzend gelten
          Standardvertragsklauseln der EU-Kommission.
        </p>
      </LegalSection>

      <LegalSection title="3. Registrierung und Benutzerkonto">
        <p>
          Bei der Registrierung verarbeiten wir Vor- und Nachname, Benutzername, E-Mail-Adresse und Ihr Passwort (nur als
          verschlüsselter Hashwert). Für Ihren Betrieb speichern Sie zusätzlich Firmenname, Anschrift, Steuernummer und Standorte.
          Akzeptieren Sie dabei AGB und Auftragsverarbeitung, speichern wir Version und Zeitpunkt als Nachweis.
          Rechtsgrundlage ist die Durchführung des Nutzungsvertrags bzw. vorvertraglicher Maßnahmen (Art. 6 Abs. 1 lit. b DSGVO).
          Wir speichern Ihre Daten, solange das Konto besteht, und löschen sie danach, soweit keine gesetzliche Aufbewahrungspflicht
          entgegensteht.
        </p>
        <p>
          Zum Schutz vor Missbrauch zählen wir fehlgeschlagene Anmeldungen je Konto und Netzwerkadresse für 15 Minuten
          (Art. 6 Abs. 1 lit. f DSGVO).
        </p>
        {google && (
          <p>
            <strong>Anmeldung mit Google (freiwillig):</strong> Statt mit einem Passwort können Sie sich mit Ihrem Google-Konto
            anmelden (Google Ireland Limited, Dublin, Irland). Erst wenn Sie auf „Mit Google“ klicken, wechselt Ihr Browser zu Google;
            vorher werden keine Daten an Google übertragen. Google erfährt dabei, dass Sie sich bei Shifteroo anmelden, und
            verarbeitet unter anderem Ihre IP-Adresse. Wir erhalten von Google Ihren Namen, Ihre E-Mail-Adresse, Ihr Profilbild (das wir
            nicht speichern) und eine Kennung Ihres Google-Kontos, die wir mit Ihrem Konto speichern
            (Art. 6 Abs. 1 lit. b DSGVO). Google kann Daten in die USA übermitteln; Google LLC ist unter dem EU-US Data Privacy
            Framework zertifiziert. Während der Anmeldung liegt ein einmaliger Prüfwert im Sitzungsspeicher Ihres Browsers.
          </p>
        )}
      </LegalSection>

      <LegalSection title="4. Zeiterfassung und Schichtplanung">
        <p>
          Betriebe erfassen mit Shifteroo Beschäftigtendaten: Name, Standort, Vertragsart, Arbeitszeiten (Beginn, Ende, Pausen),
          Schichten, Korrekturen mit Begründung und Protokoll, bei Minijobs Stundenlohn und Verdienst sowie eine persönliche
          PIN für die Stempeluhr. PINs werden nicht im Klartext gespeichert. Die Stempeluhr (Tablet) arbeitet auch ohne
          Internetverbindung; dazu speichert das Gerät die Namen der Mitarbeiter seines Standorts, eine nicht umkehrbar
          verschlüsselte Prüfsumme der PINs und noch nicht übertragene Stempelungen.
        </p>
        <p>
          Das Stempeln per Smartphone und NFC-Tag ist nur im WLAN des Betriebs möglich. Dazu vergleicht der Server die
          Netzwerkadresse des Smartphones mit der des Tablets; die zuletzt gesehene Adresse des Tablets wird gespeichert.
        </p>
        <p>
          Rechtsgrundlage beim Betrieb sind die gesetzliche Pflicht zur Arbeitszeitaufzeichnung (§ 16 Abs. 2 ArbZG, Art. 6 Abs. 1 lit. c DSGVO
          bzw. § 26 BDSG) und das Beschäftigungsverhältnis. Zeitnachweise werden nicht gelöscht, sondern nur nachvollziehbar korrigiert,
          damit gesetzliche Aufbewahrungsfristen eingehalten werden können. Wie lange der Betrieb Daten aufbewahrt, entscheidet
          der Betrieb im Rahmen dieser Fristen. Beschäftigte wenden sich für Auskunft, Berichtigung und Löschung zunächst an ihren Arbeitgeber.
        </p>
      </LegalSection>

      <LegalSection title="5. Anmeldung und lokaler Speicher">
        <p>
          Wir setzen keine Werbe- oder Analyse-Cookies. Zur Anmeldung legt Ihr Browser bzw. Ihre App ein Sitzungs-Token im lokalen
          Speicher ab; auf dem Server ist davon nur ein Hashwert gespeichert. Das Token wird beim Abmelden oder nach 60 Tagen ohne Nutzung
          ungültig. Die Stempeluhr speichert Kopplung, Mitarbeiterliste und offene Stempelungen lokal. Dieser Zugriff ist für den
          ausdrücklich gewünschten Dienst unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG).
        </p>
      </LegalSection>

      <LegalSection title="6. Sicherheitsprüfung (Cloudflare Turnstile)">
        <p>
          Bei Registrierung und „Passwort vergessen“ binden wir Cloudflare Turnstile ein, um automatisierten Missbrauch zu verhindern.
          Dabei werden Daten Ihres Browsers (u. a. IP-Adresse, Browser- und Geräteinformationen) an Cloudflare, Inc. (USA) übertragen
          (Art. 6 Abs. 1 lit. f DSGVO; Absicherung wie unter Nr. 2). Das Skript wird nur auf diesen Seiten geladen.
        </p>
      </LegalSection>

      <LegalSection title="7. E-Mail-Versand (Brevo)">
        <p>
          Systemnachrichten, etwa der Link zum Zurücksetzen des Passworts, versenden wir über Brevo (Sendinblue SAS, Paris, Frankreich).
          Brevo erhält dazu Ihre E-Mail-Adresse und den Inhalt der Nachricht (Art. 6 Abs. 1 lit. b DSGVO). Wir senden keine Werbe-E-Mails.
        </p>
      </LegalSection>

      <LegalSection title="8. Schriftarten">
        <p>Die verwendeten Schriftarten werden von unserem eigenen Server geladen. Es findet keine Verbindung zu Google Fonts statt.</p>
      </LegalSection>

      <LegalSection title="9. Datensicherung">
        <p>
          Wir sichern die Datenbank täglich, damit nach einem Ausfall keine Daten verloren gehen (Art. 6 Abs. 1 lit. f und
          Art. 32 DSGVO). Eine Kopie wird vor der Übertragung verschlüsselt und bei Cloudflare, Inc. (USA; Dienst R2)
          gespeichert; Cloudflare kann den Inhalt nicht lesen. Für die Übermittlung gilt die unter Nr. 2 genannte Absicherung.
          Gelöschte Daten können bis zum Ablauf der Sicherungen dort enthalten sein:
          {' '}<Fill value={operator.backupRetention} />.
        </p>
      </LegalSection>

      <LegalSection title="10. Zahlung (Stripe)">
        <p>
          Bestellt ein Betrieb kostenpflichtig, wickelt Stripe (Stripe Payments Europe, Ltd., Dublin, Irland) Zahlung und
          Rechnung ab. Stripe erhält dazu Name, Anschrift und USt-IdNr. des Betriebs, die E-Mail-Adresse des Inhabers und die
          Zahl der berechneten Mitarbeiter (Art. 6 Abs. 1 lit. b DSGVO). Zahlungsdaten geben Sie direkt bei Stripe ein; wir
          sehen und speichern sie nicht. Daten einzelner Mitarbeiter und Arbeitszeiten gehen nicht an Stripe. Stripe kann Daten
          an Stripe, Inc. (USA) übermitteln, die unter dem EU-US Data Privacy Framework zertifiziert ist.
        </p>
      </LegalSection>

      <LegalSection title="11. Ihre Rechte">
        <p>
          Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18),
          Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21 DSGVO).
          Eine erteilte Einwilligung können Sie jederzeit mit Wirkung für die Zukunft widerrufen. Wenden Sie sich dazu an <Fill value={operator.email} />.
        </p>
        <p>
          Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, z. B. bei: <Fill value={operator.supervisoryAuthority} />.
        </p>
        <p>
          Die Bereitstellung der Daten ist für die Nutzung von Shifteroo erforderlich; ohne sie ist ein Konto nicht möglich.
          Eine automatisierte Entscheidungsfindung einschließlich Profiling findet nicht statt.
        </p>
      </LegalSection>

      <p className="mt-10 text-sm text-ink/55">
        <Link to="/impressum" className="hover:text-accent">Impressum</Link>
      </p>
    </LegalLayout>
  )
}
