import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { withWork } from '../src/domain/enrich'
import { findWork, type Work } from '../supabase/functions/_shared/lookup'
import { series } from './fixtures'
import { renderApp } from './render'
import { emptyCollection } from '../src/domain/types'

beforeEach(() => localStorage.clear())

const COVER = 'https://s4.anilist.co/portada.png'
const work: Work = { anilist_id: 105778, author: 'Tatsuki Fujimoto', jp_total: 24, finished: true, cover_url: COVER }
const only = (...titles: string[]) => ({ ...emptyCollection(), series: titles.map((title) => series({ id: title, title })) })
const wait = () => new Promise((resolve) => setTimeout(resolve, 30))

describe('consulta a AniList', () => {
  const answer = (media: unknown[]) => (async () => new Response(JSON.stringify({ data: { Page: { media } } }))) as typeof fetch
  const media = { id: 1, title: { romaji: 'Chainsaw Man' }, synonyms: [], volumes: 24, status: 'FINISHED', coverImage: { large: COVER }, staff: { nodes: [{ name: { full: 'Tatsuki Fujimoto' } }] } }

  test('trae autor, total, estado y portada si el título coincide', async () => {
    expect(await findWork(answer([media]), 'chainsaw man')).toEqual({ anilist_id: 1, author: 'Tatsuki Fujimoto', jp_total: 24, finished: true, cover_url: COVER })
    expect(await findWork(answer([media]), 'Otra serie')).toBeNull()
  })

  test('avisa si AniList falla, para volver a intentarlo', async () => {
    const limited = (async () => new Response('límite', { status: 429 })) as typeof fetch
    await expect(findWork(limited, 'Chainsaw Man')).rejects.toThrow('429')
  })
})

describe('qué se completa', () => {
  test('rellena lo que está vacío', () => {
    expect(withWork(series({ id: 'a', title: 'Chainsaw Man' }), work)).toMatchObject({
      author: 'Tatsuki Fujimoto', jp_total: 24, publication: 'finished', anilist_id: 105778, cover_url: COVER,
    })
  })

  test('no pisa lo que ya había escrito yo', () => {
    const mine = series({ id: 'a', title: 'Chainsaw Man', author: 'Fujimoto', jp_total: 11, cover_url: 'https://ejemplo.com/mia.jpg' })
    expect(withWork(mine, work)).toMatchObject({ author: 'Fujimoto', jp_total: 11, publication: 'ongoing', cover_url: 'https://ejemplo.com/mia.jpg', anilist_id: 105778 })
  })
})

describe('completar las series', () => {
  function open(titles: string[], find: (title: string) => Promise<Work | null>, path = '/coleccion') {
    const asked: string[] = []
    const app = renderApp({
      data: only(...titles),
      path,
      work: (title) => {
        asked.push(title)
        return find(title)
      },
    })
    return { ...app, asked }
  }

  test('una serie sin datos se completa, entrara como entrara', async () => {
    const app = open(['Chainsaw Man'], async (title) => (title === 'Chainsaw Man' || title === 'Monster' ? work : null))
    await waitFor(() => expect(app.remote.data.series[0]).toMatchObject({ author: 'Tatsuki Fujimoto', cover_url: COVER }))

    // También las que se añaden con la app ya abierta (portada, estantería, a mano…).
    await act(() => app.store.save('series', [series({ id: 'm', title: 'Monster' })]))
    await waitFor(() => expect(app.remote.data.series.find((s) => s.id === 'm')!.anilist_id).toBe(105778))
    expect(app.asked).toEqual(['Chainsaw Man', 'Monster'])
  })

  test('si AniList no la conoce, no se vuelve a preguntar', async () => {
    const app = open(['Guardianes de la noche'], async () => null)
    await waitFor(() => expect(app.asked).toHaveLength(1))
    await act(() => app.store.save('series', [series({ id: 'otra', title: 'Otra' })]))
    await waitFor(() => expect(app.asked).toHaveLength(2))
    await wait()
    expect(app.asked).toEqual(['Guardianes de la noche', 'Otra'])
  })

  test('si falla, se deja para otro momento sin insistir', async () => {
    const app = open(['A', 'B'], async () => Promise.reject(new Error('HTTP 429')))
    await waitFor(() => expect(app.asked).toHaveLength(1))
    await wait()
    expect(app.asked).toHaveLength(1)
    expect(localStorage.getItem('hondana.anilist')).toBeNull()
  })

  test('no revive una serie borrada mientras se consultaba', async () => {
    let finish!: (value: Work) => void
    const app = open(['Chainsaw Man'], () => new Promise<Work>((resolve) => (finish = resolve)))
    await waitFor(() => expect(app.asked).toHaveLength(1))
    await act(() => app.store.remove('series', ['Chainsaw Man']))
    await act(async () => finish(work))
    await wait()
    expect(app.remote.data.series).toEqual([])
  })

  test('si la portada no carga, se ve el bloque con el título', async () => {
    const data = only('Chainsaw Man')
    data.series[0] = { ...data.series[0], cover_url: COVER, anilist_id: 1 }
    const app = renderApp({ data, path: '/coleccion' })
    const img = await waitFor(() => {
      const found = app.container.querySelector(`img[src="${COVER}"]`)
      expect(found).not.toBeNull()
      return found!
    })
    fireEvent.error(img)
    expect(app.container.querySelector(`img[src="${COVER}"]`)).toBeNull()
    expect(screen.getAllByText('Chainsaw Man').length).toBeGreaterThan(1)
  })
})
