import type { SupabaseClient } from '@supabase/supabase-js'
import type { CoverResult } from '../../supabase/functions/_shared/cover'
import { findWork, type Lookup, type Work } from '../../supabase/functions/_shared/lookup'
import type { ShelfResult } from '../../supabase/functions/_shared/shelf'
import { shrinkImage } from '../lib/image'
import { type Photos, supabasePhotos } from './photos'

/** Todo lo que necesita servidor o APIs del navegador, para poder sustituirlo en las pruebas. */
export interface Services {
  lookup(isbn: string): Promise<Lookup>
  recognize(image: Blob, series: string[]): Promise<CoverResult>
  recognizeShelf(image: Blob, series: string[]): Promise<ShelfResult>
  /** Datos de la obra en AniList. Va directo desde el navegador: no necesita clave. */
  work(title: string): Promise<Work | null>
  /** Espera entre dos consultas seguidas, para no pasar su límite. */
  workPause: number
  shrink(photo: Blob, side: number): Promise<Blob>
  photos: Photos
}

async function base64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export function supabaseServices(client: SupabaseClient): Services {
  async function call(name: string, body: object) {
    const { data, error } = await client.functions.invoke(name, { body })
    if (error) throw error
    return data
  }
  return {
    async lookup(isbn) {
      const data = await call('buscar-isbn', { isbn })
      if (typeof data?.found !== 'boolean') throw new Error('Respuesta inesperada')
      return data as Lookup
    },
    async recognize(image, series) {
      const data = await call('reconocer-portada', { image: await base64(image), series })
      if (typeof data?.status !== 'string') throw new Error('Respuesta inesperada')
      return data as CoverResult
    },
    async recognizeShelf(image, series) {
      const data = await call('reconocer-estanteria', { image: await base64(image), series })
      if (typeof data?.status !== 'string') throw new Error('Respuesta inesperada')
      return data as ShelfResult
    },
    work: (title) => findWork((...args) => fetch(...args), title),
    workPause: 2500,
    shrink: shrinkImage,
    photos: supabasePhotos(client),
  }
}
