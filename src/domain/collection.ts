import type { Collection, Edition, Row, Volume } from './types'

export type CellState = 'owned' | 'lent' | 'ordered' | 'missing'

export interface Cell {
  number: number
  state: CellState
  volume?: Volume
}

/** "Lo tengo" incluye los prestados. */
export const isOwned = (v: Volume) => v.status === 'owned' || v.status === 'lent'

export function cellState(volume: Volume | undefined): CellState {
  if (!volume || volume.status === 'wanted') return 'missing'
  return volume.status
}

export function editionSummary(edition: Edition, volumes: Volume[]) {
  const mine = volumes.filter((v) => v.edition_id === edition.id)
  const byNumber = new Map(mine.filter((v) => v.number !== null).map((v) => [v.number!, v]))
  const highest = Math.max(0, ...byNumber.keys())
  const total = Math.max(edition.es_total ?? 0, highest)
  const totalKnown = edition.es_total !== null
  // El tomo 0 y los especiales no forman parte de la rejilla 1..total.
  const cells: Cell[] = Array.from({ length: total }, (_, i) => {
    const volume = byNumber.get(i + 1)
    return { number: i + 1, state: cellState(volume), volume }
  })
  const numbers = (state: CellState) => cells.filter((c) => c.state === state).map((c) => c.number)
  const owned = cells.filter((c) => c.state === 'owned' || c.state === 'lent').length
  return {
    total,
    totalKnown,
    owned,
    ordered: numbers('ordered'),
    missing: numbers('missing'),
    read: mine.filter((v) => v.read && isOwned(v)).length,
    complete: totalKnown && total > 0 && owned === total,
    cells,
    specials: mine.filter((v) => v.number === null || v.number === 0),
  }
}

export type EditionSummary = ReturnType<typeof editionSummary>

export function formatRanges(numbers: number[]) {
  const sorted = [...numbers].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i]
    while (sorted[i + 1] === sorted[i] + 1) i++
    parts.push(start === sorted[i] ? `${start}` : `${start}–${sorted[i]}`)
  }
  return parts.join(', ')
}

const digits = (isbn: string | null) => (isbn ?? '').replace(/[^0-9Xx]/g, '').toUpperCase()

export function findDuplicate(
  volumes: Volume[],
  candidate: Pick<Volume, 'id' | 'edition_id' | 'number' | 'isbn'>,
) {
  const isbn = digits(candidate.isbn)
  return volumes.find(
    (v) =>
      v.id !== candidate.id &&
      ((candidate.number !== null && v.edition_id === candidate.edition_id && v.number === candidate.number) ||
        (isbn !== '' && digits(v.isbn) === isbn)),
  )
}

export function locationLabel(data: Collection, at: { board_id: string | null; shelf_row: Row }) {
  const board = data.boards.find((b) => b.id === at.board_id)
  const shelf = data.shelves.find((s) => s.id === board?.shelf_id)
  if (!board || !shelf) return 'Sin ubicar'
  const base = shelf.kind === 'box' && board.number === 1 ? shelf.name : `${shelf.name} · Balda ${board.number}`
  return at.shelf_row === 'back' ? `${base} · detrás` : base
}

export const volumesOfSeries = (data: Collection, seriesId: string) => {
  const editions = new Set(data.editions.filter((e) => e.series_id === seriesId).map((e) => e.id))
  return data.volumes.filter((v) => editions.has(v.edition_id))
}

/** Un tomo nuevo se propone donde está el último que añadí de la serie. */
export function proposedBoard(data: Collection, seriesId: string): { board_id: string | null; shelf_row: Row } {
  const latest = volumesOfSeries(data, seriesId)
    .filter((v) => v.board_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  return latest ? { board_id: latest.board_id, shelf_row: latest.shelf_row } : { board_id: null, shelf_row: 'front' }
}

export function seriesLocation(data: Collection, seriesId: string) {
  const ids = new Set(volumesOfSeries(data, seriesId).filter((v) => v.status === 'owned').map((v) => v.board_id))
  const boards = data.boards.filter((b) => ids.has(b.id))
  if (boards.length === 0) return 'Sin ubicar'
  const shelves = data.shelves.filter((s) => boards.some((b) => b.shelf_id === s.id))
  if (shelves.length > 1) return shelves.map((s) => s.name).join(', ')
  if (shelves[0].kind === 'box' && boards.every((b) => b.number === 1)) return shelves[0].name
  const numbers = boards.map((b) => b.number)
  return `${shelves[0].name} · ${numbers.length > 1 ? 'Baldas' : 'Balda'} ${formatRanges(numbers)}`
}

export const editionLabel = (edition: Edition) =>
  [edition.format, edition.publisher].filter(Boolean).join(' · ') || 'Edición sin datos'

/** Ediciones con algo pendiente (huecos o pedidos). */
export function pending(data: Collection, onlyFollowing = true) {
  return data.editions
    .filter((e) => !onlyFollowing || e.following)
    .map((edition) => ({
      edition,
      series: data.series.find((s) => s.id === edition.series_id)!,
      summary: editionSummary(edition, data.volumes),
    }))
    .filter((p) => p.summary.missing.length > 0 || p.summary.ordered.length > 0)
    .sort((a, b) => a.series.title.localeCompare(b.series.title, 'es'))
}

export function shoppingList(data: Collection, onlyFollowing = true) {
  return pending(data, onlyFollowing)
    .map(({ series, edition, summary }) => {
      const parts = [
        formatRanges(summary.missing),
        summary.ordered.length ? `pedido: ${formatRanges(summary.ordered)}` : '',
      ].filter(Boolean)
      const label = [edition.format, edition.publisher].filter(Boolean).join(' · ')
      return `${series.title}${label ? ` (${label})` : ''}: ${parts.join(' · ')}`
    })
    .join('\n')
}

export function totals(data: Collection) {
  const summaries = data.editions.map((e) => ({ e, s: editionSummary(e, data.volumes) }))
  const complete = data.series.filter((series) => {
    const mine = summaries.filter((x) => x.e.series_id === series.id)
    return mine.length > 0 && mine.every((x) => x.s.complete)
  }).length
  return {
    volumes: data.volumes.filter(isOwned).length,
    series: data.series.length,
    complete,
    gaps: summaries.reduce((sum, x) => sum + x.s.missing.length, 0),
  }
}
