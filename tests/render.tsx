import 'fake-indexeddb/auto'
import { render } from '@testing-library/react'
import { App } from '../src/App'
import { createStore } from '../src/data/store'
import { type Collection, emptyCollection } from '../src/domain/types'
import { fakeAuth } from './fakeAuth'
import { fakeRemote } from './fakeRemote'

let n = 0
const session = { user: { email: 'yo@hondana.local' } }

export function renderApp(options: { data?: Collection; path?: string; auth?: ReturnType<typeof fakeAuth> } = {}) {
  window.history.pushState({}, '', options.path ?? '/')
  const remote = fakeRemote(options.data ?? emptyCollection())
  const store = createStore(remote, `ui-${n++}`)
  const auth = options.auth ?? fakeAuth({ session })
  return { ...render(<App auth={auth.client} store={store} />), remote, store, auth }
}
