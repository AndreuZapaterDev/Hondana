import { describe, expect, test } from 'vitest'
import { withTimeout } from '../src/lib/timeout'

/** Una red que nunca contesta, pero respeta la cancelación como fetch. */
const silent: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))

describe('tiempo límite de las peticiones', () => {
  test('una petición que no contesta acaba fallando', async () => {
    await expect(withTimeout(silent, 20)('https://x')).rejects.toThrow()
  })

  test('respeta además la cancelación del que llama', async () => {
    const controller = new AbortController()
    const request = withTimeout(silent, 10_000)('https://x', { signal: controller.signal })
    controller.abort(new Error('cancelado'))
    await expect(request).rejects.toThrow('cancelado')
  })

  test('el límite puede depender de la dirección', async () => {
    const limit = (url: string) => (url.includes('lenta') ? 10_000 : 20)
    await expect(withTimeout(silent, limit)('https://x/rapida')).rejects.toThrow()
    const slow = withTimeout(silent, limit)('https://x/lenta').then(() => 'resuelta', () => 'rechazada')
    const wait = new Promise((ok) => setTimeout(() => ok('sigue esperando'), 80))
    expect(await Promise.race([slow, wait])).toBe('sigue esperando')
  })

  test('una respuesta normal pasa sin cambios', async () => {
    const response = new Response('ok')
    expect(await withTimeout(async () => response, 20)('https://x')).toBe(response)
  })
})
