import type { SupabaseClient } from '@supabase/supabase-js'
import { type Collection, TABLES, type TableName } from '../domain/types'

export interface Remote {
  fetchAll<T extends TableName>(table: T): Promise<Collection[T]>
  upsert<T extends TableName>(table: T, rows: Collection[T]): Promise<void>
  remove(table: TableName, ids: string[]): Promise<void>
  replaceAll(data: Collection): Promise<void>
}

const PAGE = 1000

export function supabaseRemote(client: SupabaseClient): Remote {
  // Sin sesión no se pide nada: la copia local no debe sustituirse por una respuesta vacía.
  async function requireSession() {
    const { data } = await client.auth.getSession()
    if (!data.session) throw new Error('Sin sesión')
  }
  const ok = ({ error }: { error: { message: string } | null }) => {
    if (error) throw new Error(error.message)
  }
  return {
    async fetchAll(table) {
      await requireSession()
      const rows: Array<Record<string, unknown>> = []
      for (let from = 0; ; from += PAGE) {
        const response = await client.from(table).select('*').order('id').range(from, from + PAGE - 1)
        ok(response)
        const page = response.data as Array<Record<string, unknown>>
        rows.push(...page)
        if (page.length < PAGE) break
      }
      return rows.map(({ user_id: _, ...row }) => row) as never
    },
    async upsert(table, rows) {
      await requireSession()
      for (let i = 0; i < rows.length; i += PAGE) ok(await client.from(table).upsert(rows.slice(i, i + PAGE) as never))
    },
    async remove(table, ids) {
      await requireSession()
      for (let i = 0; i < ids.length; i += 100) ok(await client.from(table).delete().in('id', ids.slice(i, i + 100)))
    },
    async replaceAll(data) {
      await requireSession()
      // Una sola transacción en la base de datos: o se importa todo o no cambia nada.
      ok(await client.rpc('import_collection', { payload: Object.fromEntries(TABLES.map((t) => [t, data[t]])) }))
    },
  }
}
