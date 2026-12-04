import type { Board, Collection, Edition, Series, Shelf, Volume } from '../src/domain/types'

const at = '2026-01-01T00:00:00.000Z'

export const series = (over: Partial<Series> & { id: string; title: string }): Series => ({
  original_title: null, author: null, jp_total: null, publication: 'ongoing', anilist_id: null,
  cover_url: null, notes: null, color: '#8A4B4B', created_at: at, ...over,
})

export const edition = (over: Partial<Edition> & { id: string; series_id: string }): Edition => ({
  publisher: null, format: null, es_total: null, following: true, created_at: at, ...over,
})

export const volume = (over: Partial<Volume> & { edition_id: string }): Volume => ({
  id: `${over.edition_id}-${over.number ?? over.special_label}`, number: null, special_label: null,
  isbn: null, cover_url: null, status: 'owned', read: false, purchased_on: null, price: null,
  board_id: null, shelf_row: 'front', position: null, lent_to: null, lent_on: null, notes: null,
  created_at: at, ...over,
})

export const shelf = (over: Partial<Shelf> & { id: string }): Shelf => ({
  name: 'Estantería 1', kind: 'shelf', created_at: at, ...over,
})

export const board = (over: Partial<Board> & { id: string; shelf_id: string }): Board => ({
  number: 1, double_row: false, capacity: null, created_at: at, ...over,
})

/** Berserk como en las capturas: faltan 17 y 27–42, el 25 está pedido y el 9 prestado. */
export function sample(): Collection {
  const owned = [...Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => n !== 17), 26]
  return {
    series: [
      series({ id: 'ber', title: 'Berserk', author: 'Kentaro Miura' }),
      series({ id: 'kai', title: 'Kaiju No. 8' }),
      series({ id: 'pok', title: 'Pokémon' }),
    ],
    editions: [
      edition({ id: 'ber-max', series_id: 'ber', publisher: 'Panini', format: 'Maximum', es_total: 42 }),
      edition({ id: 'kai-1', series_id: 'kai', publisher: 'Planeta', es_total: null }),
      edition({ id: 'pok-1', series_id: 'pok', es_total: 2 }),
    ],
    shelves: [shelf({ id: 'e1' })],
    boards: [
      board({ id: 'b1', shelf_id: 'e1', number: 1 }),
      board({ id: 'b2', shelf_id: 'e1', number: 2, double_row: true, capacity: 25 }),
    ],
    volumes: [
      ...owned.map((n) =>
        volume({ edition_id: 'ber-max', number: n, board_id: 'b2', status: n === 9 ? 'lent' : 'owned', read: n <= 20 }),
      ),
      volume({ edition_id: 'ber-max', number: 25, status: 'ordered' }),
      volume({ edition_id: 'ber-max', number: 27, status: 'wanted' }),
      volume({ edition_id: 'kai-1', number: 1, board_id: 'b1', created_at: '2026-03-01T00:00:00.000Z' }),
      volume({ edition_id: 'kai-1', number: 3, board_id: 'b2', shelf_row: 'back', created_at: '2026-04-01T00:00:00.000Z' }),
      volume({ edition_id: 'pok-1', number: 1 }),
      volume({ edition_id: 'pok-1', number: 2 }),
      volume({ edition_id: 'pok-1', special_label: 'Artbook' }),
    ],
  }
}
