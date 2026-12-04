import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import type { CoverRead, CoverResult } from '../supabase/functions/_shared/cover'
import type { Lookup } from '../supabase/functions/_shared/lookup'
import { sample } from './fixtures'
import { renderApp } from './render'

beforeEach(() => localStorage.clear())

const ISBN = '9788467917031'
const found = (over: Partial<Lookup> = {}): Lookup => ({
  isbn: ISBN, found: true, unavailable: false, title: 'Berserk 17', series: 'Berserk', number: 17, format: 'Maximum',
  publisher: 'Panini', cover_url: 'https://example.com/portada.jpg', work: null, ...over,
})

async function open(
  options: {
    data?: ReturnType<typeof sample>
    lookup?: (isbn: string) => Promise<Lookup>
    recognize?: (image: Blob, series: string[]) => Promise<CoverResult>
    upload?: (photo: Blob) => Promise<string>
  } = {},
) {
  const asked: string[] = []
  const answer = options.lookup ?? (async () => found())
  const app = renderApp({
    data: options.data ?? sample(),
    path: '/escanear',
    recognize: options.recognize,
    upload: options.upload,
    lookup: (isbn) => {
      asked.push(isbn)
      return answer(isbn)
    },
  })
  // Espera a que la copia local tenga los datos antes de empezar.
  await screen.findByRole('button', { name: 'Escribir ISBN' })
  await waitFor(async () => expect((await app.store.read()).series.length).toBeGreaterThanOrEqual(options.data?.series.length ?? 1))
  return { ...app, asked, user: userEvent.setup() }
}

async function type(user: ReturnType<typeof userEvent.setup>, isbn: string) {
  await user.click(screen.getByRole('button', { name: 'Escribir ISBN' }))
  await user.type(screen.getByLabelText('ISBN'), isbn)
  await user.click(screen.getByRole('button', { name: 'Buscar' }))
}

const save = () => screen.getByRole('button', { name: 'Guardar y escanear otro' })

