import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import { SAVE_ERROR, useCollection } from '../data/context'
import { locationLabel } from '../domain/collection'
import { isComplete, rowState, type ShelfRow } from '../domain/shelf'
import type { Place } from '../domain/scanSave'
import { count } from '../lib/format'
import { Dialog } from './ui'

/** La lista de lomos detectados: reviso, marco y guardo de golpe. */
export function ShelfReview(props: {
  detected: ShelfRow[]
  place: Place
  onSave: (rows: ShelfRow[]) => Promise<void>
  onCancel: () => void
}) {
  const { data } = useCollection()
  const [rows, setRows] = useState(props.detected)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const change = (index: number, patch: Partial<ShelfRow>) => setRows((list) => list.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  const states = rows.map((_, i) => rowState(data, rows, i))
  const marked = rows.filter((r, i) => r.checked && !states[i].owned)

  async function save() {
    setError('')
    if (!marked.every(isComplete)) return setError('Completa la serie y el número de los marcados.')
    setBusy(true)
    try {
      await props.onSave(marked)
    } catch {
      setError(SAVE_ERROR)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Revisa la estantería" onClose={props.onCancel}>
      <p className="mb-3 text-sm text-soft">
        {`${count(rows.length, 'lomo detectado', 'lomos detectados')}. Se guardarán en `}
        <strong>{locationLabel(data, props.place)}</strong>.
      </p>
      <datalist id="mis-series-balda">{data.series.map((s) => <option key={s.id} value={s.title} />)}</datalist>
      <ul className="mb-4 flex flex-col gap-2">
        {rows.map((row, i) => {
          const { owned, repeated, newSeries } = states[i]
          const review = row.unsure && !owned
          return (
            <li key={i} className={`flex gap-3 rounded-xl border p-3 ${review ? 'border-review' : 'border-line'}`}>
              <input
                type="checkbox"
                aria-label={`Guardar ${row.title || 'lomo sin leer'} ${row.number}`.trim()}
                className="mt-2.5 size-6 shrink-0 accent-accent"
                checked={row.checked && !owned}
                disabled={Boolean(owned)}
                onChange={(e) => change(i, { checked: e.target.checked })}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex gap-2">
                  <input aria-label="Serie" placeholder="Serie" list="mis-series-balda" autoComplete="off" className="input min-w-0 flex-1 font-semibold" value={row.title} onChange={(e) => change(i, { title: e.target.value })} />
                  <input aria-label="Tomo" placeholder="N.º" type="number" min="0" inputMode="numeric" className="input w-20 shrink-0 text-center" value={row.number} onChange={(e) => change(i, { number: e.target.value })} />
                </div>
                <input aria-label="Editorial" placeholder="Editorial" className="input" value={row.publisher} onChange={(e) => change(i, { publisher: e.target.value })} />
                {owned && <p className="text-[13px] text-owned">{`Ya lo tienes · ${locationLabel(data, owned)}`}</p>}
                {!owned && repeated && <p className="text-[13px] text-review">Repetido en la foto</p>}
                {review && (
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-review">
                    <AlertCircle aria-hidden="true" size={14} />
                    Revisa
                  </p>
                )}
                {!owned && newSeries && <p className="text-[13px] text-muted">Serie nueva</p>}
              </div>
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="mb-3 text-sm text-missing">{error}</p>}
      <div className="sticky -bottom-5 flex flex-col gap-2 bg-bar py-3">
        <button type="button" disabled={busy || marked.length === 0} className="btn-primary" onClick={() => void save()}>
          {`Guardar ${count(marked.length, 'tomo', 'tomos')}`}
        </button>
        <button type="button" className="btn-secondary" onClick={props.onCancel}>Repetir foto</button>
      </div>
    </Dialog>
  )
}
