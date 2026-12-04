// Llamada a Gemini con una foto y una respuesta con formato fijo. Solo se ejecuta en el servidor (y en las pruebas).

export type GeminiFailure = { status: 'quota' | 'no_key' | 'bad_key' | 'failed' }

export interface GeminiOptions {
  key?: string
  model?: string
}

/** Modelo rápido y estable con plan gratuito. Se puede cambiar con GEMINI_MODEL. */
const MODEL = 'gemini-3.5-flash-lite'

export async function askGemini<T>(
  request: { image: string; prompt: string; schema: object; parse: (text: string) => T | null; timeoutMs: number },
  fetcher: typeof fetch,
  options: GeminiOptions,
): Promise<{ status: 'ok'; value: T } | GeminiFailure> {
  if (!options.key) return { status: 'no_key' }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${options.model || MODEL}:generateContent`
  const body = JSON.stringify({
    contents: [{ parts: [{ inlineData: { mimeType: 'image/jpeg', data: request.image } }, { text: request.prompt }] }],
    generationConfig: { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: request.schema } } },
  })

  // Un intento y un reintento.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetcher(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': options.key },
        body,
        signal: AbortSignal.timeout(request.timeoutMs),
      })
      if (!response.ok) {
        const detail = await response.text()
        console.error('Gemini', response.status, detail.slice(0, 500))
        if (response.status === 429) return { status: 'quota' }
        if (response.status === 401 || response.status === 403 || detail.includes('API_KEY_INVALID')) return { status: 'bad_key' }
        continue
      }
      const data = await response.json()
      const parts: Array<{ text?: string; thought?: boolean }> = data.candidates?.[0]?.content?.parts ?? []
      const value = request.parse(parts.filter((p) => !p.thought).map((p) => p.text ?? '').join(''))
      if (value !== null) return { status: 'ok', value }
    } catch (error) {
      console.error('Gemini', error)
    }
  }
  return { status: 'failed' }
}
