import { X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { useCollection } from '../data/context'
import { PHOTO } from '../data/photos'
import type { Series } from '../domain/types'

/** Hoja inferior en el móvil y ventana centrada en pantallas anchas. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/70 wide:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-bar p-5 wide:rounded-3xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={id} className="font-title text-[22px] font-bold">{title}</h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="btn-secondary size-12 shrink-0 px-0">
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-[13px] text-muted">
      {label}
      {children}
    </label>
  )
}

export function Segmented<T extends string>(props: {
  label: string
  value: T
  options: Array<[T, string]>
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={props.label} className="flex shrink-0 rounded-xl border border-line bg-field p-1">
      {props.options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={props.value === value}
          onClick={() => props.onChange(value)}
          className={`min-h-10 flex-1 cursor-pointer rounded-lg px-2.5 text-[13px] ${props.value === value ? 'bg-text font-semibold text-bg' : 'text-soft'}`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 shrink-0 cursor-pointer rounded-full border px-4 text-[13px] ${active ? 'border-text bg-text font-semibold text-bg' : 'border-line text-soft'}`}
    >
      {children}
    </button>
  )
}

/** Dirección temporal para enseñar un archivo que está en memoria. */
export function useObjectUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return setUrl(undefined)
    const created = URL.createObjectURL(blob)
    setUrl(created)
    return () => URL.revokeObjectURL(created)
  }, [blob])
  return url
}

/** Una portada puede ser un enlace o una foto propia del almacén privado. */
function usePhoto(ref: string | null | undefined) {
  const { services } = useCollection()
  const own = ref?.startsWith(PHOTO)
  const [blob, setBlob] = useState<Blob | null>(null)
  useEffect(() => {
    let current = true
    setBlob(null)
    if (own) services.photos.load(ref!).then((found) => current && setBlob(found), () => {})
    return () => {
      current = false
    }
  }, [ref, own, services])
  const local = useObjectUrl(blob)
  return own ? local : (ref ?? undefined)
}

/** Foto de portada o, si no hay, un bloque del color de la serie. */
export function Cover(props: { series: Series; number?: number | null; url?: string | null; className?: string }) {
  const found = usePhoto(props.url ?? (props.number == null ? props.series.cover_url : null))
  /** Un enlace externo puede no cargar (sin conexión): entonces se ve el bloque de color. */
  const [broken, setBroken] = useState<string>()
  const url = found === broken ? undefined : found
  return (
    <div
      aria-hidden="true"
      className={`relative flex aspect-[2/3] flex-col justify-between overflow-hidden rounded-lg p-2 ${props.className ?? ''}`}
      style={{ background: `color-mix(in srgb, ${props.series.color} 55%, var(--color-bg))` }}
    >
      {url ? (
        <img src={url} alt="" loading="lazy" onError={() => setBroken(url)} className="absolute inset-0 size-full object-cover" />
      ) : (
        <>
          <span className="line-clamp-3 font-title text-[10px] font-bold tracking-wider break-words uppercase">{props.series.title}</span>
          <span className="font-title text-xl font-bold">{props.number}</span>
        </>
      )}
    </div>
  )
}

export function Progress({ value, total, complete }: { value: number; total: number; complete: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1 flex-1 overflow-hidden rounded bg-line">
        <div className={`h-1 ${complete ? 'bg-owned' : 'bg-accent'}`} style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
      </div>
      <span className="text-[11px] text-muted">{value}/{total}</span>
    </div>
  )
}
