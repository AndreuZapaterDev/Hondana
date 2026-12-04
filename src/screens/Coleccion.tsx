import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { SeriesForm } from '../components/SeriesForms'
import { Chip, Cover, Progress } from '../components/ui'
import { useCollection } from '../data/context'
import { editionSummary, isOwned, seriesLocation, totals, volumesOfSeries } from '../domain/collection'
import { normalize } from '../domain/search'
import { count } from '../lib/format'

const FILTERS = ['Todas', 'Incompletas', 'Completas', 'Sigo comprando', 'Sin leer'] as const
type Sort = 'gaps' | 'title' | 'recent'

export function Coleccion() {
  const { data } = useCollection()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Todas')
  const [publisher, setPublisher] = useState('')
  const [sort, setSort] = useState<Sort>('title')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const stats = totals(data)
  const publishers = [...new Set(data.editions.map((e) => e.publisher).filter((p): p is string => Boolean(p)))].sort()

  const rows = data.series.map((series) => {
    const editions = data.editions.filter((e) => e.series_id === series.id)
    const summaries = editions.map((e) => editionSummary(e, data.volumes))
    const volumes = volumesOfSeries(data, series.id)
    return {
      series,
      editions,
      owned: summaries.reduce((n, s) => n + s.owned, 0),
      total: summaries.reduce((n, s) => n + s.total, 0),
      gaps: summaries.reduce((n, s) => n + s.missing.length, 0),
      complete: summaries.length > 0 && summaries.every((s) => s.complete),
      unread: volumes.some((v) => !v.read && isOwned(v)),
      recent: volumes.map((v) => v.purchased_on ?? v.created_at).sort().at(-1) ?? series.created_at,
    }
  })

  const visible = rows
    .filter((r) => {
      if (query && !normalize(r.series.title).includes(normalize(query))) return false
      if (publisher && !r.editions.some((e) => e.publisher === publisher)) return false
      if (filter === 'Completas') return r.complete
      if (filter === 'Incompletas') return !r.complete
      if (filter === 'Sigo comprando') return r.editions.some((e) => e.following)
      if (filter === 'Sin leer') return r.unread
      return true
    })
    .sort((a, b) => {
      const title = a.series.title.localeCompare(b.series.title, 'es')
      if (sort === 'gaps') return b.gaps - a.gaps || title
      if (sort === 'recent') return b.recent.localeCompare(a.recent) || title
      return title
    })

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title text-[28px] font-bold tracking-[-0.02em]">Colección</h1>
          <p className="text-[13px] text-muted">{count(stats.series, 'serie')} · {count(stats.complete, 'completa')} · {count(stats.gaps, 'hueco')}</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" size={18} />
          Nueva serie
        </button>
      </header>

      <input type="search" aria-label="Buscar en la colección" placeholder="Buscar en la colección" className="input" value={query} onChange={(e) => setQuery(e.target.value)} />

      <div role="group" aria-label="Filtros" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>{f}</Chip>)}
      </div>
      <div className="grid grid-cols-2 gap-2 wide:max-w-md">
        <select aria-label="Filtrar por editorial" className="input" value={publisher} onChange={(e) => setPublisher(e.target.value)}>
          <option value="">Editorial</option>
          {publishers.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select aria-label="Ordenar" className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="title">Por título</option>
          <option value="recent">Última compra</option>
          <option value="gaps">Más huecos</option>
        </select>
      </div>

      <ul className="grid grid-cols-3 gap-x-3 gap-y-4 wide:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] wide:gap-x-5">
        {visible.map((r) => (
          <li key={r.series.id} className="min-w-0">
            <Link to={`/serie/${r.series.id}`} className="flex flex-col gap-1.5">
              <div className="relative">
                <Cover series={r.series} />
                {r.complete && <span className="absolute bottom-2 left-2 rounded-full bg-owned px-2 py-0.5 text-[10px] font-bold text-bg">COMPLETA</span>}
              </div>
              <span className="truncate text-[13px] font-semibold">{r.series.title}</span>
              <Progress value={r.owned} total={r.total} complete={r.complete} />
              <span className="hidden truncate text-xs text-muted wide:block">{seriesLocation(data, r.series.id)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {data.series.length > 0 && visible.length === 0 && <p className="text-muted">Ninguna serie cumple ese filtro.</p>}

      {adding && <SeriesForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/serie/${id}`)} />}
    </div>
  )
}
