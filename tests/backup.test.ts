import { describe, expect, test } from 'vitest'
import { fromCsv, fromJson, toCsv, toJson } from '../src/domain/backup'
import { sample } from './fixtures'

const tricky = () => {
  const data = sample()
  data.series[0].notes = 'Con "comillas", comas; y\nsalto de línea'
  data.volumes[0].price = 8.95
  data.volumes[0].purchased_on = '2025-03-12'
  return data
}

describe('copia de seguridad', () => {
  test('JSON: exportar e importar no pierde nada', () => {
    expect(fromJson(toJson(tricky()))).toEqual(tricky())
  })

  test('CSV: exportar e importar no pierde nada', () => {
    expect(fromCsv(toCsv(tricky()))).toEqual(tricky())
  })

  test('CSV: acepta la marca BOM y saltos de Windows de una hoja de cálculo', () => {
    const csv = '\uFEFF' + toCsv(sample()).replace(/^\uFEFF/, '').replace(/\r?\n/g, '\r\n')
    expect(fromCsv(csv)).toEqual(sample())
  })

  test.each([
    ['esto no es json', /no es una copia/i],
    ['{"app":"otra"}', /no es una copia/i],
    [JSON.stringify({ app: 'hondana', version: 99 }), /versión/i],
  ])('rechaza %s', (text, message) => {
    expect(() => fromJson(text)).toThrow(message)
  })

  test('rechaza datos incompletos o con referencias rotas antes de tocar nada', () => {
    const noTitle = sample()
    ;(noTitle.series[0] as { title: unknown }).title = null
    expect(() => fromJson(toJson(noTitle))).toThrow(/title/)

    const orphan = sample()
    orphan.volumes[0].edition_id = 'no-existe'
    expect(() => fromJson(toJson(orphan))).toThrow(/edition_id/)

    const badStatus = sample()
    ;(badStatus.volumes[0] as { status: string }).status = 'regalado'
    expect(() => fromJson(toJson(badStatus))).toThrow(/status/)
  })

  test('rechaza un CSV que no es de Hondana', () => {
    expect(() => fromCsv('a,b\n1,2')).toThrow(/no es una copia/i)
  })
})
