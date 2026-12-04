import Dexie, { type Table } from 'dexie'
import { type Collection, type Series, TABLES, type TableName } from '../domain/types'
import type { Remote } from './remote'

/** Copia local en IndexedDB. Se lee siempre de ella; se escribe primero en el servidor. */
export function createStore(remote: Remote, name = 'hondana') {
  const db = new Dexie(name)
  db.version(1).stores(Object.fromEntries(TABLES.map((t) => [t, 'id'])))
  const table = (t: TableName) => db.table(t) as Table<{ id: string }, string>
  const all = () => TABLES.map(table)

  const replaceLocal = (data: Collection) =>
    db.transaction('rw', all(), async () => {
      for (const t of TABLES) {
        await table(t).clear()
        await table(t).bulkPut(data[t])
      }
    })

  // Imita en local los borrados en cascada de la base de datos.
  async function removeLocal(t: TableName, ids: string[]): Promise<void> {
    const children = async (child: TableName, field: string) =>
      (await db.table(child).filter((r) => ids.includes(r[field])).primaryKeys()) as string[]
    if (t === 'series') await removeLocal('editions', await children('editions', 'series_id'))
    if (t === 'editions') await removeLocal('volumes', await children('volumes', 'edition_id'))
    if (t === 'shelves') await removeLocal('boards', await children('boards', 'shelf_id'))
    if (t === 'boards') {
      await db.table('volumes').filter((v) => ids.includes(v.board_id)).modify({ board_id: null })
    }
    await table(t).bulkDelete(ids)
  }

  // De una en una: una sincronización a medias no debe pisar lo que se acaba de guardar.
  let queue: Promise<unknown> = Promise.resolve()
  function serial<T>(task: () => PromiseLike<T>): Promise<T> {
    const result = queue.then(task)
    queue = result.catch(() => {})
    return result
  }

  return {
    async read(): Promise<Collection> {
      const rows = await db.transaction('r', all(), () => Promise.all(all().map((t) => t.toArray())))
      return Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as unknown as Collection
    },
    sync: () =>
      serial(async () => {
        const data = {} as Record<TableName, unknown>
        // En orden, para no recibir un tomo cuya edición todavía no se ha pedido.
        for (const t of TABLES) data[t] = await remote.fetchAll(t)
        await replaceLocal(data as unknown as Collection)
      }),
    save: <T extends TableName>(t: T, rows: Collection[T]) =>
      serial(async () => {
        if (rows.length === 0) return
        await remote.upsert(t, rows)
        await table(t).bulkPut(rows)
      }),
    remove: (t: TableName, ids: string[]) =>
      serial(async () => {
        if (ids.length === 0) return
        await remote.remove(t, ids)
        await db.transaction('rw', all(), () => removeLocal(t, ids))
      }),
    /** Cambia una serie solo si todavía existe: una consulta lenta no debe revivir algo borrado. */
    patchSeries: (id: string, change: (series: Series) => Series) =>
      serial(async () => {
        const current = (await table('series').get(id)) as Series | undefined
        if (!current) return
        const next = change(current)
        await remote.upsert('series', [next])
        await table('series').put(next)
      }),
    replaceAll: (data: Collection) =>
      serial(async () => {
        await remote.replaceAll(data)
        await replaceLocal(data)
      }),
    clearLocal: () =>
      serial(() => db.transaction('rw', all(), async () => void (await Promise.all(all().map((t) => t.clear()))))),
  }
}

export type Store = ReturnType<typeof createStore>
