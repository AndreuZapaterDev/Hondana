import { useState } from 'react'
import { useCollection } from '../data/context'
import { boardsOf } from '../domain/shelves'
import type { Board, Row, Shelf, Volume } from '../domain/types'
import { Check, Form, now, num, PlacePicker, useFields } from './fields'
import { Dialog, Field, Segmented } from './ui'

export function ShelfForm({ shelf, onClose, onSaved }: { shelf?: Shelf; onClose: () => void; onSaved?: (id: string) => void }) {
  const { store, data } = useCollection()
  const existing = shelf ? boardsOf(data, shelf.id) : []
  const form = useFields(() => ({ name: shelf?.name ?? '', kind: shelf?.kind ?? 'shelf', count: String(existing.length || 4) }))
  const [boards, setBoards] = useState<Record<number, { double_row: boolean; capacity: string }>>(() =>
    Object.fromEntries(existing.map((b) => [b.number, { double_row: b.double_row, capacity: b.capacity?.toString() ?? '' }])),
  )
  const [id] = useState(() => shelf?.id ?? crypto.randomUUID())
  const total = form.values.kind === 'box' ? 1 : Math.min(20, Math.max(0, Math.trunc(Number(form.values.count)) || 0))
  const board = (n: number) => boards[n] ?? { double_row: false, capacity: '' }
  const change = (n: number, next: Partial<{ double_row: boolean; capacity: string }>) =>
    setBoards((all) => ({ ...all, [n]: { ...board(n), ...next } }))

  return (
    <Dialog title={shelf ? 'Editar estantería' : 'Nueva estantería'} onClose={onClose}>
      <Form
        onDone={onClose}
        deleteLabel="Borrar estantería"
        onDelete={shelf && (async () => {
          if (!window.confirm(`¿Borrar "${shelf.name}"? Sus tomos quedarán sin ubicar.`)) return 'Borrado cancelado.'
          await store.remove('shelves', [shelf.id])
        })}
        onSubmit={async () => {
          if (!form.values.name.trim()) return 'Ponle un nombre.'
          if (total < 1) return 'Debe tener al menos una balda.'
          const removed = existing.filter((b) => b.number > total)
          if (removed.length && !window.confirm('Se quitan baldas y sus tomos quedarán sin ubicar. ¿Seguir?')) return 'Cambio cancelado.'
          const created_at = shelf?.created_at ?? now()
          await store.save('shelves', [{ id, name: form.values.name.trim(), kind: form.values.kind as Shelf['kind'], created_at }])
          const rows: Board[] = Array.from({ length: total }, (_, i) => {
            const old = existing.find((b) => b.number === i + 1)
            return {
              id: old?.id ?? crypto.randomUUID(),
              shelf_id: id,
              number: i + 1,
              double_row: board(i + 1).double_row,
              capacity: num(board(i + 1).capacity) || null,
              created_at: old?.created_at ?? created_at,
            }
          })
          await store.save('boards', rows)
          await store.remove('boards', removed.map((b) => b.id))
          onSaved?.(id)
        }}
      >
        <Field label="Nombre"><input className="input" autoFocus placeholder="Estantería 1, Salón…" {...form.bind('name')} /></Field>
        <Segmented label="Tipo" value={form.values.kind} onChange={(k) => form.set('kind', k)} options={[['shelf', 'Estantería'], ['box', 'Caja']]} />
        {form.values.kind === 'shelf' && (
          <Field label="Número de baldas"><input className="input" type="number" min="1" max="20" {...form.bind('count')} /></Field>
        )}
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
          <div key={n} className="grid grid-cols-[4rem_1fr_7rem] items-center gap-3 text-sm">
            <span>{form.values.kind === 'box' ? 'Caja' : `Balda ${n}`}</span>
            <Check label="Doble fila" checked={board(n).double_row} onChange={(double_row) => change(n, { double_row })} />
            <input aria-label={`Capacidad de la balda ${n}`} className="input" type="number" min="1" placeholder="Capacidad" value={board(n).capacity} onChange={(e) => change(n, { capacity: e.target.value })} />
          </div>
        ))}
      </Form>
    </Dialog>
  )
}

/** Mueve varios tomos (o series enteras) a una balda. */
export function MoveDialog(props: { volumes: Volume[]; boardId?: string; row?: Row; selected?: string[]; onClose: () => void }) {
  const { volumes, boardId = '', row = 'front', selected = [], onClose } = props
  const { data, saveWithUndo } = useCollection()
  const [target, setTarget] = useState({ board: boardId, row })
  const [chosen, setChosen] = useState(() => new Set(selected))
  const groups = data.series
    .map((series) => {
      const editions = new Set(data.editions.filter((e) => e.series_id === series.id).map((e) => e.id))
      return { series, list: volumes.filter((v) => editions.has(v.edition_id)).sort((a, b) => (a.number ?? 0) - (b.number ?? 0)) }
    })
    .filter((g) => g.list.length)
    .sort((a, b) => a.series.title.localeCompare(b.series.title, 'es'))

  const toggle = (ids: string[], on: boolean) =>
    setChosen((old) => {
      const next = new Set(old)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })

  return (
    <Dialog title="Mover tomos" onClose={onClose}>
      <Form
        onDone={onClose}
        onSubmit={async () => {
          const rows = volumes.filter((v) => chosen.has(v.id)).map((v) => ({ ...v, board_id: target.board || null, shelf_row: target.row, position: null }))
          if (rows.length === 0) return 'Elige al menos un tomo.'
          await saveWithUndo('volumes', rows, rows.length === 1 ? 'Tomo movido' : `${rows.length} tomos movidos`)
        }}
      >
        <PlacePicker boardId={target.board} row={target.row} onChange={(board, next) => setTarget({ board, row: next })} />
        {groups.length === 0 && <p className="text-sm text-muted">No hay tomos que mover.</p>}
        {groups.map(({ series, list }) => (
          <fieldset key={series.id} className="rounded-xl bg-surface p-3">
            <legend className="sr-only">{series.title}</legend>
            <Check label={`Toda la serie: ${series.title}`} checked={list.every((v) => chosen.has(v.id))} onChange={(on) => toggle(list.map((v) => v.id), on)} />
            <div className="flex flex-wrap gap-1.5">
              {list.map((v) => (
                <button key={v.id} type="button" aria-pressed={chosen.has(v.id)} onClick={() => toggle([v.id], !chosen.has(v.id))} className={`min-h-11 min-w-11 cursor-pointer rounded-lg border px-2 text-sm ${chosen.has(v.id) ? 'border-accent bg-accent font-bold text-on-accent' : 'border-line'}`}>
                  {v.number ?? v.special_label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </Form>
    </Dialog>
  )
}
