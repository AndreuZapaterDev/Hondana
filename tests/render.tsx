import 'fake-indexeddb/auto'
import { render } from '@testing-library/react'
import type { CoverResult } from '../supabase/functions/_shared/cover'
import type { ShelfResult } from '../supabase/functions/_shared/shelf'
import type { Lookup, Work } from '../supabase/functions/_shared/lookup'
import { App } from '../src/App'
import { createStore } from '../src/data/store'
import { type Collection, emptyCollection } from '../src/domain/types'
import { fakeAuth } from './fakeAuth'
import { fakeRemote } from './fakeRemote'

let n = 0
const session = { user: { id: 'id-yo@hondana.local', email: 'yo@hondana.local' } }

type Options = {
  data?: Collection
  path?: string
  auth?: ReturnType<typeof fakeAuth>
  lookup?: (isbn: string) => Promise<Lookup>
  recognize?: (image: Blob, series: string[]) => Promise<CoverResult>
  upload?: (photo: Blob) => Promise<string>
  work?: (title: string) => Promise<Work | null>
  recognizeShelf?: (image: Blob, series: string[]) => Promise<ShelfResult>
}

export function renderApp(options: Options = {}) {
  window.history.pushState({}, '', options.path ?? '/')
  const remote = fakeRemote(options.data ?? emptyCollection())
  const store = createStore(remote, `ui-${n++}`)
  const auth = options.auth ?? fakeAuth({ session })
  const lookup = options.lookup ?? (() => Promise.reject(new Error('sin consulta en esta prueba')))
  // Los servicios que salen del navegador (IA, fotos) se sustituyen; el resto es la app real.
  const photos = new Map<string, Blob>()
  const sizes: number[] = []
  const services = {
    lookup,
    recognize: options.recognize ?? (() => Promise.reject(new Error('sin IA en esta prueba'))),
    recognizeShelf: options.recognizeShelf ?? (() => Promise.reject(new Error('sin IA en esta prueba'))),
    work: options.work ?? (async () => null),
    workPause: 0,
    shrink: async (photo: Blob, side: number) => {
      sizes.push(side)
      return photo
    },
    photos: {
      upload:
        options.upload ??
        (async (photo: Blob) => {
          const ref = `foto:yo/${photos.size}.jpg`
          photos.set(ref, photo)
          return ref
        }),
      load: async (ref: string) => photos.get(ref) ?? null,
      remove: async (ref: string) => void photos.delete(ref),
      clear: async () => photos.clear(),
    },
  }
  return { ...render(<App auth={auth.client} store={store} services={services} />), remote, store, services, auth, photos, sizes }
}
