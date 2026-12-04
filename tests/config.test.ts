import { describe, expect, test } from 'vitest'
import { readSupabaseConfig } from '../src/lib/config'

const origin = 'http://192.168.1.20:5173'

describe('readSupabaseConfig', () => {
  test('completa una dirección relativa con el origen de la página', () => {
    const config = readSupabaseConfig(
      { VITE_SUPABASE_URL: '/supabase', VITE_SUPABASE_PUBLISHABLE_KEY: 'clave' },
      origin,
    )
    expect(config).toEqual({ url: 'http://192.168.1.20:5173/supabase', key: 'clave' })
  })

  test('respeta una dirección completa', () => {
    const config = readSupabaseConfig(
      { VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'clave' },
      origin,
    )
    expect(config?.url).toBe('https://abc.supabase.co')
  })

  test.each([
    {},
    { VITE_SUPABASE_URL: 'https://abc.supabase.co' },
    { VITE_SUPABASE_PUBLISHABLE_KEY: 'clave' },
    { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  ])('devuelve null si falta algún dato: %o', (env) => {
    expect(readSupabaseConfig(env, origin)).toBeNull()
  })
})
