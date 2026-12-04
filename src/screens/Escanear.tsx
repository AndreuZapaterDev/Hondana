import { Check, MapPin, Rows3, X } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toIsbn13 } from '../../supabase/functions/_shared/isbn'
import type { CoverResult } from '../../supabase/functions/_shared/cover'
import type { ShelfResult } from '../../supabase/functions/_shared/shelf'
import { Camera, type ScanMode } from '../components/Camera'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { PlacePicker } from '../components/fields'
import { ShelfReview } from '../components/ShelfReview'
import { Cover, Dialog, Field, Segmented } from '../components/ui'
import { SAVE_ERROR, useCollection } from '../data/context'
import { isOwned, locationLabel } from '../domain/collection'
import { findByIsbn, propose, proposeFromCover, type Proposal } from '../domain/scan'
import { type Confirmed, type Place, planSave } from '../domain/scanSave'
import { planShelf, type ShelfRow, shelfRows } from '../domain/shelf'
import type { Series, Volume } from '../domain/types'
import { decoder } from '../lib/barcode'
import { count } from '../lib/format'

const PLACE = 'hondana.guardando'
const savedPlace = (): Place => {
  try {
    return JSON.parse(localStorage.getItem(PLACE)!) ?? { board_id: null, shelf_row: 'front' }
  } catch {
    return { board_id: null, shelf_row: 'front' }
  }
}

type Step =
  | { kind: 'scanning' }
  | { kind: 'looking'; isbn: string }
  | { kind: 'analyzing' }
  | { kind: 'shelf'; rows: ShelfRow[] }
  | { kind: 'owned'; volumeId: string; isbn: string | null }
  | { kind: 'confirm'; proposal: Proposal; notice: string | null; photo?: { blob: Blob; seconds: string | null }; offerCover?: boolean }

const COVER_ERRORS: Record<Exclude<CoverResult['status'], 'ok'>, string> = {
  quota: 'Se ha agotado la cuota gratuita de la IA. Rellena los datos a mano o escanea el ISBN.',
  no_key: 'Falta la clave de Gemini en el servidor (mira el README). Rellena los datos a mano.',
  bad_key: 'Gemini ha rechazado la clave: revísala. Rellena los datos a mano.',
  failed: 'No se ha podido reconocer la portada. Rellena los datos a mano.',
}

const SHELF_ERRORS: Record<Exclude<ShelfResult['status'], 'ok'>, string> = {
  quota: 'Se ha agotado la cuota gratuita de la IA. Prueba más tarde o escanea los ISBN.',
  no_key: 'Falta la clave de Gemini en el servidor (mira el README).',
  bad_key: 'Gemini ha rechazado la clave: revísala.',
  failed: 'No se ha podido reconocer la estantería. Prueba con otra foto.',
}

/** Lo último añadido: un tomo, o todos los de una foto de estantería. */
interface Added {
  count: number
  series: Series
  volume: Volume
  detail: string
  undo: () => Promise<void>
}

