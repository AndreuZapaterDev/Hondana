// Lo común a las dos funciones del servidor.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

/** Solo con sesión iniciada (los registros están desactivados: la única posible es la mía). */
async function signedIn(request: Request, url: string) {
  const authorization = request.headers.get('authorization')
  const apikey = request.headers.get('apikey')
  if (!authorization || !apikey) return false
  const response = await fetch(`${url}/auth/v1/user`, { headers: { authorization, apikey } })
  await response.body?.cancel()
  return response.ok
}

/** CORS, método, sesión y cuerpo JSON; el resto lo hace cada función. */
export const handle = (supabaseUrl: string, run: (body: any) => Promise<Response>) => async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return reply({ error: 'Método no permitido' }, 405)
  if (!(await signedIn(request, supabaseUrl))) return reply({ error: 'Sin sesión' }, 401)
  return run(await request.json().catch(() => null))
}
