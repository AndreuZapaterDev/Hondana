import { AlertCircle, Minus, Plus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { SAVE_ERROR, useCollection } from '../data/context'
import { isOwned, locationLabel } from '../domain/collection'
import { findEdition, findSeries, numberHint, type Proposal } from '../domain/scan'
import type { Confirmed } from '../domain/scanSave'
import type { VolumeStatus } from '../domain/types'
import { Check } from './fields'
import { Dialog, Field, Segmented, useObjectUrl } from './ui'

/** La ficha que siempre se ve antes de guardar. Lo dudoso va en ámbar. */
export function ConfirmSheet(props: {
  proposal: Proposal
  notice: string | null
  /** La foto enviada a la IA; `seconds` solo si la ha reconocido. */
  photo?: { blob: Blob; seconds: string | null }
  /** Para pasar a la foto de portada cuando el ISBN no aparece. */
  onCoverPhoto?: () => void
  onConfirm: (confirmed: Confirmed) => Promise<void>
  onCancel: () => void
}) {
  const { proposal, notice, photo, onCoverPhoto, onConfirm, onCancel } = props
  const preview = useObjectUrl(photo?.blob)
  const { data } = useCollection()
  const [title, setTitle] = useState(proposal.title)
  const [number, setNumber] = useState((proposal.number ?? proposal.suggested)?.toString() ?? '')
  const [publisher, setPublisher] = useState(proposal.publisher)
  const [status, setStatus] = useState<VolumeStatus>('owned')
  const [read, setRead] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState(false)

  const series = findSeries(data, title)
  const edition = series && findEdition(data, series.id, publisher, proposal.format)
  // La pista se recalcula si cambio de serie.
  const hint = series && title !== proposal.title ? numberHint(data, edition, null).hint : proposal.hint
  const doubtful = !touched && (proposal.doubt ? proposal.doubt.number : proposal.number === null || proposal.hint !== null)
  const doubtfulSeries = Boolean(proposal.doubt?.series) && title === proposal.title
  const review = doubtfulSeries && doubtful ? 'la serie y el número' : doubtfulSeries ? 'la serie' : doubtful ? 'el número' : null
  // Aviso en el momento, también mientras corrijo el número.
  const mine = edition && data.volumes.find((v) => v.edition_id === edition.id && number !== '' && v.number === Number(number) && isOwned(v))

  const step = (delta: number) => {
    setTouched(true)
    setNumber(String(Math.max(0, Number(number || 0) + delta)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!title.trim()) return setError('Escribe la serie.')
    const value = Number(number)
    if (number.trim() === '' || !Number.isInteger(value) || value < 0) return setError('Escribe el número del tomo.')
    setBusy(true)
    try {
      await onConfirm({ title: title.trim(), number: value, publisher: publisher.trim(), status, read })
    } catch {
      setError(SAVE_ERROR)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="¿Es este tomo?" onClose={onCancel}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-3.5">
        {proposal.coverUrl && (
          <img src={proposal.coverUrl} alt="Portada encontrada" className="aspect-[2/3] w-20 self-center rounded-lg bg-field object-cover" />
        )}
        {photo && (
          <div className="flex items-center gap-4 self-center">
            <img src={preview} alt="Tu foto" className="aspect-[2/3] w-20 rounded-lg bg-field object-cover" />
            <p className="text-[13px] text-muted">Foto de la portada{photo.seconds && ` · analizada en ${photo.seconds} s`}</p>
          </div>
        )}
        {review && (
          <p className="flex items-center gap-2 self-start rounded-full bg-review/15 px-3 py-1.5 text-[13px] font-semibold text-review">
            <AlertCircle aria-hidden="true" size={16} />
            {`Revisa ${review}`}
          </p>
        )}
        {notice && <p className="text-sm text-review">{notice}</p>}
        {onCoverPhoto && <button type="button" className="btn-secondary" onClick={onCoverPhoto}>Hacer foto a la portada</button>}
        <div className="relative">
          <Field label="Serie">
            <input className={`input h-13 pr-32 font-semibold ${doubtfulSeries ? 'border-review' : ''}`} list="mis-series" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          {title.trim() !== '' && (
            <p className={`pointer-events-none absolute right-3 bottom-4 text-[13px] ${series ? 'text-owned' : 'text-muted'}`}>{series ? 'En tu colección' : 'Serie nueva'}</p>
          )}
        </div>
        <datalist id="mis-series">{data.series.map((s) => <option key={s.id} value={s.title} />)}</datalist>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5 text-[13px] text-muted">
            <span aria-hidden="true">Tomo</span>
            <div className={`flex h-13 items-center rounded-xl border bg-field ${doubtful ? 'border-review' : 'border-line'}`}>
              <button type="button" aria-label="Tomo anterior" onClick={() => step(-1)} className="flex size-12 shrink-0 cursor-pointer items-center justify-center text-text">
                <Minus aria-hidden="true" size={20} />
              </button>
              <input
                aria-label="Tomo"
                type="number"
                min="0"
                inputMode="numeric"
                value={number}
                onChange={(e) => {
                  setTouched(true)
                  setNumber(e.target.value)
                }}
                className="w-full min-w-0 bg-transparent text-center font-title text-xl font-bold text-text"
              />
              <button type="button" aria-label="Tomo siguiente" onClick={() => step(1)} className="flex size-12 shrink-0 cursor-pointer items-center justify-center text-text">
                <Plus aria-hidden="true" size={20} />
              </button>
            </div>
          </div>
          <Field label="Editorial">
            <input className="input h-13" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
          </Field>
        </div>
        {hint && <p className="text-[13px] text-soft">{hint}</p>}
        {mine && (
          <div className="rounded-xl border border-owned bg-owned/10 px-4 py-2 text-sm text-owned">
            <p className="font-bold">{`Ya tienes el tomo ${mine.number}`}</p>
            <p>{locationLabel(data, mine)}</p>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <span aria-hidden="true" className="text-[13px] text-muted">Estado</span>
          <Segmented label="Estado" value={status} onChange={setStatus} options={[['owned', 'Lo tengo'], ['wanted', 'Lo quiero'], ['ordered', 'Pedido']]} />
        </div>
        <Check label="Ya lo he leído" checked={read} onChange={setRead} />
        {proposal.isbn && <p className="text-xs text-muted">ISBN {proposal.isbn}</p>}
        {error && <p role="alert" className="text-sm text-missing">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary">Guardar y escanear otro</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>{photo ? 'No es este, repetir foto' : 'No es este, volver a escanear'}</button>
      </form>
    </Dialog>
  )
}