export function Escanear() {
  const { data, loading, store, services } = useCollection()
  const [mode, setMode] = useState<ScanMode>('isbn')
  /** ISBN que no apareció en ninguna fuente y se asociará a la portada. */
  const [pending, setPending] = useState<string | null>(null)
  /** Para ignorar respuestas que llegan después de cancelar. */
  const request = useRef(0)
  const [step, setStep] = useState<Step>({ kind: 'scanning' })
  const [dialog, setDialog] = useState<'isbn' | 'place' | null>(null)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState(savedPlace)
  const [added, setAdded] = useState<Added[]>([])

  // Si la balda recordada ya no existe, se guarda sin ubicar.
  const place: Place = data.boards.some((b) => b.id === chosen.board_id) ? chosen : { board_id: null, shelf_row: 'front' }
  const last = added.at(-1)
  const total = added.reduce((sum, entry) => sum + entry.count, 0)

  function cancel() {
    request.current++
    setStep({ kind: 'scanning' })
  }

  function changeMode(next: ScanMode, isbn: string | null = null) {
    setMode(next)
    setPending(isbn)
    setError('')
    cancel()
  }

  async function scanned(isbn: string) {
    const id = ++request.current
    setError('')
    setPending(null)
    // Primero, mi colección: responde al momento y sin conexión.
    const local = await store.read()
    const mine = findByIsbn(local, isbn)
    if (mine && isOwned(mine)) return setStep({ kind: 'owned', volumeId: mine.id, isbn: null })

    setStep({ kind: 'looking', isbn })
    let proposal: Proposal
    let notice: string | null = null
    let offerCover = false
    try {
      const result = await services.lookup(isbn)
      proposal = propose(local, result, isbn)
      if (!result.found) {
        offerCover = true
        notice = result.unavailable
          ? 'No se ha podido consultar este ISBN. Rellena los datos a mano.'
          : 'Ninguna fuente conoce este ISBN. Rellena los datos a mano: la próxima vez se reconocerá.'
      }
    } catch {
      proposal = propose(local, null, isbn)
      offerCover = true
      notice = 'No se ha podido consultar este ISBN. Rellena los datos a mano.'
    }
    if (id !== request.current) return

    // Un pedido o un "lo quiero" que ya tenía este ISBN: se completa ese mismo.
    if (mine) {
      const edition = local.editions.find((e) => e.id === mine.edition_id)!
      const series = local.series.find((s) => s.id === edition.series_id)!
      proposal = { ...proposal, title: series.title, seriesId: series.id, editionId: edition.id, publisher: edition.publisher ?? '', format: edition.format, number: mine.number, hint: null }
      notice = null
      offerCover = false
    }

    const sameNumber = local.volumes.find((v) => v.edition_id === proposal.editionId && v.number === proposal.number && proposal.number !== null && isOwned(v))
    setStep(sameNumber ? { kind: 'owned', volumeId: sameNumber.id, isbn } : { kind: 'confirm', proposal, notice, offerCover })
  }

  async function analyze(blob: Blob) {
    const id = ++request.current
    const start = Date.now()
    setError('')
    setStep({ kind: 'analyzing' })
    let result: CoverResult
    try {
      const { series } = await store.read()
      result = await services.recognize(await services.shrink(blob, 1024), series.map((s) => s.title))
    } catch {
      result = { status: 'failed' }
    }
    const local = await store.read()
    if (id !== request.current) return

    if (result.status !== 'ok') {
      return setStep({ kind: 'confirm', proposal: propose(local, null, pending), notice: COVER_ERRORS[result.status], photo: { blob, seconds: null } })
    }
    // Un ISBN leído en la propia portada puede ser de un tomo que ya tengo.
    const seen = !pending && result.cover.isbn_si_visible
    const mine = seen ? findByIsbn(local, seen) : undefined
    if (mine && isOwned(mine)) return setStep({ kind: 'owned', volumeId: mine.id, isbn: null })

    const { notice, ...proposal } = proposeFromCover(local, result.cover, pending)
    const seconds = ((Date.now() - start) / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    setStep({ kind: 'confirm', proposal, notice, photo: { blob, seconds } })
  }

  async function confirm(proposal: Proposal, confirmed: Confirmed, photo?: Blob) {
    const local = await store.read()
    const plan = planSave(local, proposal, confirmed, place)
    if (plan.duplicate) return setStep({ kind: 'owned', volumeId: plan.duplicate.id, isbn: proposal.isbn })

    if (plan.newSeries) await store.save('series', [plan.newSeries])
    if (plan.newEdition) await store.save('editions', [plan.newEdition])
    // La miniatura propia solo hace falta si no hay ya una portada. Si no se puede subir, el tomo se guarda igual.
    let uploaded: string | null = null
    if (photo && !plan.volume.cover_url) {
      uploaded = await services
        .shrink(photo, 400)
        .then((small) => services.photos.upload(small))
        .catch(() => null)
    }
    const volume = { ...plan.volume, cover_url: uploaded ?? plan.volume.cover_url }
    await store.save('volumes', [volume])

    setAdded((list) => [
      ...list,
      {
        count: 1,
        series: plan.series,
        volume,
        detail: confirmed.publisher,
        undo: async () => {
          if (plan.previous) await store.save('volumes', [plan.previous])
          else await store.remove('volumes', [volume.id])
          if (plan.newEdition) await store.remove('editions', [plan.newEdition.id])
          if (plan.newSeries) await store.remove('series', [plan.newSeries.id])
          if (uploaded) await services.photos.remove(uploaded).catch(() => {})
        },
      },
    ])
    setPending(null)
    setStep({ kind: 'scanning' })
  }

  async function analyzeShelf(blob: Blob) {
    const id = ++request.current
    setError('')
    setStep({ kind: 'analyzing' })
    let result: ShelfResult
    try {
      const { series } = await store.read()
      // Más grande que una portada: si no, los números de los lomos no se leen.
      result = await services.recognizeShelf(await services.shrink(blob, 2048), series.map((s) => s.title))
    } catch {
      result = { status: 'failed' }
    }
    const local = await store.read()
    if (id !== request.current) return

    const problem =
      result.status !== 'ok' ? SHELF_ERRORS[result.status] : result.spines.length === 0 ? 'No he reconocido ningún lomo. Acércate o busca más luz.' : null
    if (problem !== null || result.status !== 'ok') {
      setError(problem!)
      return setStep({ kind: 'scanning' })
    }
    setStep({ kind: 'shelf', rows: shelfRows(local, result.spines) })
  }

  async function saveShelf(rows: ShelfRow[]) {
    const local = await store.read()
    const plan = planShelf(local, rows, place)
    // En este orden: cada tomo necesita su edición, y cada edición su serie.
    await store.save('series', plan.series)
    await store.save('editions', plan.editions)
    await store.save('volumes', plan.volumes)

    const volume = plan.volumes.at(-1)
    if (volume) {
      const editionId = volume.edition_id
      const edition = [...local.editions, ...plan.editions].find((e) => e.id === editionId)!
      setAdded((list) => [
        ...list,
        {
          count: plan.volumes.length,
          series: [...local.series, ...plan.series].find((s) => s.id === edition.series_id)!,
          volume,
          detail: plan.volumes.length > 1 ? `${plan.volumes.length} de la estantería` : (edition.publisher ?? ''),
          undo: async () => {
            await store.save('volumes', plan.previous)
            await store.remove('volumes', plan.added)
            await store.remove('editions', plan.editions.map((e) => e.id))
            await store.remove('series', plan.series.map((s) => s.id))
          },
        },
      ])
    }
    setStep({ kind: 'scanning' })
  }

  async function undo() {
    setError('')
    try {
      await last!.undo()
      setAdded((list) => list.slice(0, -1))
    } catch {
      setError('No se ha podido deshacer. Revisa tu conexión.')
    }
  }

  async function attachIsbn(volume: Volume, isbn: string) {
    setError('')
    try {
      await store.save('volumes', [{ ...volume, isbn }])
      setStep({ kind: 'scanning' })
    } catch {
      setError(SAVE_ERROR)
    }
  }

  function submitTyped(event: FormEvent) {
    event.preventDefault()
    const isbn = toIsbn13(typed)
    if (!isbn) return setError('Ese número no es un ISBN válido.')
    setDialog(null)
    setTyped('')
    void scanned(isbn)
  }

  async function photo(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError('')
    if (mode === 'cover') return void analyze(file)
    if (mode === 'shelf') return void analyzeShelf(file)
    try {
      const read = await decoder()
      const code = await read(await createImageBitmap(file))
      const isbn = code && toIsbn13(code)
      if (isbn) return void scanned(isbn)
      setError('No se ve ningún código de barras en esa foto.')
    } catch {
      setError('No se ha podido leer esa foto.')
    }
  }

  const owned = step.kind === 'owned' ? data.volumes.find((v) => v.id === step.volumeId) : undefined
  const ownedSeries = owned && data.series.find((s) => s.id === data.editions.find((e) => e.id === owned.edition_id)?.series_id)

  return (
    <div className="fixed inset-0 z-[15] flex flex-col bg-camera wide:left-62">
      <header className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <Link to="/" aria-label="Cerrar escáner" className="flex size-12 items-center justify-center rounded-full bg-surface">
          <X aria-hidden="true" size={22} />
        </Link>
        <h1 className="sr-only">Escanear</h1>
        <div className="ml-3 min-w-0 max-w-72 flex-1">
          <Segmented label="Modo" value={mode} onChange={(next) => changeMode(next)} options={[['isbn', 'ISBN'], ['cover', 'Portada'], ['shelf', 'Estante']]} />
        </div>
        <span className="w-0 wide:w-12" />
      </header>

      {!loading && (
        <Camera
          mode={mode}
          paused={step.kind !== 'scanning' || dialog !== null}
          onIsbn={(isbn) => void scanned(isbn)}
          onPhoto={(blob) => void (mode === 'shelf' ? analyzeShelf(blob) : analyze(blob))}
          onCoverMode={() => changeMode('cover')}
        />
      )}

      <section className="mx-auto flex w-full max-w-lg flex-col gap-3 rounded-t-3xl border border-line bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs tracking-wider text-muted uppercase">Modo ráfaga</p>
            <p className="font-title text-xl font-bold">{count(total, 'tomo añadido', 'tomos añadidos')}</p>
          </div>
          <Link to="/" className="btn-primary min-h-12 rounded-xl text-sm">Terminar</Link>
        </div>
        <button type="button" onClick={() => setDialog('place')} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-accent bg-accent/10 px-4 text-left text-sm">
          <Rows3 aria-hidden="true" size={18} className="shrink-0 text-accent" />
          <span className="flex-1">Guardando en <strong>{locationLabel(data, place)}</strong></span>
          <span className="font-semibold text-accent">Cambiar</span>
        </button>
        {last && (
          <div className="flex items-center gap-3 rounded-xl bg-raised p-2">
            <Cover series={last.series} number={last.volume.number} url={last.volume.cover_url} className="w-11 shrink-0" />
            <p className="min-w-0 flex-1 text-sm">
              <strong>{last.series.title} · Tomo {last.volume.number}</strong>
              <span className="block text-muted">{[last.detail, 'recién añadido'].filter(Boolean).join(' · ')}</span>
            </p>
            <button type="button" className="btn-secondary shrink-0" onClick={() => void undo()}>Deshacer</button>
          </div>
        )}
        {pending && <p className="text-center text-sm text-soft">{`Se guardará con el ISBN ${pending}`}</p>}
        {(step.kind === 'looking' || step.kind === 'analyzing') && (
          <div className="flex items-center justify-center gap-3">
            <p role="status" className="text-sm text-soft">{step.kind === 'looking' ? `Buscando ${step.isbn}…` : mode === 'shelf' ? 'Analizando la estantería…' : 'Analizando la portada…'}</p>
            <button type="button" className="btn-secondary" onClick={cancel}>Cancelar</button>
          </div>
        )}
        {error && dialog === null && <p role="alert" className="text-center text-sm text-missing">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-secondary" onClick={() => { setError(''); setDialog('isbn') }}>Escribir ISBN</button>
          <label className="btn-secondary">
            Subir foto
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void photo(e)} />
          </label>
        </div>
      </section>

      {dialog === 'isbn' && (
        <Dialog title="Escribir ISBN" onClose={() => setDialog(null)}>
          <form noValidate onSubmit={submitTyped} className="flex flex-col gap-3.5">
            <Field label="ISBN"><input className="input" autoFocus inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
            {error && <p role="alert" className="text-sm text-missing">{error}</p>}
            <button type="submit" className="btn-primary">Buscar</button>
          </form>
        </Dialog>
      )}

      {dialog === 'place' && (
        <Dialog title="Guardando en" onClose={() => setDialog(null)}>
          <div className="flex flex-col gap-3.5">
            <PlacePicker
              boardId={place.board_id ?? ''}
              row={place.shelf_row}
              onChange={(board_id, shelf_row) => {
                const next = { board_id: board_id || null, shelf_row }
                localStorage.setItem(PLACE, JSON.stringify(next))
                setChosen(next)
              }}
            />
            {data.shelves.length === 0 && <p className="text-sm text-muted">Todavía no tienes estanterías. Créalas en la pestaña Estanterías.</p>}
            <button type="button" className="btn-primary" onClick={() => setDialog(null)}>Listo</button>
          </div>
        </Dialog>
      )}

      {step.kind === 'owned' && owned && ownedSeries && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/70 wide:items-center">
          <div role="alertdialog" aria-label="Ya lo tienes" className="flex w-full max-w-md flex-col gap-4 rounded-t-3xl border-2 border-owned bg-[#12241d] p-6 wide:rounded-3xl">
            <p className="flex items-center gap-3 font-title text-3xl font-bold text-owned">
              <Check aria-hidden="true" size={36} strokeWidth={3} />
              {owned.status === 'lent' ? 'LO TIENES, PRESTADO' : 'YA LO TIENES'}
            </p>
            <p className="text-xl font-semibold">{ownedSeries.title} · {owned.number !== null ? `Tomo ${owned.number}` : owned.special_label}</p>
            <p className="flex items-center gap-2 text-lg text-owned">
              <MapPin aria-hidden="true" size={20} />
              <span>{locationLabel(data, owned)}</span>
            </p>
            {error && <p role="alert" className="text-sm text-missing">{error}</p>}
            <button type="button" autoFocus className="btn-primary" onClick={() => setStep({ kind: 'scanning' })}>Seguir escaneando</button>
            {step.isbn && !owned.isbn && (
              <button type="button" className="btn-secondary" onClick={() => void attachIsbn(owned, step.isbn!)}>Guardar este ISBN en el tomo</button>
            )}
          </div>
        </div>
      )}

      {step.kind === 'shelf' && (
        <ShelfReview detected={step.rows} place={place} onSave={saveShelf} onCancel={() => setStep({ kind: 'scanning' })} />
      )}

      {step.kind === 'confirm' && (
        <ConfirmSheet
          proposal={step.proposal}
          notice={step.notice}
          photo={step.photo}
          onCoverPhoto={step.offerCover ? () => changeMode('cover', step.proposal.isbn) : undefined}
          onConfirm={(confirmed) => confirm(step.proposal, confirmed, step.photo?.blob)}
          onCancel={() => setStep({ kind: 'scanning' })}
        />
      )}
    </div>
  )
}
