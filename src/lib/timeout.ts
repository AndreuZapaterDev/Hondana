/** Sin límite, una conexión que se queda muda bloquearía la sincronización y los guardados. */
export function withTimeout(fetcher: typeof fetch, ms: number | ((url: string) => number) = 15_000): typeof fetch {
  return (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    const limit = AbortSignal.timeout(typeof ms === 'number' ? ms : ms(url))
    const signal = init?.signal ? AbortSignal.any([init.signal, limit]) : limit
    return fetcher(input, { ...init, signal })
  }
}