describe('escanear', () => {
  test('un ISBN que ya tengo avisa al momento, sin consultar fuera', async () => {
    const data = sample()
    data.volumes.find((v) => v.id === 'ber-max-23')!.isbn = ISBN
    const { user, asked } = await open({ data })
    await type(user, ISBN)

    expect(await screen.findByText('YA LO TIENES')).toBeInTheDocument()
    expect(screen.getByText('Estantería 1 · Balda 2')).toBeInTheDocument()
    expect(asked).toEqual([])
  })

  test('un tomo nuevo se confirma antes de guardar y queda con su ISBN', async () => {
    const { user, remote } = await open()
    const before = remote.data.volumes.length
    await type(user, ISBN)

    expect(await screen.findByRole('dialog', { name: '¿Es este tomo?' })).toBeInTheDocument()
    expect(screen.getByLabelText('Serie')).toHaveValue('Berserk')
    expect(screen.getByRole('spinbutton', { name: 'Tomo' })).toHaveValue(17)
    expect(screen.getByText('En tu colección')).toBeInTheDocument()
    expect(remote.data.volumes).toHaveLength(before)

    await user.click(save())
    expect(await screen.findByText('1 tomo añadido')).toBeInTheDocument()
    expect(screen.getByText('Panini · recién añadido')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Terminar' })).toHaveAttribute('href', '/')
    expect(remote.data.volumes.find((v) => v.number === 17)).toMatchObject({
      edition_id: 'ber-max', isbn: ISBN, status: 'owned', cover_url: 'https://example.com/portada.jpg',
    })

    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(remote.data.volumes).toHaveLength(before))
    expect(screen.getByText('0 tomos añadidos')).toBeInTheDocument()
  })

  test('enseña la portada encontrada aunque la serie sea nueva', async () => {
    const { user } = await open({ lookup: async () => found({ series: 'Death Note', number: 1 }) })
    await type(user, ISBN)
    expect(await screen.findByRole('img', { name: 'Portada encontrada' })).toHaveAttribute('src', 'https://example.com/portada.jpg')
  })

  test('una serie nueva crea serie, edición y tomo, y deshacer lo quita todo', async () => {
    const work = { anilist_id: 1, author: 'Tsugumi Ooba', jp_total: 12, finished: true }
    const { user, remote } = await open({ lookup: async () => found({ title: 'Death Note 1', series: 'Death Note', number: 1, format: null, publisher: 'Norma', work }) })
    await type(user, ISBN)
    await user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))

    await screen.findByText('1 tomo añadido')
    const series = remote.data.series.find((s) => s.title === 'Death Note')!
    expect(series).toMatchObject({ author: 'Tsugumi Ooba', jp_total: 12, publication: 'finished', anilist_id: 1 })
    expect(remote.data.editions.find((e) => e.series_id === series.id)?.publisher).toBe('Norma')

    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(remote.data.series.some((s) => s.title === 'Death Note')).toBe(false))
  })

  test('reconoce un tomo que tengo sin ISBN y se lo puede añadir', async () => {
    const { user, remote } = await open({ lookup: async () => found({ title: 'Berserk 3', number: 3 }) })
    const before = remote.data.volumes.length
    await type(user, ISBN)

    expect(await screen.findByText('YA LO TIENES')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar este ISBN en el tomo' }))
    await waitFor(() => expect(remote.data.volumes.find((v) => v.id === 'ber-max-3')?.isbn).toBe(ISBN))
    expect(remote.data.volumes).toHaveLength(before)
  })

  test('si corrijo el número a uno que ya tengo, no lo duplica', async () => {
    const { user, remote } = await open()
    const before = remote.data.volumes.length
    await type(user, ISBN)
    const number = await screen.findByRole('spinbutton', { name: 'Tomo' })
    await user.clear(number)
    await user.type(number, '5')
    await user.click(save())

    expect(await screen.findByText('YA LO TIENES')).toBeInTheDocument()
    expect(remote.data.volumes).toHaveLength(before)
  })

  test('un pedido que llega pasa a "lo tengo" sin duplicarse', async () => {
    const { user, remote } = await open({ lookup: async () => found({ title: 'Berserk 25', number: 25 }) })
    await type(user, ISBN)
    await user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))

    await screen.findByText('1 tomo añadido')
    expect(remote.data.volumes.filter((v) => v.number === 25)).toEqual([expect.objectContaining({ status: 'owned', isbn: ISBN })])
  })

  test('sin respuesta de las fuentes deja rellenar a mano', async () => {
    const { user, remote } = await open({ lookup: async () => Promise.reject(new Error('sin red')) })
    await type(user, ISBN)

    expect(await screen.findByText(/No se ha podido consultar/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Serie'), 'Pokémon')
    await user.type(screen.getByRole('spinbutton', { name: 'Tomo' }), '3')
    await user.click(save())
    await screen.findByText('1 tomo añadido')
    expect(remote.data.volumes.find((v) => v.edition_id === 'pok-1' && v.number === 3)?.isbn).toBe(ISBN)
  })

  test('no guarda sin serie ni número', async () => {
    const { user, remote } = await open({ lookup: async () => found({ found: false, series: null, title: null, number: null }) })
    const before = remote.data.volumes.length
    await type(user, ISBN)
    await user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe la serie')
    expect(remote.data.volumes).toHaveLength(before)
  })

  test('guarda en la balda elegida y la recuerda', async () => {
    const first = await open()
    await first.user.click(screen.getByRole('button', { name: /Guardando en Sin ubicar/ }))
    const place = screen.getByLabelText('Ubicación')
    await waitFor(() => expect(place.querySelector('option[value="b1"]')).not.toBeNull())
    await first.user.selectOptions(place, 'b1')
    await first.user.click(screen.getByRole('button', { name: 'Listo' }))
    expect(screen.getByRole('button', { name: /Guardando en Estantería 1 · Balda 1/ })).toBeInTheDocument()

    await type(first.user, ISBN)
    await first.user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))
    await screen.findByText('1 tomo añadido')
    expect(first.remote.data.volumes.find((v) => v.number === 17)?.board_id).toBe('b1')
    expect(localStorage.getItem('hondana.guardando')).toContain('b1')
  })

  test('rechaza un código que no es un ISBN', async () => {
    const { user, asked } = await open()
    await type(user, '1234567890123')
    expect(await screen.findByRole('alert')).toHaveTextContent('no es un ISBN válido')
    expect(asked).toEqual([])
  })
})

const seen = (over: Partial<CoverRead> = {}): CoverResult => ({
  status: 'ok',
  cover: { serie: 'Berserk', numero_tomo: 17, editorial: 'Panini', idioma: 'es', isbn_si_visible: null, confianza: 0.95, ...over },
})
const file = () => new File(['x'], 'portada.jpg', { type: 'image/jpeg' })

async function coverMode(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Portada' }))
}
async function snap(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText('Subir foto'), file())
}

