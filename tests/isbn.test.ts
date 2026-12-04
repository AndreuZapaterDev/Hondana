import { describe, expect, test } from 'vitest'
import { toIsbn13 } from '../supabase/functions/_shared/isbn'

describe('ISBN', () => {
  test.each([
    ['9788467917031', '9788467917031'],
    ['978-84-679-1703-1', '9788467917031'],
    ['8467917032', '9788467917031'],
    ['080442957X', '9780804429573'],
  ])('%s -> %s', (input, expected) => {
    expect(toIsbn13(input)).toBe(expected)
  })

  test.each(['9788467917032', '8412345678', '8437007000000', '12345', '', 'abc'])(
    'rechaza %s (mal dígito de control o no es un libro)',
    (input) => {
      expect(toIsbn13(input)).toBeNull()
    },
  )
})
