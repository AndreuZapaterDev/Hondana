// Función "buscar ISBN": el móvil nunca habla directamente con las fuentes externas.
import { handle, reply } from '../_shared/http.ts'
import { toIsbn13 } from '../_shared/isbn.ts'
import { lookupIsbn } from '../_shared/lookup.ts'

Deno.serve(
  handle(Deno.env.get('SUPABASE_URL')!, async (body) => {
    const isbn = typeof body?.isbn === 'string' ? toIsbn13(body.isbn) : null
    if (!isbn) return reply({ error: 'ISBN no válido' }, 400)
    return reply(await lookupIsbn(isbn, fetch, { googleKey: Deno.env.get('GOOGLE_BOOKS_API_KEY') }))
  }),
)
