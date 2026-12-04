import type { Remote } from '../src/data/remote'
import { type Collection, TABLES, type TableName } from '../src/domain/types'

/** Servidor en memoria. No imita los borrados en cascada: eso lo comprueba la copia local. */
export function fakeRemote(initial: Collection) {
  const remote = {
    data: structuredClone(initial),
    offline: false,
  }
  const check = () => {
    if (remote.offline) throw new Error('Failed to fetch')
  }
  const rows = (table: TableName) => remote.data[table] as Array<{ id: string }>
  const api: Remote = {
    async fetchAll(table) {
      check()
      return structuredClone(remote.data[table]) as never
    },
    async upsert(table, incoming) {
      check()
      const ids = new Set(incoming.map((r) => r.id))
      ;(remote.data[table] as unknown) = [...rows(table).filter((r) => !ids.has(r.id)), ...structuredClone(incoming)]
    },
    async remove(table, ids) {
      check()
      ;(remote.data[table] as unknown) = rows(table).filter((r) => !ids.includes(r.id))
    },
    async replaceAll(next) {
      check()
      for (const table of TABLES) (remote.data[table] as unknown) = structuredClone(next[table])
    },
  }
  return Object.assign(remote, api)
}
