import { type ChangeEvent, useState } from 'react'
import { useCollection } from '../data/context'
import { fromCsv, fromJson, toCsv, toJson } from '../domain/backup'
import { isOwned } from '../domain/collection'
import { type Collection, emptyCollection } from '../domain/types'
import { count, date } from '../lib/format'
import { ACCENTS, applyAccent, currentAccent, lastBackup, rememberBackup } from '../lib/preferences'

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const day = () => new Date().toLocaleDateString('sv-SE')

export function Perfil({ onSignOut }: { onSignOut: () => void }) {
  const { data, store, synced } = useCollection()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [accent, setAccent] = useState(currentAccent)
  const [, setExports] = useState(0)

  function exportAs(kind: 'json' | 'csv', source: Collection = data, prefix = 'hondana') {
    if (kind === 'json') download(`${prefix}-${day()}.json`, toJson(source), 'application/json')
    else download(`${prefix}-${day()}.csv`, toCsv(source), 'text/csv')
    rememberBackup()
    setExports((n) => n + 1)
  }

  async function replace(next: Collection, question: string, done: string) {
    setError('')
    setMessage('')
    if (!window.confirm(question)) return
    const current = await store.read()
    // Antes de sustituir nada, se descarga lo que hay ahora.
    if (current.series.length + current.shelves.length > 0) exportAs('json', current, 'hondana-antes-de-cambiar')
    try {
      await store.replaceAll(next)
      setMessage(done)
    } catch {
      setError('No se ha podido completar. Tu colección no ha cambiado; revisa la conexión.')
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setError('')
    setMessage('')
    let next: Collection
    try {
      const content = await file.text()
      next = file.name.toLowerCase().endsWith('.csv') ? fromCsv(content) : fromJson(content)
    } catch (problem) {
      setError((problem as Error).message)
      return
    } finally {
      input.value = ''
    }
    const owned = next.volumes.filter(isOwned).length
    await replace(
      next,
      `Se sustituirá toda tu colección por la del archivo (${count(owned, 'tomo')}). Antes se descargará una copia de la actual. ¿Seguir?`,
      `Importado: ${count(next.series.length, 'serie')} y ${count(owned, 'tomo')}.`,
    )
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <h1 className="font-title text-[28px] font-bold">Perfil y copias</h1>
      <p className="text-sm text-muted">{synced ? 'Sincronizado con el servidor.' : 'Sin sincronizar: estás viendo la copia local.'}</p>

      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
        <h2 className="font-semibold">Copia de seguridad</h2>
        <p className="text-sm text-muted">Última copia: {lastBackup() ? date(lastBackup()!) : 'nunca en este dispositivo'}.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-primary" onClick={() => exportAs('json')}>Exportar JSON</button>
          <button type="button" className="btn-secondary" onClick={() => exportAs('csv')}>Exportar CSV</button>
        </div>
        <label className="btn-secondary">
          Importar un archivo
          <input type="file" accept=".json,.csv,application/json,text/csv" className="sr-only" onChange={(e) => void importFile(e)} />
        </label>
        <button
          type="button"
          className="btn-secondary text-missing"
          onClick={() => void replace(emptyCollection(), '¿Borrar TODA la colección? Antes se descargará una copia.', 'Colección borrada.')}
        >
          Borrar todo
        </button>
        {message && <p role="status" className="text-sm text-owned">{message}</p>}
        {error && <p role="alert" className="text-sm text-missing">{error}</p>}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
        <h2 className="font-semibold">Color de acento</h2>
        <div role="group" aria-label="Color de acento" className="flex gap-3">
          {ACCENTS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Acento ${color}`}
              aria-pressed={accent === color}
              onClick={() => { applyAccent(color); setAccent(color) }}
              className={`size-12 cursor-pointer rounded-full border-4 ${accent === color ? 'border-text' : 'border-transparent'}`}
              style={{ background: color }}
            />
          ))}
        </div>
      </section>

      <button type="button" className="btn-secondary" onClick={onSignOut}>Cerrar sesión</button>
    </div>
  )
}
