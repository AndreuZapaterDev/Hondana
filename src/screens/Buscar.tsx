import { Check, Clock, MapPin, Search, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Cover } from '../components/ui'
import { useCollection } from '../data/context'
import { type CellState, editionLabel, formatRanges, isOwned, locationLabel, pending, shoppingList, totals } from '../domain/collection'
import { search, type SearchResult } from '../domain/search'
import { count, date } from '../lib/format'
import { backupOverdue } from '../lib/preferences'

const ANSWERS: Record<CellState, { title: string; box: string; color: string; Icon: typeof Check }> = {
  owned: { title: 'YA LO TIENES', box: 'border-owned bg-owned/10', color: 'text-owned', Icon: Check },
  lent: { title: 'LO TIENES, PRESTADO', box: 'border-lent bg-lent/10', color: 'text-lent', Icon: Check },
  ordered: { title: 'LO TIENES PEDIDO', box: 'border-accent bg-accent/10', color: 'text-accent', Icon: Clock },
  missing: { title: 'NO LO TIENES', box: 'border-dashed border-missing bg-missing/10', color: 'text-missing', Icon: X },
}

function summaryText({ summary }: SearchResult) {
  const parts = [summary.totalKnown ? `Tienes ${summary.owned} de ${summary.total}` : `Tienes ${summary.owned} (total desconocido)`]
  if (summary.missing.length) parts.push(`faltan ${summary.missing.length}`)
  if (summary.ordered.length) parts.push(count(summary.ordered.length, 'pedido'))
  return parts.join(' · ')
}

