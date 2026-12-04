import { describe, expect, test } from 'vitest'
import {
  editionSummary, findDuplicate, formatRanges, locationLabel, proposedBoard, seriesLocation, shoppingList, totals,
} from '../src/domain/collection'
import { edition, sample, volume } from './fixtures'

const data = sample()
const berserk = () => editionSummary(data.editions[0], data.volumes)

describe('huecos', () => {
  test('cuenta como tenidos los prestados y aparta los pedidos', () => {
    const s = berserk()
    expect(s.owned).toBe(24)
    expect(s.total).toBe(42)
    expect(s.ordered).toEqual([25])
    expect(s.missing).toEqual([17, ...Array.from({ length: 16 }, (_, i) => 27 + i)])
    expect(s.read).toBe(19)
    expect(s.complete).toBe(false)
  })

  test('la rejilla indica el estado de cada número; "lo quiero" es un hueco', () => {
    const state = (n: number) => berserk().cells[n - 1].state
    expect([state(1), state(9), state(17), state(25), state(27)]).toEqual([
      'owned', 'lent', 'missing', 'ordered', 'missing',
    ])
  })

  test('sin total publicado usa el número más alto y lo avisa', () => {
    const s = editionSummary(data.editions[1], data.volumes)
    expect(s).toMatchObject({ total: 3, totalKnown: false, missing: [2], complete: false })
  })

  test('un número mayor que el total amplía la rejilla', () => {
    const s = editionSummary(edition({ id: 'x', series_id: 's', es_total: 2 }), [volume({ edition_id: 'x', number: 4 })])
    expect(s.total).toBe(4)
    expect(s.missing).toEqual([1, 2, 3])
  })

  test('completa solo con total conocido; los especiales no cuentan', () => {
    expect(editionSummary(data.editions[2], data.volumes)).toMatchObject({ complete: true, owned: 2 })
    const unknown = editionSummary(edition({ id: 'y', series_id: 's' }), [volume({ edition_id: 'y', number: 1 })])
    expect(unknown.complete).toBe(false)
  })

  test('una edición vacía sin total no tiene rejilla', () => {
    expect(editionSummary(edition({ id: 'z', series_id: 's' }), [])).toMatchObject({ total: 0, cells: [], missing: [] })
  })
})

test('formatRanges agrupa números seguidos', () => {
  expect(formatRanges([17, 27, 28, 29])).toBe('17, 27–29')
  expect(formatRanges([3, 1, 2, 5, 6])).toBe('1–3, 5–6')
  expect(formatRanges([])).toBe('')
})

describe('repetidos', () => {
  test('detecta un número ya registrado en la misma edición', () => {
    expect(findDuplicate(data.volumes, { id: 'nuevo', edition_id: 'ber-max', number: 3, isbn: null })?.number).toBe(3)
  })

  test('no se considera repetido a sí mismo ni a otra edición', () => {
    expect(findDuplicate(data.volumes, { id: 'ber-max-3', edition_id: 'ber-max', number: 3, isbn: null })).toBeUndefined()
    expect(findDuplicate(data.volumes, { id: 'nuevo', edition_id: 'kai-1', number: 2, isbn: null })).toBeUndefined()
  })

  test('detecta el mismo ISBN aunque esté escrito con guiones', () => {
    const volumes = [volume({ edition_id: 'a', number: 1, isbn: '9788490000000' })]
    expect(findDuplicate(volumes, { id: 'n', edition_id: 'b', number: 7, isbn: '978-84-9000-000-0' })).toBeDefined()
  })

  test('dos especiales sin número no son repetidos', () => {
    expect(findDuplicate(data.volumes, { id: 'n', edition_id: 'pok-1', number: null, isbn: null })).toBeUndefined()
  })
})

describe('ubicación', () => {
  test('nombra estantería y balda, y la fila trasera', () => {
    expect(locationLabel(data, { board_id: 'b2', shelf_row: 'front' })).toBe('Estantería 1 · Balda 2')
    expect(locationLabel(data, { board_id: 'b2', shelf_row: 'back' })).toBe('Estantería 1 · Balda 2 · detrás')
    expect(locationLabel(data, { board_id: null, shelf_row: 'front' })).toBe('Sin ubicar')
  })

  test('propone la balda del último tomo ubicado de la serie', () => {
    expect(proposedBoard(data, 'kai')).toEqual({ board_id: 'b2', shelf_row: 'back' })
    expect(proposedBoard(data, 'pok')).toEqual({ board_id: null, shelf_row: 'front' })
  })
})

describe('resúmenes para las pantallas', () => {
  test('resume dónde está una serie', () => {
    expect(seriesLocation(data, 'ber')).toBe('Estantería 1 · Balda 2')
    expect(seriesLocation(data, 'kai')).toBe('Estantería 1 · Baldas 1–2')
    expect(seriesLocation(data, 'pok')).toBe('Sin ubicar')
  })

  test('la lista para la tienda incluye huecos y pedidos de lo que sigo comprando', () => {
    const copy = sample()
    copy.editions[1].following = false
    expect(shoppingList(copy)).toBe('Berserk (Maximum · Panini): 17, 27–42 · pedido: 25')
    expect(shoppingList(copy, false)).toContain('Kaiju No. 8 (Planeta): 2')
  })

  test('totales de la colección', () => {
    expect(totals(data)).toEqual({ volumes: 29, series: 3, complete: 1, gaps: 18 })
  })
})
