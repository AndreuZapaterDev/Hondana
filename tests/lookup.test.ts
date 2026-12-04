import { describe, expect, test } from 'vitest'
import { lookupIsbn, parseTitle, shortPublisher } from '../supabase/functions/_shared/lookup'

describe('título de un tomo', () => {
  test.each([
    ['Berserk 1', 'Berserk', 1, null],
    ['SPY×FAMILY 05', 'SPY×FAMILY', 5, null],
    ['One Piece nº 01', 'One Piece', 1, null],
    ['The Promised Neverland, vol. 1', 'The Promised Neverland', 1, null],
    ['Chainsaw Man, Tomo 10', 'Chainsaw Man', 10, null],
    ['Vagabond #31', 'Vagabond', 31, null],
    ['Kaiju No. 8 3', 'Kaiju No. 8', 3, null],
    ['Berserk Maximum 23', 'Berserk', 23, 'Maximum'],
    ['Monster (Kanzenban) n.º 3', 'Monster', 3, 'Kanzenban'],
    ['Uzumaki', 'Uzumaki', null, null],
    ['20th Century Boys', '20th Century Boys', null, null],
  ])('%s', (title, series, number, format) => {
    expect(parseTitle(title)).toEqual({ series, number, format })
  })

  test('el número puede venir en el subtítulo', () => {
    expect(parseTitle('Berserk', 'Maximum 5')).toEqual({ series: 'Berserk', number: 5, format: 'Maximum' })
  })
})

test('abrevia el nombre de las editoriales habituales', () => {
  expect(['NORMA EDITORIAL, S.A.', 'Planeta DeAgostini', 'Milky Way Ediciones', 'Panini Cómics', 'Ediciones Nowtilus'].map(shortPublisher)).toEqual([
    'Norma', 'Planeta Cómic', 'Milky Way', 'Panini', 'Ediciones Nowtilus',
  ])
})

const ISBN = '9788467917031'
const openLibrary = (title: string) => ({
  [`ISBN:${ISBN}`]: { title, publishers: [{ name: 'NORMA EDITORIAL, S.A.' }], authors: [{ name: 'Tsugumi Ohba' }], cover: { medium: 'https://covers.openlibrary.org/b/id/1-M.jpg' } },
})
const google = (title: string) => ({
  items: [{ volumeInfo: { title, publisher: 'Norma Editorial', imageLinks: { thumbnail: 'http://books.google.com/x.jpg' } } }],
})
const anilist = (romaji: string, volumes: number | null) => ({
  data: { Page: { media: [{ id: 30021, title: { romaji, english: null, native: null }, synonyms: [], volumes, status: 'FINISHED', staff: { nodes: [{ name: { full: 'Tsugumi Ooba' } }] } }] } },
})

type Reply = unknown | number | Error
function fakeFetch(replies: { openlibrary?: Reply; googleapis?: Reply; anilist?: Reply }) {
  const urls: string[] = []
  const fetcher = (async (input: string | URL) => {
    const url = String(input)
    urls.push(url)
    const key = (Object.keys(replies) as Array<keyof typeof replies>).find((k) => url.includes(k))
    const reply = key ? replies[key] : {}
    if (reply instanceof Error) throw reply
    if (typeof reply === 'number') return new Response('{}', { status: reply })
    return new Response(JSON.stringify(reply))
  }) as typeof fetch
  return { fetcher, urls }
}

describe('consulta por ISBN', () => {
  test('combina las fuentes y completa los datos de la serie', async () => {
    const { fetcher } = fakeFetch({ openlibrary: openLibrary('Death Note 1'), googleapis: google('Death Note'), anilist: anilist('Death Note', 12) })
    expect(await lookupIsbn(ISBN, fetcher)).toEqual({
      isbn: ISBN, found: true, unavailable: false, title: 'Death Note 1', series: 'Death Note', number: 1, format: null,
      publisher: 'Norma', cover_url: 'https://covers.openlibrary.org/b/id/1-M.jpg',
      work: { anilist_id: 30021, author: 'Tsugumi Ooba', jp_total: 12, finished: true, cover_url: null },
    })
  })

  test('si Google rechaza por cuota, sigue con Open Library', async () => {
    const { fetcher } = fakeFetch({ openlibrary: openLibrary('Death Note 1'), googleapis: 429, anilist: new Error('caído') })
    expect(await lookupIsbn(ISBN, fetcher)).toMatchObject({ found: true, series: 'Death Note', work: null })
  })

  test('usa la portada de Google en https cuando es la única', async () => {
    const { fetcher } = fakeFetch({ openlibrary: {}, googleapis: google('Death Note 1') })
    expect((await lookupIsbn(ISBN, fetcher)).cover_url).toBe('https://books.google.com/x.jpg')
  })

  test('no adjudica datos de AniList si el título no coincide', async () => {
    const { fetcher } = fakeFetch({ openlibrary: openLibrary('Guardianes de la noche 1'), anilist: anilist('Night Guardians Academy', 3) })
    expect((await lookupIsbn(ISBN, fetcher)).work).toBeNull()
  })

  test('distingue "no lo conocen" de "no se ha podido preguntar"', async () => {
    const unknown = fakeFetch({ openlibrary: {}, googleapis: { totalItems: 0 } })
    expect(await lookupIsbn(ISBN, unknown.fetcher)).toMatchObject({ found: false, unavailable: false })
    const down = fakeFetch({ openlibrary: new Error('caído'), googleapis: 429 })
    expect(await lookupIsbn(ISBN, down.fetcher)).toMatchObject({ found: false, unavailable: true })
  })

  test('añade la clave de Google solo si existe', async () => {
    const without = fakeFetch({})
    await lookupIsbn(ISBN, without.fetcher)
    expect(without.urls.find((u) => u.includes('googleapis'))).not.toContain('key=')
    const withKey = fakeFetch({})
    await lookupIsbn(ISBN, withKey.fetcher, { googleKey: 'abc' })
    expect(withKey.urls.find((u) => u.includes('googleapis'))).toContain('key=abc')
  })
})
