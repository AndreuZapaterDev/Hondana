import { describe, expect, test } from 'vitest'
import { planShelf, rowState, shelfRows } from '../src/domain/shelf'
import { planSave } from '../src/domain/scanSave'
import { parseShelf, recognizeShelf, type Spine } from '../supabase/functions/_shared/shelf'
import { sample } from './fixtures'

const spine = (over: Partial<Spine> = {}): Spine => ({ serie: 'Berserk', numero_tomo: 17, editorial: 'Panini', confianza: 0.95, ...over })
const answer = (value: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }))
const place = { board_id: 'b1', shelf_row: 'front' as const }

describe('respuesta de la IA sobre una estantería', () => {
  test('acepta una lista válida y abrevia la editorial', () => {
    expect(parseShelf(JSON.stringify({ tomos: [spine({ editorial: 'Panini Comics España' }), spine({ serie: null, numero_tomo: null, editorial: null, confianza: 0.2 })] }))).toEqual([
      spine(),
      { serie: null, numero_tomo: null, editorial: null, confianza: 0.2 },
    ])
    expect(parseShelf('{"tomos":[]}')).toEqual([])
  })

  test.each([
    'no es json',
    '{}',
    '{"tomos":"Berserk"}',
    JSON.stringify({ tomos: [{ serie: 'Berserk' }] }),
    JSON.stringify({ tomos: [spine({ numero_tomo: 1.5 })] }),
    JSON.stringify({ tomos: [spine({ confianza: 7 })] }),
    JSON.stringify({ tomos: [null] }),
  ])('rechaza %s', (text) => {
    expect(parseShelf(text)).toBeNull()
  })

  test('sin clave no llama a nadie', async () => {
    const fetcher = () => Promise.reject(new Error('no debería llamar'))
    expect(await recognizeShelf('abc', [], fetcher as never, {})).toEqual({ status: 'no_key' })
  })

  test('reintenta una vez si el formato no cumple y avisa si se agota la cuota', async () => {
    let calls = 0
    const retry = async () => answer(++calls === 1 ? { otra: 'cosa' } : { tomos: [spine()] })
    expect(await recognizeShelf('abc', ['Berserk'], retry as never, { key: 'k' })).toEqual({ status: 'ok', spines: [spine()] })
    expect(calls).toBe(2)

    const full = async () => new Response('límite', { status: 429 })
    expect(await recognizeShelf('abc', [], full as never, { key: 'k' })).toEqual({ status: 'quota' })
  })
})

describe('lista para revisar', () => {
  test('marca solo lo seguro que no tengo', () => {
    const data = sample()
    const rows = shelfRows(data, [
      spine({ serie: 'berserk', numero_tomo: 17 }), // me falta
      spine({ numero_tomo: 3 }), // ya lo tengo
      spine({ numero_tomo: 30, confianza: 0.4 }), // dudoso
      spine({ numero_tomo: null }), // sin número
      spine({ serie: null, numero_tomo: 2 }), // sin serie
      spine({ numero_tomo: 17 }), // repetido en la foto
    ])
    expect(rows.map((r) => r.checked)).toEqual([true, false, false, false, false, false])
    expect(rows.map((r) => r.unsure)).toEqual([false, false, true, true, true, false])
    expect(rows[0].title).toBe('Berserk')
    expect(rows[3].number).toBe('')
    expect(rowState(data, rows, 1).owned?.number).toBe(3)
    expect(rowState(data, rows, 5).repeated).toBe(true)
    expect(rowState(data, rows, 0)).toMatchObject({ owned: undefined, repeated: false, newSeries: false })
  })

  test('guarda de golpe sin duplicar la serie nueva ni los tomos repetidos', () => {
    const data = sample()
    const row = (title: string, number: string, publisher = 'Norma') => ({ title, number, publisher, checked: true, unsure: false })
    const plan = planShelf(data, [row('Monster', '1'), row('monster', '2'), row('Monster', '2'), row('Berserk', '17', 'Panini'), row('Berserk', '3', 'Panini')], place, 'ahora')

    expect(plan.series.map((s) => s.title)).toEqual(['Monster'])
    expect(plan.editions).toHaveLength(1)
    expect(plan.volumes.map((v) => v.number)).toEqual([1, 2, 17])
    expect(plan.volumes.every((v) => v.board_id === 'b1' && v.status === 'owned')).toBe(true)
    expect(plan.previous).toEqual([])
    expect(plan.added).toHaveLength(3)
  })

  test('un pedido pasa a tenerlo y se puede deshacer', () => {
    const plan = planShelf(sample(), [{ title: 'Berserk', number: '25', publisher: 'Panini', checked: true, unsure: false }], place, 'ahora')
    expect(plan.volumes[0]).toMatchObject({ id: 'ber-max-25', status: 'owned' })
    expect(plan.previous).toMatchObject([{ id: 'ber-max-25', status: 'ordered' }])
    expect(plan.added).toEqual([])
  })

  test('no pierde el ISBN que ya tenía un tomo pedido', () => {
    const data = sample()
    data.volumes.find((v) => v.id === 'ber-max-25')!.isbn = '9788467917031'
    const proposal = { isbn: null, title: 'Berserk', seriesId: null, editionId: null, publisher: 'Panini', format: null, number: 25, suggested: null, hint: null, coverUrl: null, work: null }
    const plan = planSave(data, proposal, { title: 'Berserk', number: 25, publisher: 'Panini', status: 'owned', read: false }, place)
    expect(plan.volume.isbn).toBe('9788467917031')
  })
})
