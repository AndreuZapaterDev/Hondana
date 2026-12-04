import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { type Collection, emptyCollection, type TableName } from '../domain/types'
import { useEnrich } from './enrich'
import type { Services } from './services'
import type { Store } from './store'

interface Toast {
  message: string
  undo?: () => Promise<void>
}

function useProvider(store: Store, services: Services, hasSession: boolean) {
  const data = useLiveQuery(() => store.read(), [store])
  const [synced, setSynced] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const sync = useCallback(async () => {
    try {
      await store.sync()
      setSynced(true)
    } catch {
      setSynced(false)
    }
  }, [store])

  // Se sincroniza al abrir, al recuperar la conexión y al volver a la app.
  useEffect(() => {
    void sync()
    const again = () => document.visibilityState === 'visible' && void sync()
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [sync, hasSession])

  useEnrich(store, services, synced, data?.series)

  const notify = useCallback((next: Toast) => {
    clearTimeout(timer.current)
    setToast(next)
    timer.current = setTimeout(() => setToast(null), 7000)
  }, [])

  /** Guarda y ofrece deshacer durante unos segundos. */
  const saveWithUndo = useCallback(
    async <T extends TableName>(table: T, rows: Collection[T], message: string) => {
      const before = (await store.read())[table] as Array<{ id: string }>
      const previous = before.filter((old) => rows.some((r) => r.id === old.id))
      await store.save(table, rows)
      const added = rows.filter((r) => !previous.some((p) => p.id === r.id)).map((r) => r.id)
      notify({
        message,
        undo: async () => {
          await store.remove(table, added)
          await store.save(table, previous as never)
        },
      })
    },
    [store, notify],
  )

  return useMemo(
    () => ({
      data: data ?? emptyCollection(),
      loading: data === undefined,
      synced,
      store,
      services,
      saveWithUndo,
      notify,
      toast,
      dismiss: () => setToast(null),
    }),
    [data, synced, store, services, saveWithUndo, notify, toast],
  )
}

const Context = createContext<ReturnType<typeof useProvider> | null>(null)

export function CollectionProvider(props: { store: Store; services: Services; hasSession: boolean; children: ReactNode }) {
  return <Context.Provider value={useProvider(props.store, props.services, props.hasSession)}>{props.children}</Context.Provider>
}

export const useCollection = () => useContext(Context)!

export const SAVE_ERROR = 'No se ha podido guardar. Para hacer cambios necesitas conexión.'
