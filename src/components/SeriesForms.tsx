import { useState } from 'react'
import { useCollection } from '../data/context'
import type { Edition, Series } from '../domain/types'
import { Check, Form, now, num, text, useFields } from './fields'
import { Dialog, Field } from './ui'

const SPINE_COLORS = ['#8A4B4B', '#4A6FA5', '#B5673E', '#7A5BA6', '#4E8A62', '#3F6E8C', '#9A7A3A', '#5C5C70', '#A04848', '#3D7F7A', '#6E6E2E']

const editionFields = (e?: Edition) => () => ({
  publisher: e?.publisher ?? '',
  format: e?.format ?? '',
  es_total: e?.es_total?.toString() ?? '',
  following: e?.following ?? true,
})

type EditionValues = ReturnType<ReturnType<typeof editionFields>>

function EditionInputs({ form }: { form: ReturnType<typeof useFields<EditionValues>> }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Editorial"><input className="input" list="editoriales" {...form.bind('publisher')} /></Field>
        <Field label="Formato"><input className="input" placeholder="Tankōbon…" {...form.bind('format')} /></Field>
      </div>
      <datalist id="editoriales">
        {['Norma', 'Planeta Cómic', 'Ivrea', 'Panini', 'Milky Way', 'ECC', 'Distrito Manga', 'Arechi'].map((p) => <option key={p} value={p} />)}
      </datalist>
      <Field label="Tomos publicados en España">
        <input className="input" type="number" min="0" inputMode="numeric" {...form.bind('es_total')} />
      </Field>
      <Check label="La sigo comprando" checked={form.values.following} onChange={(v) => form.set('following', v)} />
    </>
  )
}

const toEdition = (v: EditionValues, base: Pick<Edition, 'id' | 'series_id' | 'created_at'>): Edition => ({
  ...base,
  publisher: text(v.publisher),
  format: text(v.format),
  es_total: num(v.es_total),
  following: v.following,
})

export function SeriesForm(props: { series?: Series; onClose: () => void; onSaved?: (id: string) => void; onDeleted?: () => void }) {
  const { series, onClose, onSaved, onDeleted } = props
  const { store, data } = useCollection()
  const form = useFields(() => ({
    title: series?.title ?? '',
    original_title: series?.original_title ?? '',
    author: series?.author ?? '',
    publication: series?.publication ?? 'ongoing',
    jp_total: series?.jp_total?.toString() ?? '',
    color: series?.color ?? SPINE_COLORS[data.series.length % SPINE_COLORS.length],
    cover_url: series?.cover_url ?? '',
    notes: series?.notes ?? '',
  }))
  const edition = useFields(editionFields())
  const [id] = useState(() => series?.id ?? crypto.randomUUID())
  const [editionId] = useState(() => crypto.randomUUID())

  return (
    <Dialog title={series ? 'Editar serie' : 'Nueva serie'} onClose={onClose}>
      <Form
        onDone={onClose}
        deleteLabel="Borrar serie"
        onDelete={series && (async () => {
          if (!window.confirm(`¿Borrar "${series.title}" con todas sus ediciones y tomos?`)) return 'Borrado cancelado.'
          await store.remove('series', [series.id])
          onDeleted?.()
        })}
        onSubmit={async () => {
          const v = form.values
          if (!v.title.trim()) return 'Escribe el título.'
          await store.save('series', [{
            id,
            title: v.title.trim(),
            original_title: text(v.original_title),
            author: text(v.author),
            publication: v.publication as Series['publication'],
            jp_total: num(v.jp_total),
            anilist_id: series?.anilist_id ?? null,
            color: v.color,
            cover_url: text(v.cover_url),
            notes: text(v.notes),
            created_at: series?.created_at ?? now(),
          }])
          if (!series) await store.save('editions', [toEdition(edition.values, { id: editionId, series_id: id, created_at: now() })])
          onSaved?.(id)
        }}
      >
        <Field label="Título"><input className="input" autoFocus {...form.bind('title')} /></Field>
        <Field label="Autor"><input className="input" {...form.bind('author')} /></Field>
        {!series && <EditionInputs form={edition} />}
        <div role="group" aria-label="Color de los lomos" className="flex flex-wrap gap-1">
          {SPINE_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Color ${color}`}
              aria-pressed={form.values.color === color}
              onClick={() => form.set('color', color)}
              className={`size-11 cursor-pointer rounded-lg border-2 ${form.values.color === color ? 'border-text' : 'border-transparent'}`}
              style={{ background: color }}
            />
          ))}
        </div>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 text-soft">Más datos</summary>
          <div className="flex flex-col gap-3.5">
            <Field label="Título original"><input className="input" {...form.bind('original_title')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tomos en Japón"><input className="input" type="number" min="0" {...form.bind('jp_total')} /></Field>
              <Field label="Publicación">
                <select className="input" {...form.bind('publication')}>
                  <option value="ongoing">En curso</option>
                  <option value="finished">Terminada</option>
                </select>
              </Field>
            </div>
            <Field label="Dirección de la portada"><input className="input" type="url" {...form.bind('cover_url')} /></Field>
            <Field label="Notas"><textarea className="input h-20 py-2" {...form.bind('notes')} /></Field>
          </div>
        </details>
      </Form>
    </Dialog>
  )
}

export function EditionForm(props: { seriesId: string; edition?: Edition; onClose: () => void; onSaved?: (id: string) => void }) {
  const { seriesId, edition, onClose, onSaved } = props
  const { store } = useCollection()
  const form = useFields(editionFields(edition))
  const [id] = useState(() => edition?.id ?? crypto.randomUUID())
  return (
    <Dialog title={edition ? 'Editar edición' : 'Otra edición'} onClose={onClose}>
      <Form
        onDone={onClose}
        deleteLabel="Borrar edición"
        onDelete={edition && (async () => {
          if (!window.confirm('¿Borrar esta edición y sus tomos?')) return 'Borrado cancelado.'
          await store.remove('editions', [edition.id])
        })}
        onSubmit={async () => {
          await store.save('editions', [toEdition(form.values, { id, series_id: seriesId, created_at: edition?.created_at ?? now() })])
          onSaved?.(id)
        }}
      >
        <EditionInputs form={form} />
      </Form>
    </Dialog>
  )
}
