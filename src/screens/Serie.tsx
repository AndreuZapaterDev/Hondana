import { ChevronLeft, ExternalLink, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { EditionForm, SeriesForm } from '../components/SeriesForms'
import { MoveDialog } from '../components/ShelfForms'
import { Chip, Cover } from '../components/ui'
import { VolumeForm } from '../components/VolumeForm'
import { useCollection } from '../data/context'
import { type CellState, editionLabel, editionSummary, formatRanges, locationLabel, proposedBoard } from '../domain/collection'
import type { Volume } from '../domain/types'
import { date } from '../lib/format'

const CELL: Record<CellState, [string, string]> = {
  owned: ['lo tengo', 'bg-[#e4e4e7] text-bg'],
  lent: ['prestado', 'bg-[#e4e4e7] text-bg'],
  ordered: ['pedido', 'bg-accent text-on-accent'],
  missing: ['falta', 'border border-dashed border-missing text-missing'],
}

type Editing = { number?: number; volume?: Volume } | null

export function Serie() {
  const { id } = useParams()
  const { data, loading, notify } = useCollection()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Editing>(null)
  const [dialog, setDialog] = useState<'series' | 'edition' | 'new-edition' | 'move' | null>(null)

  const series = data.series.find((s) => s.id === id)
  if (!series) {
    return loading ? null : <p className="text-muted">Esta serie no está en tu colección. <Link to="/coleccion" className="text-accent">Volver</Link></p>
  }
  const editions = data.editions.filter((e) => e.series_id === series.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const edition = editions.find((e) => e.id === params.get('edicion')) ?? editions[0]
  const summary = edition && editionSummary(edition, data.volumes)
  const volumes = data.volumes.filter((v) => v.edition_id === edition?.id)
  const atHome = volumes.filter((v) => v.status === 'owned')
  const pick = (editionId: string) => setParams({ edicion: editionId }, { replace: true })

  // "Dónde están": una línea por balda con sus números.
  const places = new Map<string, number[]>()
  for (const v of atHome) {
    if (v.number === null) continue
    const label = locationLabel(data, v)
    places.set(label, [...(places.get(label) ?? []), v.number])
  }
  const proposed = proposedBoard(data, series.id)

  async function copyGaps() {
    const text = `${series!.title}: ${formatRanges(summary!.missing) || 'sin huecos'}`
    try {
      await navigator.clipboard.writeText(text)
      notify({ message: 'Huecos copiados' })
    } catch {
      notify({ message: text })
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex items-center justify-between">
        <Link to="/coleccion" className="flex min-h-11 items-center gap-1 text-soft"><ChevronLeft aria-hidden="true" size={20} />Colección</Link>
        <button type="button" aria-label="Editar serie" className="btn-secondary size-12 px-0" onClick={() => setDialog('series')}>
          <Pencil aria-hidden="true" size={18} />
        </button>
      </header>

      <div className="flex gap-4 wide:gap-8">
        <Cover series={series} className="w-24 shrink-0 self-start wide:w-48" />
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-title text-[30px] leading-tight font-bold tracking-[-0.02em]">{series.title}</h1>
          <p className="text-sm text-soft">
            {[series.author, series.publication === 'finished' ? 'terminada' : 'en curso', series.jp_total && `${series.jp_total} tomos en Japón`].filter(Boolean).join(' · ')}
          </p>
          {series.notes && <p className="text-sm text-muted">{series.notes}</p>}
          <a className="flex min-h-11 items-center gap-1.5 text-sm text-soft underline" href="https://www.listadomanga.es/lista.php" target="_blank" rel="noreferrer">
            Ver en ListadoManga <ExternalLink aria-hidden="true" size={14} />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {editions.map((e) => <Chip key={e.id} active={e.id === edition?.id} onClick={() => pick(e.id)}>{editionLabel(e)}</Chip>)}
        {edition && <Chip active={false} onClick={() => setDialog('edition')}>Editar edición</Chip>}
        <Chip active={false} onClick={() => setDialog('new-edition')}>+ Otra edición</Chip>
      </div>

      {edition && summary && (
        <>
          <dl className="grid grid-cols-4 gap-2 wide:max-w-2xl">
            {([['Tengo', summary.owned, ''], ['Me faltan', summary.missing.length, 'text-missing'], ['Leídos', summary.read, ''], ['Pedidos', summary.ordered.length, '']] as const).map(([label, value, color]) => (
              <div key={label} className="flex flex-col-reverse rounded-xl bg-surface p-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className={`font-title text-2xl font-bold ${color}`}>{value}</dd>
              </div>
            ))}
          </dl>

          {!summary.totalKnown && (
            <p className="text-sm text-review">No sé cuántos tomos tiene esta edición: la rejilla llega hasta el más alto que has registrado.</p>
          )}

          <div className="flex flex-wrap gap-4 text-xs text-soft">
            <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-[#e4e4e7]" />Tengo</span>
            <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm border border-dashed border-missing" />Falta</span>
            <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-accent" />Pedido</span>
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-lent" />Prestado</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 wide:grid-cols-14 wide:gap-2">
            {summary.cells.map((cell) => (
              <button
                key={cell.number}
                type="button"
                aria-label={`Tomo ${cell.number}, ${CELL[cell.state][0]}`}
                onClick={() => setEditing({ number: cell.number, volume: cell.volume })}
                className={`relative h-13 cursor-pointer rounded-lg font-title text-sm font-bold ${CELL[cell.state][1]}`}
              >
                {cell.number}
                {cell.state === 'lent' && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-lent" />}
              </button>
            ))}
          </div>

          {summary.specials.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-semibold">Especiales</h2>
              {summary.specials.map((v) => (
                <button key={v.id} type="button" className="btn-secondary justify-between" onClick={() => setEditing({ volume: v })}>
                  <span>{v.special_label ?? `Tomo ${v.number}`}</span>
                  <span className="text-muted">{CELL[v.status === 'wanted' ? 'missing' : v.status][0]}</span>
                </button>
              ))}
            </section>
          )}

          <div className="grid grid-cols-2 gap-2 wide:max-w-xl wide:grid-cols-3">
            <button type="button" className="btn-secondary" onClick={() => void copyGaps()}>Copiar huecos</button>
            <button type="button" className="btn-primary" onClick={() => setEditing({})}>Añadir tomo</button>
            <button type="button" className="btn-secondary col-span-2 wide:col-span-1" onClick={() => setDialog('move')}>Mover a otra balda</button>
          </div>

          <div className="grid gap-4 wide:grid-cols-2">
            <section className="flex flex-col gap-2 rounded-2xl bg-surface p-5 text-sm">
              <h2 className="text-base font-semibold">Dónde están</h2>
              {places.size === 0 && <p className="text-muted">Todavía no hay tomos en casa.</p>}
              {[...places].map(([label, numbers]) => (
                <p key={label} className="flex justify-between gap-3"><span>{label}</span><span className="text-muted">{formatRanges(numbers)}</span></p>
              ))}
              {volumes.filter((v) => v.status === 'lent').map((v) => (
                <p key={v.id} className="text-muted">
                  Tomo {v.number ?? v.special_label} prestado{v.lent_to && ` a ${v.lent_to}`}{v.lent_on && ` desde el ${date(v.lent_on)}`}
                </p>
              ))}
            </section>
            <section className="flex flex-col gap-2 rounded-2xl bg-surface p-5 text-sm">
              <h2 className="text-base font-semibold">Huecos</h2>
              <p className="font-title text-base font-bold text-missing">{formatRanges(summary.missing) || 'Ninguno'}</p>
              {summary.ordered.length > 0 && <p className="text-muted">Pedido: {formatRanges(summary.ordered)}</p>}
              {proposed.board_id && <p className="text-muted">Los nuevos tomos se propondrán en {locationLabel(data, proposed)}.</p>}
            </section>
          </div>
        </>
      )}

      {editing && edition && <VolumeForm series={series} edition={edition} number={editing.number} volume={editing.volume} onClose={() => setEditing(null)} />}
      {dialog === 'series' && <SeriesForm series={series} onClose={() => setDialog(null)} onDeleted={() => navigate('/coleccion')} />}
      {dialog === 'edition' && <EditionForm seriesId={series.id} edition={edition} onClose={() => setDialog(null)} />}
      {dialog === 'new-edition' && <EditionForm seriesId={series.id} onClose={() => setDialog(null)} onSaved={pick} />}
      {dialog === 'move' && <MoveDialog volumes={atHome} selected={atHome.map((v) => v.id)} onClose={() => setDialog(null)} />}
    </div>
  )
}