function Result({ result }: { result: SearchResult }) {
  const { data } = useCollection()
  const { series, edition, volume, number, answer } = result
  const style = answer ? ANSWERS[answer] : null
  const details = [
    volume?.read && 'Leído',
    volume?.purchased_on && `comprado ${date(volume.purchased_on)}`,
    volume?.lent_to && `prestado a ${volume.lent_to}${volume.lent_on ? ` desde el ${date(volume.lent_on)}` : ''}`,
  ].filter(Boolean).join(' · ')

  return (
    <article className={`flex flex-col gap-4 rounded-3xl border p-5 ${style?.box ?? 'border-line bg-surface'}`}>
      {style && (
        <p className={`flex items-center gap-3 font-title text-[26px] font-bold ${style.color}`}>
          <style.Icon aria-hidden="true" size={32} strokeWidth={3} className="shrink-0" />
          {style.title}
        </p>
      )}
      <div className="flex gap-4">
        <Cover series={series} number={number} url={volume?.cover_url} className="w-20 shrink-0 self-start" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-semibold">{series.title}{number !== null && ` · Tomo ${number}`}</h2>
          <p className="text-sm text-soft">{editionLabel(edition)}</p>
          {volume && isOwned(volume) && (
            <Link to={`/estanterias?tomo=${volume.id}`} className={`flex min-h-11 items-center gap-1.5 text-sm font-semibold ${style?.color}`}>
              <MapPin aria-hidden="true" size={16} className="shrink-0" />
              {locationLabel(data, volume)} →
            </Link>
          )}
          {details && <p className="text-[13px] text-muted">{details}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-sm">
        <span className="text-soft">{summaryText(result)}</span>
        <Link to={`/serie/${series.id}?edicion=${edition.id}`} className={`flex min-h-11 items-center font-semibold ${style?.color ?? 'text-accent'}`}>
          Ver serie →
        </Link>
      </div>
    </article>
  )
}

export function Buscar() {
  const { data, loading, synced, notify } = useCollection()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const results = search(data, query)
  const stats = totals(data)
  const recent = data.volumes
    .filter(isOwned)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || (b.number ?? 0) - (a.number ?? 0))
    .slice(0, 6)
  const next = pending(data)
    .filter((p) => p.summary.missing.length)
    .sort((a, b) => a.summary.missing.length - b.summary.missing.length)
    .slice(0, 4)
  const oldest = data.volumes.map((v) => v.created_at).sort()[0]

  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(shoppingList(data))
      notify({ message: 'Lista copiada' })
    } catch {
      notify({ message: 'No se ha podido copiar la lista.' })
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="font-title text-[30px] font-bold tracking-[-0.02em]">Hondana</h1>
          <p className="text-[13px] text-muted">{count(stats.volumes, 'tomo')} · {count(stats.series, 'serie')}</p>
        </div>
        <Link to="/perfil" aria-label="Perfil y copias de seguridad" className="btn-secondary size-12 px-0 wide:hidden">
          <User aria-hidden="true" size={20} />
        </Link>
      </header>

      <div className="grid gap-8 wide:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex h-16 items-center gap-3 rounded-2xl border border-accent bg-field px-5">
            <Search aria-hidden="true" size={20} className="shrink-0 text-muted" />
            <input
              ref={input}
              type="search"
              autoFocus
              autoComplete="off"
              aria-label="Buscar título y número"
              placeholder="berserk 23"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full min-w-0 bg-transparent text-lg outline-none"
            />
            <span className="shrink-0 text-xs text-muted">{synced ? 'Al día' : 'Copia local'}</span>
          </div>

          {results.map((r) => <Result key={r.edition.id} result={r} />)}
          {query.trim() !== '' && results.length === 0 && (
            <p className="rounded-3xl border border-dashed border-missing p-5 text-soft">
              No hay ninguna serie que se llame así en tu colección.
            </p>
          )}

          {backupOverdue(oldest) && (
            <Link to="/perfil" className="rounded-2xl border border-review p-4 text-sm text-review">
              Hace más de 30 días de la última copia de seguridad. Descargar una →
            </Link>
          )}

          {!loading && data.series.length === 0 && (
            <div className="flex flex-col items-center gap-4 py-10 text-muted">
              <p>Todavía no hay tomos.</p>
              <Link to="/coleccion" className="btn-primary">Añadir mi primera serie</Link>
            </div>
          )}

          {recent.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-semibold">Añadidos hace poco</h2>
              <div className="grid grid-cols-4 gap-3 wide:grid-cols-6">
                {recent.map((v, i) => {
                  const edition = data.editions.find((e) => e.id === v.edition_id)
                  const series = data.series.find((s) => s.id === edition?.series_id)
                  if (!series) return null
                  return (
                    <Link key={v.id} to={`/serie/${series.id}?edicion=${edition!.id}`} className={`min-w-0 flex-col gap-1.5 ${i > 3 ? 'hidden wide:flex' : 'flex'}`}>
                      <Cover series={series} number={v.number} url={v.cover_url} />
                      <span className="truncate text-xs text-soft">{series.title}</span>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="hidden flex-col gap-4 wide:flex">
          <dl className="grid grid-cols-2 gap-3">
            {([['tomos', stats.volumes, ''], ['series', stats.series, ''], ['completas', stats.complete, 'text-owned'], ['huecos', stats.gaps, 'text-missing']] as const).map(([label, value, color]) => (
              <div key={label} className="flex flex-col-reverse rounded-2xl bg-surface p-4">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className={`font-title text-[28px] font-bold ${color}`}>{value.toLocaleString('es-ES')}</dd>
              </div>
            ))}
          </dl>
          {next.length > 0 && (
            <section className="flex flex-col gap-3 rounded-2xl bg-surface p-5 text-sm">
              <h2 className="text-base font-semibold">Siguientes a comprar</h2>
              {next.map(({ series, edition, summary }) => (
                <Link key={edition.id} to={`/serie/${series.id}?edicion=${edition.id}`} className="flex justify-between gap-3">
                  <span className="truncate">{series.title}</span>
                  <span className="shrink-0 text-missing">{formatRanges(summary.missing)}</span>
                </Link>
              ))}
              <button type="button" className="btn-secondary" onClick={() => void copy()}>Copiar lista para la tienda</button>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
