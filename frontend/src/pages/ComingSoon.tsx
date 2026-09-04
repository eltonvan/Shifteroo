interface Props {
  title: string
  description?: string
}

export default function ComingSoon({ title, description }: Props) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
      <div className="bg-lilac-50 border border-lilac-200 rounded-4xl p-8 max-w-md w-full">
        <div className="text-4xl mb-4">🚧</div>
        <h2 className="text-xl font-extrabold text-blackish mb-2">{title}</h2>
        <p className="text-sm text-blackish/50">{description || `Das Modul "${title}" ist in Vorbereitung und bald verfügbar.`}</p>
      </div>
    </div>
  )
}