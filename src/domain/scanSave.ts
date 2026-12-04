import { findEdition, findSeries, type Proposal } from './scan'
import type { Collection, Edition, Row, Series, Volume, VolumeStatus } from './types'

export interface Confirmed {
  title: string
  number: number
  publisher: string
  status: VolumeStatus
  read: boolean
}

export interface Place {
  board_id: string | null
  shelf_row: Row
}

const COLORS = ['#4A6FA5', '#B5673E', '#7A5BA6', '#4E8A62', '#3F6E8C', '#9A7A3A', '#8A4B4B', '#5C5C70', '#3D7F7A', '#6E6E2E']

/** Qué hay que escribir para guardar lo confirmado. No toca nada todavía. */
export function planSave(data: Collection, proposal: Proposal, confirmed: Confirmed, place: Place, now = new Date().toISOString()) {
  const found = findSeries(data, confirmed.title)
  // Los datos de AniList y el formato solo valen si no he cambiado de serie.
  const sameAsProposed = proposal.title.trim().toLowerCase() === confirmed.title.trim().toLowerCase()
  const work = sameAsProposed ? proposal.work : null
  const series: Series = found ?? {
    id: crypto.randomUUID(),
    title: confirmed.title.trim(),
    original_title: null,
    author: work?.author ?? null,
    jp_total: work?.jp_total ?? null,
    publication: work?.finished ? 'finished' : 'ongoing',
    anilist_id: work?.anilist_id ?? null,
    cover_url: work?.cover_url ?? null,
    notes: null,
    color: COLORS[data.series.length % COLORS.length],
    created_at: now,
  }
  const format = sameAsProposed ? proposal.format : null
  const existingEdition = found && findEdition(data, found.id, confirmed.publisher, format)
  const edition: Edition = existingEdition ?? {
    id: crypto.randomUUID(),
    series_id: series.id,
    publisher: confirmed.publisher.trim() || null,
    format,
    es_total: null,
    following: true,
    created_at: now,
  }
  const previous = data.volumes.find((v) => v.edition_id === edition.id && v.number === confirmed.number)
  const volume: Volume = {
    id: previous?.id ?? crypto.randomUUID(),
    edition_id: edition.id,
    number: confirmed.number,
    special_label: null,
    isbn: proposal.isbn ?? previous?.isbn ?? null,
    cover_url: proposal.coverUrl ?? previous?.cover_url ?? null,
    status: confirmed.status,
    read: confirmed.read,
    purchased_on: previous?.purchased_on ?? null,
    price: previous?.price ?? null,
    // Solo ocupa balda lo que tengo en casa.
    board_id: confirmed.status === 'owned' ? place.board_id : null,
    shelf_row: place.shelf_row,
    position: null,
    lent_to: null,
    lent_on: null,
    notes: previous?.notes ?? null,
    created_at: previous && previous.status === 'owned' ? previous.created_at : now,
  }
  return {
    newSeries: found ? null : series,
    newEdition: existingEdition ? null : edition,
    series,
    volume,
    previous: previous ?? null,
    /** Ya está en casa o prestado: no se guarda otro. */
    duplicate: previous && (previous.status === 'owned' || previous.status === 'lent') ? previous : null,
  }
}
