import { useEffect, useRef } from 'react'
import { needsWork, withWork } from '../domain/enrich'
import type { Series } from '../domain/types'
import type { Services } from './services'
import type { Store } from './store'

/** Series por las que ya se ha preguntado. Si cambio el título, se vuelve a preguntar. */
const TRIED = 'hondana.anilist'
const key = (series: Series) => `${series.id}|${series.title}`
const tried = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(TRIED) ?? '[]')
  } catch {
    return []
  }
}

/** Tras un fallo no se insiste: AniList bloquea un minuto cuando se pasa el límite. */
const COOL_DOWN_MS = 60_000

/** Completa en segundo plano, de una en una, las series a las que les faltan datos. */
export function useEnrich(store: Store, services: Services, ready: boolean, series: Series[] | undefined) {
  const running = useRef(false)
  const failedAt = useRef(-COOL_DOWN_MS)

  useEffect(() => {
    if (!ready || running.current || performance.now() - failedAt.current < COOL_DOWN_MS) return
    running.current = true
    void (async () => {
      try {
        for (let first = true; ; first = false) {
          const done = tried()
          const next = (await store.read()).series.find((s) => needsWork(s) && !done.includes(key(s)))
          if (!next) break
          // AniList admite unas 30 consultas por minuto.
          if (!first) await new Promise((resolve) => setTimeout(resolve, services.workPause))
          const work = await services.work(next.title)
          if (work) await store.patchSeries(next.id, (current) => withWork(current, work))
          localStorage.setItem(TRIED, JSON.stringify([...tried(), key(next)]))
        }
      } catch {
        // Sin conexión o límite alcanzado: se intentará más tarde o al volver a abrir.
        failedAt.current = performance.now()
      } finally {
        running.current = false
      }
    })()
  }, [store, services, ready, series])
}
