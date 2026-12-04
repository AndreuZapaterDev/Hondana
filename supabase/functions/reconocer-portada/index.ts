// Función "portada": la clave de Gemini solo existe aquí, en el servidor.
import { recognizeCover } from '../_shared/cover.ts'
import { handle, reply } from '../_shared/http.ts'

/** Una foto de 1024 px en JPEG ocupa mucho menos que esto en base64. */
const MAX_IMAGE = 2_000_000

Deno.serve(
  handle(Deno.env.get('SUPABASE_URL')!, async (body) => {
    const image = body?.image
    if (typeof image !== 'string' || !image || image.length > MAX_IMAGE) return reply({ error: 'Foto no válida' }, 400)
    const series = (Array.isArray(body.series) ? body.series : [])
      .filter((s: unknown): s is string => typeof s === 'string' && s.length <= 200)
      .slice(0, 1000)
    return reply(
      await recognizeCover(image, series, fetch, { key: Deno.env.get('GEMINI_API_KEY'), model: Deno.env.get('GEMINI_MODEL') }),
    )
  }),
)
