import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import { sample } from './fixtures'
import { renderApp } from './render'

beforeEach(() => localStorage.clear())

const searchBox = () => screen.findByRole('searchbox', { name: 'Buscar título y número' })

async function ask(query: string) {
  const user = userEvent.setup()
  const box = await searchBox()
  await user.clear(box)
  await user.type(box, query)
}

describe('¿lo tengo?', () => {
  test('el campo tiene el foco al abrir', async () => {
    renderApp({ data: sample() })
    expect(await searchBox()).toHaveFocus()
  })

  test('responde con ubicación y huecos mientras escribo', async () => {
    renderApp({ data: sample() })
    await screen.findByText(/29 tomos/)
    await ask('berserk 23')
    expect(await screen.findByText('YA LO TIENES')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Estantería 1 · Balda 2/ })).toBeInTheDocument()
    expect(screen.getByText('Tienes 24 de 42 · faltan 17 · 1 pedido')).toBeInTheDocument()
  })

  test.each([
    ['berserk 17', 'NO LO TIENES'],
    ['berserk 25', 'LO TIENES PEDIDO'],
    ['berserk 9', 'LO TIENES, PRESTADO'],
  ])('%s -> %s', async (query, answer) => {
    renderApp({ data: sample() })
    await screen.findByText(/29 tomos/)
    await ask(query)
    expect(await screen.findByText(answer)).toBeInTheDocument()
  })
})

describe('ficha de serie', () => {
  const open = async () => {
    const app = renderApp({ data: sample(), path: '/serie/ber' })
    await screen.findByRole('heading', { name: 'Berserk' })
    return app
  }

  test('la rejilla dice el estado de cada tomo con texto, no solo color', async () => {
    await open()
    for (const name of ['Tomo 1, lo tengo', 'Tomo 9, prestado', 'Tomo 17, falta', 'Tomo 25, pedido']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
  })

  test('tocar un hueco lo añade, y se puede deshacer', async () => {
    const { remote } = await open()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Tomo 17, falta' }))
    expect(screen.getByRole('spinbutton', { name: 'Tomo' })).toHaveValue(17)
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('button', { name: 'Tomo 17, lo tengo' })).toBeInTheDocument()
    expect(remote.data.volumes.some((v) => v.number === 17)).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(await screen.findByRole('button', { name: 'Tomo 17, falta' })).toBeInTheDocument()
    expect(remote.data.volumes.some((v) => v.number === 17)).toBe(false)
  })

  test('no guarda un tomo repetido', async () => {
    const { remote } = await open()
    const before = remote.data.volumes.length
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Añadir tomo' }))
    const number = screen.getByRole('spinbutton', { name: 'Tomo' })
    await user.clear(number)
    await user.type(number, '3')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes registrado el tomo 3')
    expect(remote.data.volumes).toHaveLength(before)
  })

  test('añade varios tomos de golpe, saltando los que ya están', async () => {
    const { remote } = await open()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Añadir tomo' }))
    const number = screen.getByRole('spinbutton', { name: 'Tomo' })
    await user.clear(number)
    await user.type(number, '26')
    await user.type(screen.getByRole('spinbutton', { name: 'Hasta el tomo' }), '30')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() =>
      expect(remote.data.volumes.filter((v) => v.edition_id === 'ber-max' && v.number! > 26).map((v) => v.number)).toEqual([
        27, 28, 29, 30,
      ]),
    )
    // El 27 ya existía como "lo quiero": se actualiza en lugar de duplicarse.
    expect(remote.data.volumes.filter((v) => v.number === 27)).toHaveLength(1)
    expect(remote.data.volumes.find((v) => v.number === 27)?.status).toBe('owned')
  })

  test('sin conexión avisa y no da el cambio por hecho', async () => {
    const { remote } = await open()
    remote.offline = true
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Tomo 17, falta' }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido guardar')
    expect(screen.getByRole('button', { name: 'Tomo 17, falta' })).toBeInTheDocument()
  })
})

describe('alta de serie y estantería', () => {
  test('crea una serie con su edición', async () => {
    const { remote } = renderApp({ path: '/coleccion' })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Nueva serie' }))
    await user.type(screen.getByLabelText('Título'), 'Monster')
    await user.type(screen.getByLabelText('Editorial'), 'Planeta')
    await user.type(screen.getByLabelText('Tomos publicados en España'), '18')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('heading', { name: 'Monster' })).toBeInTheDocument()
    expect(remote.data.editions[0]).toMatchObject({ publisher: 'Planeta', es_total: 18, series_id: remote.data.series[0].id })
  })

  test('crea una estantería con sus baldas', async () => {
    const { remote } = renderApp({ path: '/estanterias' })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Nueva estantería' }))
    await user.type(screen.getByLabelText('Nombre'), 'Salón')
    const count = screen.getByLabelText('Número de baldas')
    await user.clear(count)
    await user.type(count, '3')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('button', { name: /Balda 3/ })).toBeInTheDocument()
    expect(remote.data.boards.map((b) => b.number)).toEqual([1, 2, 3])
  })

  test('"ver dónde está" resalta el tomo en su balda', async () => {
    renderApp({ data: sample(), path: '/estanterias?tomo=ber-max-23' })
    expect(await screen.findByRole('status')).toHaveTextContent('Berserk 23 está en Estantería 1 · Balda 2')
    expect(screen.getByRole('button', { name: /Balda 2/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
