import type { ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import LegalLayout from '../components/LegalLayout'
import { useTermsVersion } from '../services/terms'
import agb from '../legal-texts/agb.md?raw'
import avv from '../legal-texts/av-vertrag.md?raw'
import wechsel from '../legal-texts/datenexport-und-anbieterwechsel.md?raw'
import leistung from '../legal-texts/leistungsbeschreibung-und-preise.md?raw'

const TEXTS = {
  agb: { title: 'Allgemeine Geschäftsbedingungen', text: agb },
  avv: { title: 'Vertrag zur Auftragsverarbeitung', text: avv },
  wechsel: { title: 'Datenexport und Anbieterwechsel', text: wechsel },
  leistung: { title: 'Leistungsbeschreibung und Preise', text: leistung },
}

const components = {
  h2: ({ children }: { children?: ReactNode }) => <h2 className="!mt-8 text-lg font-bold text-ink">{children}</h2>,
  ul: ({ children }: { children?: ReactNode }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }: { children?: ReactNode }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
  table: ({ children }: { children?: ReactNode }) => <div className="overflow-x-auto"><table className="w-full text-left">{children}</table></div>,
  th: ({ children }: { children?: ReactNode }) => <th className="border-b border-hairline py-2 pr-4 align-top text-ink">{children}</th>,
  td: ({ children }: { children?: ReactNode }) => <td className="border-b border-hairline py-2 pr-4 align-top">{children}</td>,
}

/** AGB, AVV etc. Drafts stay hidden until the server names a published version (TERMS_VERSION). */
export default function LegalText({ name }: { name: keyof typeof TEXTS }) {
  const version = useTermsVersion()
  const { title, text } = TEXTS[name]
  return (
    <LegalLayout title={title}>
      {version === '' && <p className="mt-6 text-sm text-ink/75">Dieses Dokument ist noch nicht veröffentlicht.</p>}
      {version && (
        <div className="mt-6 space-y-3 text-sm leading-relaxed text-ink/75">
          {/* The page already shows the title. */}
          <Markdown remarkPlugins={[remarkGfm]} components={components}>{text.replace(/^# .*\n/, '')}</Markdown>
        </div>
      )}
    </LegalLayout>
  )
}
