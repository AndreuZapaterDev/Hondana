import { MapPin, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { MoveDialog, ShelfForm } from '../components/ShelfForms'
import { Chip, Segmented } from '../components/ui'
import { VolumeForm } from '../components/VolumeForm'
import { useCollection } from '../data/context'
import { formatRanges, locationLabel } from '../domain/collection'
import { boardsOf, boardView, unplaced } from '../domain/shelves'
import type { Board, Row, Shelf, Volume } from '../domain/types'
import { count } from '../lib/format'

/** Altura variable para que los lomos parezcan libros. */
const HEIGHTS = [86, 90, 84, 88, 92, 85]

function Drawing({ board, row, highlight }: { board: Board; row: Row; highlight?: string }) {
  const { data } = useCollection()
  return (
    <span aria-hidden="true" className="flex h-24 min-w-0 flex-1 items-end gap-2 overflow-hidden">
      {boardView(data, board, row).groups.map((group, g) => (
        <span key={group.series.id} className="flex min-w-0 items-end gap-0.5">
          {group.volumes.map((v, i) => {
            const hit = v.id === highlight
            return (
              <span
                key={v.id}
                className="w-1.75 min-w-0.5 rounded-sm"
                style={{
                  height: HEIGHTS[(i + g) % HEIGHTS.length],
                  background: hit ? 'var(--color-accent)' : group.series.color,
                  boxShadow: hit ? '0 0 0 2px var(--color-accent), 0 0 14px var(--color-accent)' : undefined,
                }}
              />
            )
          })}
        </span>
      ))}
    </span>
  )
}

type OpenDialog = { kind: 'shelf'; shelf?: Shelf } | { kind: 'move'; volumes: Volume[]; boardId?: string; row?: Row } | null

export function Estanterias() {
  const { data, loading } = useCollection()
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [editing, setEditing] = useState<Volume | null>(null)

  const target = data.volumes.find((v) => v.id === params.get('tomo'))
  const targetBoard = data.boards.find((b) => b.id === target?.board_id)
  const shelves = [...data.shelves].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const shelf = shelves.find((s) => s.id === (params.get('estanteria') ?? targetBoard?.shelf_id)) ?? shelves[0]
  const boards = shelf ? boardsOf(data, shelf.id) : []
  const board = boards.find((b) => b.id === (params.get('balda') ?? targetBoard?.id)) ?? boards[0]
  const wanted = (params.get('fila') as Row | null) ?? (board && board.id === targetBoard?.id ? target!.shelf_row : 'front')
  const row: Row = board?.double_row ? wanted : 'front'
  const view = board && boardView(data, board, row)
  const pendingVolumes = unplaced(data)
  const movable = data.volumes.filter((v) => v.status === 'owned' && !(v.board_id === board?.id && v.shelf_row === row))
  const boxes = shelves.filter((s) => s.kind === 'box').length

  const go = (next: Record<string, string>) => {
    const keep = params.get('tomo')
    setParams({ ...(keep ? { tomo: keep } : {}), estanteria: shelf!.id, ...next }, { replace: true })
  }
  const seriesOf = (v: Volume) => data.series.find((s) => s.id === data.editions.find((e) => e.id === v.edition_id)?.series_id)

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title text-[28px] font-bold tracking-[-0.02em]">Estanterías</h1>
          <p className="text-[13px] text-muted">
            {count(shelves.length - boxes, 'estantería')} · {count(boxes, 'caja')} · {pendingVolumes.length} sin ubicar
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {pendingVolumes.length > 0 && shelves.length > 0 && (
            <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'move', volumes: pendingVolumes })}>
              Ubicar {count(pendingVolumes.length, 'pendiente')}
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'shelf' })}>
            <Plus aria-hidden="true" size={18} />
            Nueva estantería
          </button>
        </div>
      </header>

      {!loading && shelves.length === 0 && <p className="py-8 text-center text-muted">Crea tu primera estantería o caja para ubicar los tomos.</p>}

      {target && (
        <p role="status" className="flex items-center gap-3 rounded-2xl border border-accent bg-accent/10 p-4 text-[15px]">
          <MapPin aria-hidden="true" size={20} className="shrink-0 text-accent" />
          <span>
            <strong>{seriesOf(target)?.title} {target.number ?? target.special_label}</strong>{' '}
            {target.status === 'lent' ? 'está prestado' : target.board_id ? `está en ${locationLabel(data, target)}` : 'está sin ubicar'}
          </span>
        </p>
      )}

      {shelf && (
        <>
          <div className="flex gap-2 overflow-x-auto">
            {shelves.map((s) => (
              <Chip key={s.id} active={s.id === shelf.id} onClick={() => setParams({ estanteria: s.id }, { replace: true })}>{s.name}</Chip>
            ))}
          </div>

          <div className="grid gap-6 wide:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-label={`Dibujo de ${shelf.name}`} className="flex min-w-0 flex-col gap-2.5 self-start rounded-2xl border border-line bg-surface p-3">
              {boards.map((b) => {
                const { count: total, almostFull } = boardView(data, b, 'front')
                const active = b.id === board?.id
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Balda ${b.number}, ${count(total, 'tomo')}${almostFull ? ', casi llena' : ''}`}
                    onClick={() => go({ balda: b.id })}
                    className={`flex w-full cursor-pointer items-end gap-3 rounded-lg border border-b-5 px-3 pt-1.5 ${active ? 'border-accent bg-accent/5' : 'border-transparent border-b-[#3a3842]'}`}
                  >
                    <span className={`self-center text-sm font-semibold ${active ? 'text-accent' : 'text-muted'}`}>{b.number}</span>
                    <Drawing board={b} row={active ? row : 'front'} highlight={target?.id} />
                    <span className={`self-center text-xs ${almostFull ? 'text-review' : 'text-muted'}`}>{total}{almostFull && ' · llena'}</span>
                  </button>
                )
              })}
              <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'shelf', shelf })}>
                <Pencil aria-hidden="true" size={16} />
                Editar {shelf.name}
              </button>
            </section>

            {board && view && (
              <aside aria-label="Contenido de la balda" className="flex min-w-0 flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">Balda {board.number}</h2>
                  {board.double_row && (
                    <Segmented label="Fila" value={row} options={[['front', 'Delante'], ['back', 'Detrás']]} onChange={(next) => go({ balda: board.id, fila: next })} />
                  )}
                </div>
                {board.capacity !== null && (
                  <div className="flex flex-col gap-1.5 text-[13px] text-soft">
                    <span>Ocupación: {view.count} de {board.capacity} tomos{view.almostFull && ' · casi llena'}</span>
                    <div className="h-1.5 overflow-hidden rounded bg-line">
                      <div className="h-1.5 bg-accent" style={{ width: `${Math.min(100, (view.count / board.capacity) * 100)}%` }} />
                    </div>
                  </div>
                )}
                {view.groups.length === 0 && <p className="text-sm text-muted">Aquí no hay tomos.</p>}
                {view.groups.map((group) => (
                  <details key={group.series.id} open={group.volumes.some((v) => v.id === target?.id)} className="rounded-xl bg-raised p-3">
                    <summary className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                      <span aria-hidden="true" className="h-7 w-2.5 shrink-0 rounded-sm" style={{ background: group.series.color }} />
                      <span className="font-semibold">{group.series.title}</span>
                      <span className="ml-auto text-muted">{formatRanges(group.volumes.flatMap((v) => (v.number === null ? [] : [v.number])))}</span>
                    </summary>
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {group.volumes.map((v) => (
                        <button key={v.id} type="button" onClick={() => setEditing(v)} className={`min-h-11 min-w-11 cursor-pointer rounded-lg border px-2 text-sm ${v.id === target?.id ? 'border-accent bg-accent font-bold text-on-accent' : 'border-line'}`}>
                          {v.number ?? v.special_label}
                        </button>
                      ))}
                    </div>
                  </details>
                ))}
                <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'move', volumes: movable, boardId: board.id, row })}>
                  Mover tomos a esta balda
                </button>
              </aside>
            )}
          </div>
        </>
      )}

      {dialog?.kind === 'shelf' && <ShelfForm shelf={dialog.shelf} onClose={() => setDialog(null)} onSaved={(id) => setParams({ estanteria: id }, { replace: true })} />}
      {dialog?.kind === 'move' && <MoveDialog volumes={dialog.volumes} boardId={dialog.boardId} row={dialog.row} onClose={() => setDialog(null)} />}
      {editing && (
        <VolumeForm
          series={seriesOf(editing)!}
          edition={data.editions.find((e) => e.id === editing.edition_id)!}
          volume={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
