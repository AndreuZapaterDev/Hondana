export type VolumeStatus = 'owned' | 'wanted' | 'ordered' | 'lent'
export type Row = 'front' | 'back'

export interface Series {
  id: string
  title: string
  original_title: string | null
  author: string | null
  jp_total: number | null
  publication: 'ongoing' | 'finished'
  anilist_id: number | null
  cover_url: string | null
  notes: string | null
  /** Color de los lomos y de las portadas sin foto. */
  color: string
  created_at: string
}

export interface Edition {
  id: string
  series_id: string
  publisher: string | null
  format: string | null
  es_total: number | null
  following: boolean
  created_at: string
}

export interface Volume {
  id: string
  edition_id: string
  /** null en tomos especiales, que usan special_label. */
  number: number | null
  special_label: string | null
  isbn: string | null
  cover_url: string | null
  status: VolumeStatus
  read: boolean
  purchased_on: string | null
  price: number | null
  board_id: string | null
  shelf_row: Row
  position: number | null
  lent_to: string | null
  lent_on: string | null
  notes: string | null
  created_at: string
}

export interface Shelf {
  id: string
  name: string
  kind: 'shelf' | 'box'
  created_at: string
}

export interface Board {
  id: string
  shelf_id: string
  /** Contado desde arriba. */
  number: number
  double_row: boolean
  capacity: number | null
  created_at: string
}

export interface Collection {
  series: Series[]
  editions: Edition[]
  shelves: Shelf[]
  boards: Board[]
  volumes: Volume[]
}

export type TableName = keyof Collection

/** En orden de dependencia: cada tabla solo referencia a las anteriores. */
export const TABLES: TableName[] = ['series', 'editions', 'shelves', 'boards', 'volumes']

export const emptyCollection = (): Collection => ({
  series: [],
  editions: [],
  shelves: [],
  boards: [],
  volumes: [],
})
