import type { Board, Collection, Row, Series, Volume } from './types'

export interface SpineGroup {
  series: Series
  volumes: Volume[]
}

const order = (v: Volume) => v.position ?? Number.MAX_SAFE_INTEGER

/** Un tomo ocupa sitio si lo tengo en casa: los prestados y los pedidos no. */
export function boardView(data: Collection, board: Board, row: Row) {
  const here = data.volumes.filter((v) => v.board_id === board.id && v.status === 'owned')
  const seriesOfEdition = new Map(data.editions.map((e) => [e.id, data.series.find((s) => s.id === e.series_id)!]))
  const groups = new Map<string, SpineGroup>()
  for (const volume of here.filter((v) => v.shelf_row === row)) {
    const series = seriesOfEdition.get(volume.edition_id)
    if (!series) continue
    const group = groups.get(series.id) ?? { series, volumes: [] }
    group.volumes.push(volume)
    groups.set(series.id, group)
  }
  for (const group of groups.values()) {
    group.volumes.sort((a, b) => order(a) - order(b) || (a.number ?? 0) - (b.number ?? 0))
  }
  const first = (g: SpineGroup) => Math.min(...g.volumes.map(order))
  return {
    groups: [...groups.values()].sort((a, b) => first(a) - first(b) || a.series.title.localeCompare(b.series.title, 'es')),
    count: here.length,
    almostFull: board.capacity !== null && here.length >= board.capacity * 0.9,
  }
}

export const boardsOf = (data: Collection, shelfId: string) =>
  data.boards.filter((b) => b.shelf_id === shelfId).sort((a, b) => a.number - b.number)

export const unplaced = (data: Collection) => data.volumes.filter((v) => v.status === 'owned' && !v.board_id)
