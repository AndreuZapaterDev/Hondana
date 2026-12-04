import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useCollection } from '../data/context'
import { findDuplicate, proposedBoard } from '../domain/collection'
import type { Edition, Row, Series, Volume, VolumeStatus } from '../domain/types'
import { Check, Form, now, num, PlacePicker, text, today, useFields } from './fields'
import { Dialog, Field, Segmented } from './ui'

const AT_HOME = (v: Volume) => v.status === 'owned' || v.status === 'lent'

export function VolumeForm(props: { series: Series; edition: Edition; volume?: Volume; number?: number; onClose: () => void }) {
  const { series, edition, volume, number, onClose } = props
  const { store, data, saveWithUndo } = useCollection()
  const mine = data.volumes.filter((v) => v.edition_id === edition.id)
  const [newId] = useState(() => crypto.randomUUID())

  const form = useFields(() => {
    const suggested = number ?? Math.max(0, ...mine.map((v) => v.number ?? 0)) + 1
    const place = volume?.board_id ? volume : proposedBoard(data, series.id)
    // Al tocar un hueco o un pedido, lo normal es que lo acabe de comprar.
    const justBought = !volume || (number !== undefined && !AT_HOME(volume))
    return {
      special: volume ? volume.number === null : false,
      number: (volume?.number ?? suggested).toString(),
      until: '',
      special_label: volume?.special_label ?? '',
      status: (justBought ? 'owned' : volume!.status) as string,
      read: volume?.read ?? false,
      board_id: place.board_id ?? '',
      shelf_row: place.shelf_row as string,
      position: volume?.position?.toString() ?? '',
      isbn: volume?.isbn ?? '',
      purchased_on: volume?.purchased_on ?? '',
      price: volume?.price?.toString() ?? '',
      cover_url: volume?.cover_url ?? '',
      lent_to: volume?.lent_to ?? '',
      lent_on: volume?.lent_on ?? '',
      notes: volume?.notes ?? '',
    }
  })
  const v = form.values
  const step = (delta: number) => form.set('number', String(Math.max(0, Number(v.number || 0) + delta)))

  function build(id: string, n: number | null, base?: Volume): Volume {
    const status = v.status as VolumeStatus
    return {
      id,
      edition_id: edition.id,
      number: n,
      special_label: v.special ? v.special_label.trim() : null,
      isbn: text(v.isbn),
      cover_url: text(v.cover_url),
      status,
      read: v.read,
      purchased_on: text(v.purchased_on),
      price: num(v.price),
      board_id: v.board_id || null,
      shelf_row: v.shelf_row as Row,
      position: num(v.position),
      lent_to: status === 'lent' ? text(v.lent_to) : null,
      lent_on: status === 'lent' ? (text(v.lent_on) ?? today()) : null,
      notes: text(v.notes),
      created_at: base?.created_at ?? now(),
    }
  }

  async function submit() {
    if (v.special) {
      if (!v.special_label.trim()) return 'Escribe qué tomo especial es.'
      await saveWithUndo('volumes', [build(volume?.id ?? newId, null, volume)], 'Tomo guardado')
      return
    }
    const first = num(v.number)
    if (first === null || !Number.isInteger(first) || first < 0) return 'Escribe el número del tomo.'
    const last = volume ? first : (num(v.until) ?? first)
    if (!Number.isInteger(last) || last < first || last - first > 500) return 'El último número no es válido.'

    if (last === first) {
      // Un "lo quiero" o un pedido con ese número se completa; no es un repetido.
      const waiting = volume ? undefined : mine.find((m) => m.number === first && !AT_HOME(m))
      const candidate = build(waiting?.id ?? volume?.id ?? newId, first, waiting ?? volume)
      const duplicate = findDuplicate(data.volumes, candidate)
      if (duplicate) {
        return duplicate.edition_id === edition.id && duplicate.number === first
          ? `Ya tienes registrado el tomo ${first}.`
          : 'Ya tienes un tomo con ese ISBN.'
      }
      await saveWithUndo('volumes', [candidate], `Tomo ${first} guardado`)
      return
    }

    const rows: Volume[] = []
    for (let n = first; n <= last; n++) {
      const same = mine.find((m) => m.number === n)
      if (same && AT_HOME(same)) continue
      // Datos propios de cada tomo: no se copian a todo el rango.
      rows.push({ ...build(same?.id ?? crypto.randomUUID(), n, same), isbn: same?.isbn ?? null, cover_url: same?.cover_url ?? null, position: null })
    }
    if (rows.length === 0) return 'Ya tienes todos esos tomos.'
    await saveWithUndo('volumes', rows, `${rows.length} tomos guardados`)
  }

  return (
    <Dialog title={volume ? 'Editar tomo' : 'Añadir tomo'} onClose={onClose}>
      <p className="mb-3 text-sm text-soft">{series.title}</p>
      <Form
        onDone={onClose}
        deleteLabel="Borrar tomo"
        onDelete={volume && (async () => {
          if (!window.confirm('¿Borrar este tomo?')) return 'Borrado cancelado.'
          await store.remove('volumes', [volume.id])
        })}
        onSubmit={submit}
      >
        {v.special ? (
          <Field label="Qué es"><input className="input" placeholder="Artbook, guía…" {...form.bind('special_label')} /></Field>
        ) : (
          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            <div className="flex flex-col gap-1.5 text-[13px] text-muted">
              <span aria-hidden="true">Tomo</span>
              <div className="flex h-13 items-center rounded-xl border border-line bg-field">
                <button type="button" aria-label="Tomo anterior" onClick={() => step(-1)} className="flex size-12 shrink-0 cursor-pointer items-center justify-center text-text">
                  <Minus aria-hidden="true" size={20} />
                </button>
                <input aria-label="Tomo" type="number" min="0" inputMode="numeric" className="w-full min-w-0 bg-transparent text-center font-title text-xl font-bold text-text" {...form.bind('number')} />
                <button type="button" aria-label="Tomo siguiente" onClick={() => step(1)} className="flex size-12 shrink-0 cursor-pointer items-center justify-center text-text">
                  <Plus aria-hidden="true" size={20} />
                </button>
              </div>
            </div>
            {!volume && (
              <Field label="Hasta el tomo">
                <input className="input h-13" type="number" min="0" inputMode="numeric" placeholder="opcional" {...form.bind('until')} />
              </Field>
            )}
          </div>
        )}
        <Segmented label="Estado" value={v.status} onChange={(s) => form.set('status', s)} options={[['owned', 'Lo tengo'], ['wanted', 'Lo quiero'], ['ordered', 'Pedido'], ['lent', 'Prestado']]} />
        {v.status === 'lent' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prestado a"><input className="input" {...form.bind('lent_to')} /></Field>
            <Field label="Desde"><input className="input" type="date" {...form.bind('lent_on')} /></Field>
          </div>
        )}
        <Check label="Ya lo he leído" checked={v.read} onChange={(read) => form.set('read', read)} />
        <PlacePicker boardId={v.board_id} row={v.shelf_row as Row} onChange={(board, row) => { form.set('board_id', board); form.set('shelf_row', row) }} />
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 text-soft">Más datos</summary>
          <div className="flex flex-col gap-3.5">
            <Check label="Es un tomo especial (sin número)" checked={v.special} onChange={(special) => form.set('special', special)} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Fecha de compra"><input className="input" type="date" {...form.bind('purchased_on')} /></Field>
              <Field label="Precio (€)"><input className="input" type="number" min="0" step="0.01" {...form.bind('price')} /></Field>
              <Field label="ISBN"><input className="input" inputMode="numeric" {...form.bind('isbn')} /></Field>
              <Field label="Posición en la balda"><input className="input" type="number" min="1" {...form.bind('position')} /></Field>
            </div>
            <Field label="Dirección de la portada"><input className="input" type="url" {...form.bind('cover_url')} /></Field>
            <Field label="Notas"><textarea className="input h-20 py-2" {...form.bind('notes')} /></Field>
          </div>
        </details>
      </Form>
    </Dialog>
  )
}
