import { type CellState, cellState, editionSummary, type EditionSummary } from './collection'
import type { Collection, Edition, Series, Volume } from './types'

export interface SearchResult {
  series: Series
  edition: Edition
  summary: EditionSummary
  number: number | null
  volume?: Volume
  /** null cuando no se ha preguntado por un número. */
  answer: CellState | null
}

export const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, ' ')
    .trim()

const words = (text: string) => normalize(text).split(' ').filter(Boolean)

function matches(series: Series, query: string[]) {
  const title = words(`${series.title} ${series.original_title ?? ''}`)
  // Los números solo valen como palabra completa: "2" no debe encontrar "20th".
  return query.every((q) => title.some((w) => (/^\d+$/.test(q) ? w === q : w.startsWith(q))))
}

export function search(data: Collection, input: string, limit = 8): SearchResult[] {
  const query = words(input.replace(/\btomo\b|\bn[º°]|#/gi, ' '))
  if (query.length === 0) return []

  let number: number | null = null
  let found = data.series.filter((s) => matches(s, query))
  if (found.length === 0) {
    const index = query.findLastIndex((w) => /^\d+$/.test(w))
    const rest = query.filter((_, i) => i !== index)
    if (index < 0 || rest.length === 0) return []
    number = Number(query[index])
    found = data.series.filter((s) => matches(s, rest))
  }

  const joined = query.join(' ')
  const rank = (s: Series) => (normalize(s.title) === joined ? 0 : normalize(s.title).startsWith(query[0]) ? 1 : 2)

  return found
    .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'es'))
    .slice(0, limit)
    .flatMap((series) =>
      data.editions
        .filter((e) => e.series_id === series.id)
        .map((edition) => {
          const volume =
            number === null
              ? undefined
              : data.volumes.find((v) => v.edition_id === edition.id && v.number === number)
          return {
            series,
            edition,
            summary: editionSummary(edition, data.volumes),
            number,
            volume,
            answer: number === null ? null : cellState(volume),
          }
        })
        // Con varias ediciones, primero la que sí tiene el tomo.
        .sort((a, b) => Number(!a.volume) - Number(!b.volume)),
    )
}
