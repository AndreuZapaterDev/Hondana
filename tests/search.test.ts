import { describe, expect, test } from 'vitest'
import { search } from '../src/domain/search'
import { sample } from './fixtures'

const data = sample()
const first = (q: string) => search(data, q)[0]

describe('¿lo tengo?', () => {
  test('"berserk 23" dice que ya lo tengo', () => {
    expect(first('berserk 23')).toMatchObject({ number: 23, answer: 'owned', series: { id: 'ber' } })
    expect(first('berserk 23').volume?.board_id).toBe('b2')
  })

  test('distingue falta, pedido y prestado', () => {
    expect(first('berserk 17').answer).toBe('missing')
    expect(first('berserk 25').answer).toBe('ordered')
    expect(first('berserk 27').answer).toBe('missing')
    expect(first('berserk 9').answer).toBe('lent')
  })

  test('ignora mayúsculas, tildes, signos y orden de las palabras', () => {
    expect(first('  POKEMON  2 ').answer).toBe('owned')
    expect(first('no 8 kaiju 1')).toMatchObject({ number: 1, series: { id: 'kai' } })
  })

  test('acepta "tomo", "#" y "nº" delante del número', () => {
    for (const q of ['berserk tomo 3', 'berserk #3', 'berserk nº 3']) expect(first(q).number).toBe(3)
  })

  test('un número que forma parte del título no se toma por tomo', () => {
    expect(first('kaiju no 8')).toMatchObject({ number: null, answer: null, series: { id: 'kai' } })
  })

  test('sin número devuelve la serie; sin coincidencias, nada', () => {
    expect(first('bers')).toMatchObject({ number: null, answer: null })
    expect(search(data, 'naruto 1')).toEqual([])
    expect(search(data, '   ')).toEqual([])
  })
})
