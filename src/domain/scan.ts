import type { CoverRead } from '../../supabase/functions/_shared/cover'
import { toIsbn13 } from '../../supabase/functions/_shared/isbn'
import { type Lookup, shortPublisher, type Work } from '../../supabase/functions/_shared/lookup'
import { isOwned } from './collection'
import type { Collection, Edition, Series } from './types'

export const findByIsbn = (data: Collection, isbn: string) =>
  data.volumes.find((v) => v.isbn !== null && toIsbn13(v.isbn) === isbn)

const compact = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/×/g, 'x').replace(/[^a-z0-9぀-ヿ一-鿿]/g, '')

export function findSeries(data: Collection, title: string): Series | undefined {
  const wanted = compact(title)
  if (!wanted) return undefined
  return data.series.find((s) => compact(s.title) === wanted || (s.original_title && compact(s.original_title) === wanted))
}

/** La edición de esa editorial (y formato). Si no hay, será una edición nueva. */
export function findEdition(data: Collection, seriesId: string, publisher: string, format: string | null): Edition | undefined {
  const editions = data.editions.filter((e) => e.series_id === seriesId)
  const samePublisher = publisher
    ? editions.filter((e) => !e.publisher || compact(shortPublisher(e.publisher)) === compact(shortPublisher(publisher)))
    : editions
  if (!format) return samePublisher[0]
  return samePublisher.find((e) => e.format && compact(e.format) === compact(format)) ?? samePublisher.find((e) => !e.format)
}

export interface Proposal {
  isbn: string | null
  title: string
  seriesId: string | null
  editionId: string | null
  publisher: string
  format: string | null
  number: number | null
  /** Número con el que rellenar el campo cuando no se ha leído. */
  suggested: number | null
  hint: string | null
  coverUrl: string | null
  work: Work | null
  /** Campos que hay que revisar, cuando la propuesta viene de una portada. */
  doubt?: { series: boolean; number: boolean }
}

/** Pista sobre el número según lo que ya tengo de esa edición. */
export function numberHint(data: Collection, edition: Edition | undefined, number: number | null) {
  const owned = new Set(
    data.volumes.filter((v) => v.edition_id === edition?.id && v.number !== null && isOwned(v)).map((v) => v.number!),
  )
  const highest = Math.max(0, ...owned)
  let run = 0
  while (owned.has(run + 1)) run++
  if (number !== null) {
    if (edition?.es_total && number > edition.es_total) {
      return { suggested: number, hint: `Esta edición tiene ${edition.es_total} tomos: revisa el número.` }
    }
    return { suggested: number, hint: null }
  }
  if (run > 0 && run === highest) {
    return { suggested: run + 1, hint: `Tienes del 1 al ${run}: este sería el siguiente.` }
  }
  return { suggested: highest + 1, hint: 'No se ha leído el número: revísalo.' }
}

export function propose(data: Collection, lookup: Lookup | null, isbn: string | null = lookup?.isbn ?? null): Proposal {
  let title = lookup?.series ?? ''
  let number = lookup?.number ?? null
  // "Kaiju No. 8" no es el tomo 8 de "Kaiju No.": si el título entero es una serie mía, manda.
  const whole = lookup?.title ? findSeries(data, lookup.title) : undefined
  const series = whole ?? findSeries(data, title)
  if (whole) number = null
  if (series) title = series.title

  const publisher = lookup?.publisher ?? ''
  const edition = series && findEdition(data, series.id, publisher, lookup?.format ?? null)
  const { suggested, hint } = numberHint(data, edition, number)
  return {
    isbn,
    title,
    seriesId: series?.id ?? null,
    editionId: edition?.id ?? null,
    publisher: publisher || edition?.publisher || '',
    format: lookup?.format ?? edition?.format ?? null,
    number,
    suggested: title ? suggested : null,
    hint: title ? hint : null,
    coverUrl: lookup?.cover_url ?? null,
    work: lookup?.work ?? null,
  }
}

/** Por debajo de esto, lo que dice la IA se enseña en ámbar. */
const SURE = 0.8

export function proposeFromCover(data: Collection, cover: CoverRead, isbn: string | null = null) {
  const series = findSeries(data, cover.serie ?? '')
  const title = series?.title ?? cover.serie ?? ''
  const publisher = cover.editorial ?? ''
  const edition = series && findEdition(data, series.id, publisher, null)
  const unsure = cover.confianza < SURE
  const expected = numberHint(data, edition, cover.numero_tomo)
  const doubt = {
    series: !title || (unsure && !series),
    number: Boolean(title) && (cover.numero_tomo === null || unsure),
  }

  let hint = title ? expected.hint : null
  if (!hint && doubt.number) {
    const next = numberHint(data, edition, null)
    // Si lo leído es justo el siguiente, la pista lo confirma; si no, invita a mirar el lomo.
    if (next.hint?.startsWith('Tienes') && next.suggested === cover.numero_tomo) hint = next.hint
    else if (next.hint?.startsWith('Tienes')) hint = next.hint.replace('este sería el siguiente', 'comprueba el número en el lomo')
    else hint = 'Comprueba el número en el lomo.'
  }

  const proposal: Proposal = {
    isbn: isbn ?? cover.isbn_si_visible,
    title,
    seriesId: series?.id ?? null,
    editionId: edition?.id ?? null,
    publisher: publisher || edition?.publisher || '',
    format: edition?.format ?? null,
    number: cover.numero_tomo,
    suggested: title ? expected.suggested : null,
    hint,
    coverUrl: null,
    work: null,
    doubt,
  }
  const other = cover.idioma && cover.idioma !== 'es'
  return { ...proposal, notice: other ? `Parece una edición en otro idioma (${cover.idioma}). Revisa la editorial.` : null }
}
