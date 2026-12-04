// @vitest-environment node
import { describe, expect, test } from 'vitest'
import config from '../vite.config.ts'

const keys = Object.keys((config as { server: { proxy: Record<string, unknown> } }).server.proxy)
// La misma regla que usa Vite: las claves con ^ son expresiones, el resto prefijos.
const proxied = (path: string) => keys.some((k) => (k.startsWith('^') ? new RegExp(k).test(path) : path.startsWith(k)))

describe('proxy de desarrollo', () => {
  test.each(['/supabase/auth/v1/otp', '/supabase/rest/v1/series', '/supabase/functions/v1/buscar-isbn', '/supabase/storage/v1/object/x'])(
    'reenvía %s a Supabase',
    (path) => expect(proxied(path)).toBe(true),
  )

  test('no se queda con el código fuente que la app importa de supabase/', () => {
    expect(proxied('/supabase/functions/_shared/isbn.ts')).toBe(false)
  })
})
