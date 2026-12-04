import { describe, expect, test } from 'vitest'
import { findByIsbn, propose, proposeFromCover } from '../src/domain/scan'
import type { CoverRead } from '../supabase/functions/_shared/cover'
import type { Lookup } from '../supabase/functions/_shared/lookup'
import { sample, volume } from './fixtures'

const lookup = (over: Partial<Lookup>): Lookup => ({
  isbn: '9788467917031', found: true, unavailable: false, title: 'x', series: 'Berserk', number: 17,
  format: 'Maximum', publisher: 'Panini', cover_url: null, work: null, ...over,
})

describe('repetidos por ISBN', () => {
  test('lo encuentra aunque se guardara con guiones o como ISBN-10', () => {
    const data = sample()
    data.volumes[0].isbn = '84-679-1703-2'
    expect(findByIsbn(data, '9788467917031')?.id).toBe(data.volumes[0].id)
    expect(findByIsbn(data, '9788418271434')).toBeUndefined()
  })
})

describe('propuesta tras escanear', () => {
  const data = sample()

  test('encaja en mi serie y en la edición de la misma editorial', () => {
    expect(propose(data, lookup({}))).toMatchObject({ title: 'Berserk', seriesId: 'ber', editionId: 'ber-max', publisher: 'Panini', number: 17 })
  })

  test('reconoce la serie sin importar mayúsculas, espacios ni signos', () => {
    const copy = sample()
    copy.series.push({ ...copy.series[0], id: 'spy', title: 'Spy x Family' })
    expect(propose(copy, lookup({ series: 'SPY×FAMILY', publisher: 'Ivrea' }))).toMatchObject({ seriesId: 'spy', title: 'Spy x Family', editionId: null })
  })

  test('otra editorial significa otra edición', () => {
    expect(propose(data, lookup({ publisher: 'Planeta Cómic', format: null }))).toMatchObject({ seriesId: 'ber', editionId: null })
  })

  test('un título que acaba en número no se confunde con el tomo', () => {
    expect(propose(data, lookup({ title: 'Kaiju No. 8', series: 'Kaiju No.', number: 8, publisher: null, format: null }))).toMatchObject({
      seriesId: 'kai', number: null,
    })
  })

  test('sin respuesta de las fuentes deja los campos vacíos', () => {
    expect(propose(data, null)).toMatchObject({ title: '', seriesId: null, number: null, publisher: '' })
    expect(propose(data, lookup({ found: false, series: null, number: null, publisher: null }))).toMatchObject({ title: '', number: null })
  })

  test('una serie nueva conserva el nombre encontrado', () => {
    expect(propose(data, lookup({ series: 'Death Note', publisher: 'Norma', format: null, number: 1 }))).toMatchObject({
      title: 'Death Note', seriesId: null, editionId: null, publisher: 'Norma', number: 1,
    })
  })

  test('si no se lee el número, propone el siguiente y lo explica', () => {
    const copy = sample()
    copy.volumes.push(volume({ edition_id: 'kai-1', number: 2 }))
    expect(propose(copy, lookup({ series: 'Kaiju No. 8', publisher: 'Planeta Cómic', format: null, number: null }))).toMatchObject({
      editionId: 'kai-1', number: null, suggested: 4, hint: 'Tienes del 1 al 3: este sería el siguiente.',
    })
  })
})

const read = (over: Partial<CoverRead> = {}): CoverRead => ({
  serie: 'berserk', numero_tomo: 23, editorial: 'Panini', idioma: 'es', isbn_si_visible: null, confianza: 0.95, ...over,
})

describe('propuesta a partir de la portada', () => {
  // Del 1 al 9 de una serie, como en la captura de confirmación.
  const nine = () => {
    const data = sample()
    data.volumes = data.volumes.filter((v) => v.edition_id !== 'ber-max' || v.number! <= 9)
    return data
  }

  test('con confianza alta no marca nada', () => {
    expect(proposeFromCover(nine(), read({ numero_tomo: 10 }))).toMatchObject({
      title: 'Berserk', seriesId: 'ber', editionId: 'ber-max', number: 10, doubt: { series: false, number: false }, hint: null,
    })
  })

  test('con confianza baja marca el número y explica qué esperaba', () => {
    expect(proposeFromCover(nine(), read({ numero_tomo: 10, confianza: 0.5 }))).toMatchObject({
      doubt: { series: false, number: true }, hint: 'Tienes del 1 al 9: este sería el siguiente.',
    })
    expect(proposeFromCover(nine(), read({ numero_tomo: 13, confianza: 0.5 })).hint).toBe('Tienes del 1 al 9: comprueba el número en el lomo.')
  })

  test('una serie que no tengo y poco clara también se marca', () => {
    expect(proposeFromCover(nine(), read({ serie: 'Dandadan', confianza: 0.4 })).doubt).toEqual({ series: true, number: true })
    expect(proposeFromCover(nine(), read({ serie: 'Dandadan' })).doubt).toEqual({ series: false, number: false })
  })

  test('sin número propone el siguiente y lo marca', () => {
    expect(proposeFromCover(nine(), read({ numero_tomo: null }))).toMatchObject({ number: null, suggested: 10, doubt: { number: true } })
  })

  test('sin serie reconocida marca la serie', () => {
    expect(proposeFromCover(nine(), read({ serie: null, confianza: 0 }))).toMatchObject({ title: '', doubt: { series: true, number: false } })
  })

  test('manda el ISBN escaneado antes; si no había, el que se lea en la portada', () => {
    expect(proposeFromCover(nine(), read({ isbn_si_visible: '9788467917031' })).isbn).toBe('9788467917031')
    expect(proposeFromCover(nine(), read({ isbn_si_visible: '9788467917031' }), '9788467909449').isbn).toBe('9788467909449')
  })

  test('avisa si parece una edición en otro idioma', () => {
    expect(proposeFromCover(nine(), read({ idioma: 'ja' })).notice).toBe('Parece una edición en otro idioma (ja). Revisa la editorial.')
    expect(proposeFromCover(nine(), read()).notice).toBeNull()
  })
})
