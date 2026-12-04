import type { SupabaseClient } from '@supabase/supabase-js'
import Dexie, { type Table } from 'dexie'

/** Fotos propias: en el almacén privado de Supabase, con copia en el navegador. */
export interface Photos {
  /** Devuelve la referencia que se guarda en el tomo (`foto:...`). */
  upload(photo: Blob): Promise<string>
  load(ref: string): Promise<Blob | null>
  remove(ref: string): Promise<void>
  clear(): Promise<void>
}

export const PHOTO = 'foto:'
const BUCKET = 'portadas'

export function supabasePhotos(client: SupabaseClient): Photos {
  const db = new Dexie('hondana-fotos')
  db.version(1).stores({ photos: '' })
  const cache = db.table('photos') as Table<Blob, string>
  const files = () => client.storage.from(BUCKET)
  const path = (ref: string) => ref.slice(PHOTO.length)

  return {
    async upload(photo) {
      const { data } = await client.auth.getSession()
      if (!data.session) throw new Error('Sin sesión')
      const name = `${data.session.user.id}/${crypto.randomUUID()}.jpg`
      const { error } = await files().upload(name, photo, { contentType: 'image/jpeg' })
      if (error) throw error
      await cache.put(photo, name).catch(() => {})
      return PHOTO + name
    },
    async load(ref) {
      const saved = await cache.get(path(ref))
      if (saved) return saved
      const { data } = await files().download(path(ref))
      if (data) await cache.put(data, path(ref)).catch(() => {})
      return data
    },
    async remove(ref) {
      await cache.delete(path(ref))
      const { error } = await files().remove([path(ref)])
      if (error) throw error
    },
    clear: () => cache.clear(),
  }
}
