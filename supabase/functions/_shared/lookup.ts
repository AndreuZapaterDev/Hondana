// Consulta de un ISBN en las fuentes externas. Sin dependencias: se prueba fuera de Deno.

export interface Work {
  anilist_id: number
  author: string | null
  jp_total: number | null
  finished: boolean
  cover_url?: string | null
}

export interface Lookup {
  isbn: string
  found: boolean
  /** true si ninguna fuente ha podido contestar (no es lo mismo que no conocerlo). */
  unavailable: boolean
  title: string | null
  series: string | null
  number: number | null
  format: string | null
  publisher: string | null
  cover_url: string | null
  work: Work | null
}

const FORMATS = ['Maximum', 'Kanzenban', 'Integral', 'Deluxe', 'Edición coleccionista', 'Edición integral']
const findFormat = (text: string) => FORMATS.find((f) => text.toLowerCase().includes(f.toLowerCase())) ?? null

// "No." no cuenta como marca de tomo: forma parte de títulos como "Kaiju No. 8".
const NUMBERED = /^(.*?)(?:[\s,:–-]+(?:(?:vol(?:umen)?|tomo|núm|num)\.?\s*|n\.?[º°]\s*)?|\s*#\s*)(\d{1,3})$/i

const tidy = (text: string) => text.replace(/\s+/g, ' ').replace(/[\s,:–-]+$/, '').trim()

/** Separa "Berserk Maximum 23" en serie, número y formato. */
export function parseTitle(title: string, subtitle?: string | null) {
  const format = findFormat(`${title} ${subtitle ?? ''}`)
  let text = tidy(title.replace(/\(([^)]*)\)/g, (whole, inside) => (findFormat(inside) ? ' ' : whole)))
  let number: number | null = null
  const match = NUMBERED.exec(text)
  if (match && match[1]) {
    text = tidy(match[1])
    number = Number(match[2])
  } else {
    const inSubtitle = /(?:^|[\s#º°.])(\d{1,3})$/.exec(subtitle?.trim() ?? '')
    if (inSubtitle) number = Number(inSubtitle[1])
  }
  if (format) {
    const without = tidy(text.replace(new RegExp(`\\s+${format}$`, 'i'), ''))
    if (without) text = without
  }
  return { series: text, number, format }
}

const PUBLISHERS: Array<[RegExp, string]> = [
  [/norma/i, 'Norma'],
  [/planeta/i, 'Planeta Cómic'],
  [/ivrea/i, 'Ivrea'],
  [/panini/i, 'Panini'],
  [/milky\s*way/i, 'Milky Way'],
  [/\becc\b/i, 'ECC'],
  [/distrito manga/i, 'Distrito Manga'],
  [/arechi/i, 'Arechi'],
]

export const shortPublisher = (name: string) => PUBLISHERS.find(([pattern]) => pattern.test(name))?.[1] ?? name.trim()

const compact = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/×/g, 'x').replace(/[^a-z0-9぀-ヿ一-鿿]/g, '')

interface Found {
  title: string
  subtitle: string | null
  publisher: string | null
  cover: string | null
}

/** Open Library llega a tardar más de 7 s en contestar. */
const OPEN_LIBRARY_MS = 12_000

async function json(fetcher: typeof fetch, url: string, init: RequestInit = {}, ms = 6000) {
  const response = await fetcher(url, {
    ...init,
    headers: { 'user-agent': 'Hondana/1.0', ...init.headers },
    signal: AbortSignal.timeout(ms),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

async function openLibrary(fetcher: typeof fetch, isbn: string): Promise<Found | null> {
  const body = await json(fetcher, `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=data&format=json`, {}, OPEN_LIBRARY_MS)
  const book = body?.[`ISBN:${isbn}`]
  if (!book?.title) return null
  return { title: book.title, subtitle: book.subtitle ?? null, publisher: book.publishers?.[0]?.name ?? null, cover: book.cover?.medium ?? null }
}

async function googleBooks(fetcher: typeof fetch, isbn: string, key?: string): Promise<Found | null> {
  const query = `q=isbn:${isbn}${key ? `&key=${encodeURIComponent(key)}` : ''}`
  const body = await json(fetcher, `https://www.googleapis.com/books/v1/volumes?${query}`)
  const book = body?.items?.[0]?.volumeInfo
  if (!book?.title) return null
  const cover = book.imageLinks?.thumbnail?.replace(/^http:/, 'https:') ?? null
  return { title: book.title, subtitle: book.subtitle ?? null, publisher: book.publisher ?? null, cover }
}

/** Datos de la serie. Solo se aceptan si el título coincide exactamente. */
export async function findWork(fetcher: typeof fetch, series: string): Promise<Work | null> {
  const query = `query ($search: String) { Page(perPage: 5) { media(search: $search, type: MANGA, format_not_in: [NOVEL]) {
    id title { romaji english native } synonyms volumes status coverImage { large } staff(perPage: 1, sort: RELEVANCE) { nodes { name { full } } } } } }`
  const body = await json(fetcher, 'https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { search: series } }),
  })
  const wanted = compact(series)
  // deno-lint-ignore no-explicit-any
  const media = body?.data?.Page?.media?.find((m: any) =>
    [...Object.values(m.title), ...(m.synonyms ?? [])].some((t) => typeof t === 'string' && compact(t) === wanted),
  )
  if (!media) return null
  return {
    anilist_id: media.id,
    author: media.staff?.nodes?.[0]?.name?.full ?? null,
    jp_total: media.volumes ?? null,
    finished: media.status === 'FINISHED',
    cover_url: media.coverImage?.large ?? null,
  }
}

export async function lookupIsbn(isbn: string, fetcher: typeof fetch, options: { googleKey?: string } = {}): Promise<Lookup> {
  const answers = await Promise.allSettled([openLibrary(fetcher, isbn), googleBooks(fetcher, isbn, options.googleKey)])
  const books = answers.flatMap((a) => (a.status === 'fulfilled' && a.value ? [a.value] : []))
  const parsed = books.map((book) => ({ book, ...parseTitle(book.title, book.subtitle) }))
  const best = parsed.find((p) => p.number !== null) ?? parsed[0]

  if (!best) {
    return {
      isbn, found: false, unavailable: answers.every((a) => a.status === 'rejected'), title: null, series: null,
      number: null, format: null, publisher: null, cover_url: null, work: null,
    }
  }
  const publisher = books.find((b) => b.publisher)?.publisher
  return {
    isbn,
    found: true,
    unavailable: false,
    title: best.book.title,
    series: best.series,
    number: best.number,
    format: best.format,
    publisher: publisher ? shortPublisher(publisher) : null,
    cover_url: books.find((b) => b.cover)?.cover ?? null,
    work: await findWork(fetcher, best.series).catch(() => null),
  }
}
