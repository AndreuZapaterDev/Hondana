import { describe, expect, test } from 'vitest'
import { boardView } from '../src/domain/shelves'
import { sample } from './fixtures'

const data = sample()

describe('contenido de una balda', () => {
  test('agrupa por serie, en orden de tomo, separando filas', () => {
    const view = boardView(data, data.boards[1], 'front')
    expect(view.groups.map((g) => g.series.title)).toEqual(['Berserk'])
    expect(view.groups[0].volumes.map((v) => v.number).slice(0, 3)).toEqual([1, 2, 3])
    expect(boardView(data, data.boards[1], 'back').groups.map((g) => g.series.title)).toEqual(['Kaiju No. 8'])
  })

  test('un tomo prestado no ocupa sitio', () => {
    expect(boardView(data, data.boards[1], 'front').groups[0].volumes.some((v) => v.number === 9)).toBe(false)
  })

  test('cuenta las dos filas y avisa cuando está casi llena', () => {
    expect(boardView(data, data.boards[1], 'front')).toMatchObject({ count: 24, almostFull: true })
    expect(boardView(data, data.boards[0], 'front')).toMatchObject({ count: 1, almostFull: false })
  })

  test('la posición manual manda sobre el número', () => {
    const copy = sample()
    copy.volumes.find((v) => v.id === 'ber-max-5')!.position = 1
    expect(boardView(copy, copy.boards[1], 'front').groups[0].volumes[0].number).toBe(5)
  })
})
