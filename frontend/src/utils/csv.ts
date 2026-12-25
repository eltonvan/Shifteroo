/** A table German Excel opens correctly: semicolons, decimal commas, umlauts. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    if (typeof value === 'number') return String(value).replace('.', ',')
    // Excel would run a name like "=1+1" as a formula.
    const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    return `"${text.replace(/"/g, '""')}"`
  }
  return '\ufeff' + rows.map((row) => row.map(cell).join(';')).join('\r\n')
}

export function download(content: Blob, name: string) {
  const url = URL.createObjectURL(content)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
