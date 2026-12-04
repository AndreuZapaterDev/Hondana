// Completar una serie con los datos de AniList, entrara como entrara (ISBN, portada, estantería o a mano).
import type { Work } from '../../supabase/functions/_shared/lookup'
import type { Series } from './types'

export const needsWork = (series: Series) => series.anilist_id === null || !series.cover_url

/** Solo rellena lo que está vacío: lo que haya escrito yo manda. */
export function withWork(series: Series, work: Work): Series {
  // "Terminada" solo si nadie había puesto todavía datos de la obra.
  const untouched = series.author === null && series.jp_total === null
  return {
    ...series,
    anilist_id: series.anilist_id ?? work.anilist_id,
    author: series.author ?? work.author,
    jp_total: series.jp_total ?? work.jp_total,
    publication: untouched && work.finished ? 'finished' : series.publication,
    cover_url: series.cover_url || (work.cover_url ?? null),
  }
}
