import { type FormEvent, type ReactNode, useState } from 'react'
import { SAVE_ERROR, useCollection } from '../data/context'
import { boardsOf } from '../domain/shelves'
import type { Row } from '../domain/types'
import { Field, Segmented } from './ui'

export const text = (value: string) => value.trim() || null
export const num = (value: string) => (value.trim() === '' ? null : Number(value))
export const now = () => new Date().toISOString()
export const today = () => new Date().toLocaleDateString('sv-SE')

/** Estado de un formulario cuyos campos son texto o casillas. */
export function useFields<T extends Record<string, string | boolean>>(initial: () => T) {
  const [values, setValues] = useState(initial)
  const set = <K extends keyof T>(key: K, value: T[K]) => setValues((v) => ({ ...v, [key]: value }))
  const bind = (key: keyof T) => ({
    value: values[key] as string,
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as T[keyof T]),
  })
  return { values, set, bind }
}

/** Botones de guardar y borrar. onSubmit devuelve un texto si hay algo que corregir. */
export function Form(props: {
  onSubmit: () => Promise<string | void>
  onDelete?: () => Promise<string | void>
  onDone: () => void
  deleteLabel?: string
  children: ReactNode
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<string | void>) {
    setBusy(true)
    setError('')
    try {
      const problem = await action()
      if (problem) setError(problem)
      else props.onDone()
    } catch {
      setError(SAVE_ERROR)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void run(props.onSubmit)
      }}
    >
      {props.children}
      {error && <p role="alert" className="text-sm text-missing">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary">Guardar</button>
      {props.onDelete && (
        <button type="button" disabled={busy} className="btn-secondary text-missing" onClick={() => void run(props.onDelete!)}>
          {props.deleteLabel ?? 'Borrar'}
        </button>
      )}
    </form>
  )
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-text">
      {label}
      <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Elegir balda y, si la balda tiene doble fila, delante o detrás. */
export function PlacePicker(props: { boardId: string; row: Row; onChange: (boardId: string, row: Row) => void }) {
  const { data } = useCollection()
  const board = data.boards.find((b) => b.id === props.boardId)
  return (
    <>
      <Field label="Ubicación">
        <select className="input" value={props.boardId} onChange={(e) => props.onChange(e.target.value, 'front')}>
          <option value="">Sin ubicar</option>
          {data.shelves.map((shelf) => (
            <optgroup key={shelf.id} label={shelf.name}>
              {boardsOf(data, shelf.id).map((b) => <option key={b.id} value={b.id}>{shelf.name} · Balda {b.number}</option>)}
            </optgroup>
          ))}
        </select>
      </Field>
      {board?.double_row && (
        <Segmented label="Fila" value={props.row} options={[['front', 'Delante'], ['back', 'Detrás']]} onChange={(row) => props.onChange(props.boardId, row)} />
      )}
    </>
  )
}
