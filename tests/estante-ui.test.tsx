import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import type { ShelfResult, Spine } from '../supabase/functions/_shared/shelf'
import { sample } from './fixtures'
import { renderApp } from './render'

beforeEach(() => localStorage.clear())

const spine = (over: Partial<Spine> = {}): Spine => ({ serie: 'Berserk', numero_tomo: 17, editorial: 'Panini', confianza: 0.95, ...over })
const shelfOf = (...spines: Spine[]) => async (): Promise<ShelfResult> => ({ status: 'ok', spines })

async function shoot(recognizeShelf: () => Promise<ShelfResult>) {
  const app = renderApp({ data: sample(), path: '/escanear', recognizeShelf })
  const user = userEvent.setup()
  await screen.findByRole('button', { name: 'Escribir ISBN' })
  await waitFor(async () => expect((await app.store.read()).series).toHaveLength(3))
  await user.click(screen.getByRole('button', { name: 'Estante' }))
  await user.upload(screen.getByLabelText('Subir foto'), new File(['x'], 'balda.jpg', { type: 'image/jpeg' }))
  return { ...app, user }
}

const review = () => screen.findByRole('dialog', { name: 'Revisa la estantería' })
const rows = (dialog: HTMLElement) => within(dialog).getAllByRole('listitem')

describe('foto de estantería', () => {
  test('envía la foto grande, enseña la lista y no guarda nada sin confirmar', async () => {
    const app = await shoot(shelfOf(spine(), spine({ numero_tomo: 3 }), spine({ numero_tomo: 30, confianza: 0.3 })))
    const dialog = await review()
    const [nuevo, mio, dudoso] = rows(dialog)

    expect(app.sizes).toEqual([2048])
    expect(within(nuevo).getByRole('checkbox')).toBeChecked()
    expect(within(mio).getByRole('checkbox')).not.toBeChecked()
    expect(mio).toHaveTextContent('Ya lo tienes · Estantería 1 · Balda 2')
    expect(within(dudoso).getByRole('checkbox')).not.toBeChecked()
    expect(dudoso).toHaveTextContent('Revisa')
    expect(app.remote.data.volumes).toHaveLength(sample().volumes.length)
  })

  test('corrijo un número, guardo de golpe y puedo deshacerlo todo', async () => {
    const app = await shoot(shelfOf(spine(), spine({ serie: 'Monster', numero_tomo: null, editorial: 'Planeta', confianza: 0.4 })))
    const dialog = await review()
    const monster = rows(dialog)[1]
    await app.user.type(within(monster).getByLabelText('Tomo'), '1')
    await app.user.click(within(monster).getByRole('checkbox'))
    await app.user.click(within(dialog).getByRole('button', { name: 'Guardar 2 tomos' }))

    expect(await screen.findByText('2 tomos añadidos')).toBeInTheDocument()
    const saved = app.remote.data
    expect(saved.volumes).toHaveLength(sample().volumes.length + 2)
    expect(saved.series.map((s) => s.title)).toContain('Monster')

    await app.user.click(screen.getByRole('button', { name: 'Deshacer' }))
    // El contador baja cuando se han deshecho todos los pasos.
    expect(await screen.findByText('0 tomos añadidos')).toBeInTheDocument()
    expect(app.remote.data.volumes).toHaveLength(sample().volumes.length)
    expect(app.remote.data.series).toHaveLength(3)
  })

  test('no deja guardar un tomo marcado sin número', async () => {
    const app = await shoot(shelfOf(spine({ numero_tomo: null })))
    const dialog = await review()
    await app.user.click(within(rows(dialog)[0]).getByRole('checkbox'))
    await app.user.click(within(dialog).getByRole('button', { name: 'Guardar 1 tomo' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Completa la serie y el número')
    expect(app.remote.data.volumes).toHaveLength(sample().volumes.length)
  })

  test.each([
    [{ status: 'ok', spines: [] }, 'No he reconocido ningún lomo'],
    [{ status: 'quota' }, 'cuota gratuita'],
    [{ status: 'no_key' }, 'Falta la clave de Gemini'],
    [{ status: 'bad_key' }, 'rechazado la clave'],
    [{ status: 'failed' }, 'No se ha podido reconocer la estantería'],
  ] as Array<[ShelfResult, string]>)('explica el resultado %o', async (result, text) => {
    await shoot(async () => result)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