describe('reconocer la portada', () => {
  test('envía la foto reducida y mis series, y no guarda nada sin confirmar', async () => {
    const sent: string[][] = []
    const { user, remote, sizes, photos } = await open({
      recognize: async (_image, series) => {
        sent.push(series)
        return seen()
      },
    })
    const before = remote.data.volumes.length
    await coverMode(user)
    await snap(user)

    expect(await screen.findByRole('dialog', { name: '¿Es este tomo?' })).toBeInTheDocument()
    expect(screen.getByText(/Foto de la portada · analizada en/)).toBeInTheDocument()
    expect(screen.getByLabelText('Serie')).toHaveValue('Berserk')
    expect(screen.getByRole('spinbutton', { name: 'Tomo' })).toHaveValue(17)
    expect(screen.queryByText(/Revisa el/)).not.toBeInTheDocument()
    expect(sent[0]).toContain('Berserk')
    expect(sizes).toEqual([1024])
    expect(remote.data.volumes).toHaveLength(before)
    expect(photos.size).toBe(0)
  })

  test('al guardar sube una miniatura, y deshacer quita el tomo y la foto', async () => {
    const { user, remote, sizes, photos } = await open({ recognize: async () => seen() })
    const before = remote.data.volumes.length
    await coverMode(user)
    await snap(user)
    await user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))

    await screen.findByText('1 tomo añadido')
    expect(sizes).toEqual([1024, 400])
    expect(remote.data.volumes.find((v) => v.number === 17)?.cover_url).toBe('foto:yo/0.jpg')
    // La ráfaga sigue en el mismo modo.
    expect(screen.getByRole('button', { name: 'Portada' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Modo ráfaga')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(remote.data.volumes).toHaveLength(before))
    expect(photos.size).toBe(0)
  })

  test('si la foto no se puede subir, el tomo se guarda igual', async () => {
    const { user, remote } = await open({ recognize: async () => seen(), upload: async () => Promise.reject(new Error('lleno')) })
    await coverMode(user)
    await snap(user)
    await user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))
    await screen.findByText('1 tomo añadido')
    expect(remote.data.volumes.find((v) => v.number === 17)?.cover_url).toBeNull()
  })

  test('con poca confianza marca el número en ámbar', async () => {
    const { user } = await open({ recognize: async () => seen({ confianza: 0.4 }) })
    await coverMode(user)
    await snap(user)
    expect(await screen.findByText('Revisa el número')).toBeInTheDocument()
    expect(screen.getByText(/comprueba el número en el lomo/i)).toBeInTheDocument()
  })

  test('avisa en la ficha si ya lo tengo, y deja corregir el número con un toque', async () => {
    const { user, remote } = await open({ recognize: async () => seen({ numero_tomo: 16 }) })
    await coverMode(user)
    await snap(user)
    expect(await screen.findByText('Ya tienes el tomo 16')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tomo siguiente' }))
    expect(screen.queryByText(/Ya tienes el tomo/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar y escanear otro' }))
    await screen.findByText('1 tomo añadido')
    expect(remote.data.volumes.some((v) => v.edition_id === 'ber-max' && v.number === 17)).toBe(true)
  })

  test('si la IA lee un ISBN que ya tengo, avisa en verde', async () => {
    const data = sample()
    data.volumes.find((v) => v.id === 'ber-max-23')!.isbn = ISBN
    const { user } = await open({ data, recognize: async () => seen({ isbn_si_visible: ISBN }) })
    await coverMode(user)
    await snap(user)
    expect(await screen.findByText('YA LO TIENES')).toBeInTheDocument()
  })

  test('un ISBN desconocido pasa a la portada y queda asociado al guardar', async () => {
    const { user, remote } = await open({
      lookup: async () => found({ found: false, series: null, title: null, number: null }),
      recognize: async () => seen(),
    })
    await type(user, ISBN)
    await user.click(await screen.findByRole('button', { name: 'Hacer foto a la portada' }))
    expect(screen.getByText(`Se guardará con el ISBN ${ISBN}`)).toBeInTheDocument()
    await snap(user)
    await user.click(await screen.findByRole('button', { name: 'Guardar y escanear otro' }))
    await screen.findByText('1 tomo añadido')
    expect(remote.data.volumes.find((v) => v.number === 17)).toMatchObject({ isbn: ISBN, cover_url: 'foto:yo/0.jpg' })
    expect(screen.queryByText(/Se guardará con el ISBN/)).not.toBeInTheDocument()
  })

  test('volver al modo ISBN olvida el código pendiente', async () => {
    const { user } = await open({ lookup: async () => found({ found: false, series: null, title: null, number: null }) })
    await type(user, ISBN)
    await user.click(await screen.findByRole('button', { name: 'Hacer foto a la portada' }))
    await user.click(screen.getByRole('button', { name: 'ISBN' }))
    expect(screen.queryByText(/Se guardará con el ISBN/)).not.toBeInTheDocument()
  })

  test.each([
    ['quota', /Se ha agotado la cuota gratuita/],
    ['no_key', /Falta la clave de Gemini/],
    ['bad_key', /ha rechazado la clave/],
    ['failed', /No se ha podido reconocer la portada/],
  ] as const)('fallo %s: se explica y se rellena a mano', async (status, message) => {
    const { user } = await open({ recognize: async () => ({ status }) })
    await coverMode(user)
    await snap(user)
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByLabelText('Serie')).toHaveValue('')
  })

  test('sin conexión también deja rellenar a mano', async () => {
    const { user } = await open({ recognize: async () => Promise.reject(new Error('sin red')) })
    await coverMode(user)
    await snap(user)
    expect(await screen.findByText(/No se ha podido reconocer la portada/)).toBeInTheDocument()
  })

  test('descartar la ficha vuelve a la cámara sin guardar', async () => {
    const { user, remote } = await open({ recognize: async () => seen() })
    const before = remote.data.volumes.length
    await coverMode(user)
    await snap(user)
    await user.click(await screen.findByRole('button', { name: 'No es este, repetir foto' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(remote.data.volumes).toHaveLength(before)
  })

  test('cancelar mientras analiza ignora la respuesta que llega después', async () => {
    let answer!: (result: CoverResult) => void
    const { user } = await open({ recognize: () => new Promise((resolve) => (answer = resolve)) })
    await coverMode(user)
    await snap(user)
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    answer(seen())
    await new Promise((ok) => setTimeout(ok, 20))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
