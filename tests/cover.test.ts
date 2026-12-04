import { describe, expect, test } from 'vitest'
import { parseCover, recognizeCover } from '../supabase/functions/_shared/cover'

const good = { serie: 'Chainsaw Man', numero_tomo: 10, editorial: 'NORMA EDITORIAL', idioma: 'es', isbn_si_visible: null, confianza: 0.9 }
const gemini = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }))

function fake(...replies: Array<Response | Error>) {
  const calls: Array<{ url: string; headers: Record<string, string>; body: any }> = []
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) })
    const reply = replies.shift() ?? replies[0]
    if (reply instanceof Error) throw reply
    return reply
  }) as unknown as typeof fetch
  return { fetcher, calls }
}

const ask = (fetcher: typeof fetch, key: string | undefined = 'clave') => recognizeCover('AAAA', ['Berserk', 'Chainsaw Man'], fetcher, { key })

describe('validar la respuesta de la IA', () => {
  test('acepta el formato pedido y abrevia la editorial', () => {
    expect(parseCover(JSON.stringify(good))).toEqual({ ...good, editorial: 'Norma' })
  })

  test('admite campos que no ha podido leer', () => {
    const empty = { serie: null, numero_tomo: null, editorial: null, idioma: null, isbn_si_visible: null, confianza: 0 }
    expect(parseCover(JSON.stringify(empty))).toEqual(empty)
  })

  test('solo conserva el ISBN si su dígito de control cuadra', () => {
    expect(parseCover(JSON.stringify({ ...good, isbn_si_visible: '978-84-679-1703-1' }))?.isbn_si_visible).toBe('9788467917031')
    expect(parseCover(JSON.stringify({ ...good, isbn_si_visible: '9788467917032' }))?.isbn_si_visible).toBeNull()
  })

  test.each([
    ['no es JSON', 'Es Chainsaw Man'],
    ['falta un campo', JSON.stringify({ ...good, confianza: undefined })],
    ['número con decimales', JSON.stringify({ ...good, numero_tomo: 10.5 })],
    ['número negativo', JSON.stringify({ ...good, numero_tomo: -1 })],
    ['número como texto', JSON.stringify({ ...good, numero_tomo: '10' })],
    ['confianza fuera de 0..1', JSON.stringify({ ...good, confianza: 90 })],
    ['una lista', JSON.stringify([good])],
  ])('rechaza: %s', (_, text) => {
    expect(parseCover(text)).toBeNull()
  })
})

describe('pedir el reconocimiento', () => {
  test('envía la foto y mis series, con la clave en la cabecera y no en la dirección', async () => {
    const { fetcher, calls } = fake(gemini(JSON.stringify(good)))
    expect(await ask(fetcher)).toEqual({ status: 'ok', cover: { ...good, editorial: 'Norma' } })
    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
    expect(calls[0].headers['x-goog-api-key']).toBe('clave')
    const [image, text] = calls[0].body.contents[0].parts
    expect(image).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } })
    expect(text.text).toContain('Chainsaw Man')
    expect(calls[0].body.generationConfig.responseFormat.text.mimeType).toBe('APPLICATION_JSON')
  })

  test('sin clave no llama a nadie', async () => {
    const { fetcher, calls } = fake()
    expect(await recognizeCover('AAAA', [], fetcher, { key: '' })).toEqual({ status: 'no_key' })
    expect(calls).toHaveLength(0)
  })

  test('si la respuesta no cumple el formato, reintenta una vez', async () => {
    const { fetcher, calls } = fake(gemini('ni idea'), gemini(JSON.stringify(good)))
    expect((await ask(fetcher)).status).toBe('ok')
    expect(calls).toHaveLength(2)
  })

  test('y si vuelve a fallar, se rinde', async () => {
    const { fetcher, calls } = fake(gemini('ni idea'), new Response(JSON.stringify({ promptFeedback: { blockReason: 'OTHER' } })), gemini(JSON.stringify(good)))
    expect(await ask(fetcher)).toEqual({ status: 'failed' })
    expect(calls).toHaveLength(2)
  })

  test.each([
    [429, '{}', 'quota'],
    [400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}', 'bad_key'],
    [403, '{}', 'bad_key'],
  ])('un error %i no se reintenta', async (status, body, expected) => {
    const { fetcher, calls } = fake(new Response(body, { status }))
    expect(await ask(fetcher)).toEqual({ status: expected })
    expect(calls).toHaveLength(1)
  })

  test('un error del servicio o de red se reintenta y acaba en fallo', async () => {
    const { fetcher, calls } = fake(new Response('', { status: 503 }), new Error('sin red'))
    expect(await ask(fetcher)).toEqual({ status: 'failed' })
    expect(calls).toHaveLength(2)
  })
})
