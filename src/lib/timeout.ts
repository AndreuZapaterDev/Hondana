/** Sin límite, una conexión que se queda muda bloquearía la sincronización y los guardados. */
export function withTimeout(fetcher: typeof fetch, ms = 15_000): typeof fetch {
  return (input, init) => {
    const limit = AbortSignal.timeout(ms)
    const signal = init?.signal ? AbortSignal.any([init.signal, limit]) : limit
    return fetcher(input, { ...init, signal })
  }
}
