import type { Spine } from '../../supabase/functions/_shared/shelf'
import { findSeries, type Proposal, proposeFromCover } from './scan'
import { type Place, planSave } from './scanSave'
import type { Collection, Edition, Series, Volume } from './types'

/** Una línea de la lista que reviso antes de guardar. */
export interface ShelfRow {
  title: string
  number: string
  publisher: string
  checked: boolean
  /** La IA no está segura: se enseña en ámbar. */
  unsure: boolean
}

const asProposal = (row: ShelfRow): Proposal => ({
  isbn: null, title: row.title.trim(), seriesId: null, editionId: null, publisher: row.publisher.trim(),
  format: null, number: Number(row.number), suggested: null, hint: null, coverUrl: null, work: null,
})

const confirmed = (row: ShelfRow) => ({
  title: row.title.trim(), number: Number(row.number), publisher: row.publisher.trim(), status: 'owned' as const, read: false,
})

export const isComplete = (row: ShelfRow) =>
  row.title.trim() !== '' && row.number.trim() !== '' && Number.isInteger(Number(row.number)) && Number(row.number) >= 0

const sameVolume = (a: ShelfRow, b: ShelfRow) =>
  isComplete(a) && isComplete(b) && a.title.trim().toLowerCase() === b.title.trim().toLowerCase() && Number(a.number) === Number(b.number)

/** Cómo está una línea frente a mi colección y al resto de la lista. */
export function rowState(data: Collection, rows: ShelfRow[], index: number) {
  const row = rows[index]
  const owned = isComplete(row) ? planSave(data, asProposal(row), confirmed(row), { board_id: null, shelf_row: 'front' }).duplicate : null
  return {
    owned: owned ?? undefined,
    repeated: rows.slice(0, index).some((other) => sameVolume(other, row)),
    newSeries: row.title.trim() !== '' && !findSeries(data, row.title),
  }
}

export function shelfRows(data: Collection, spines: Spine[]): ShelfRow[] {
  const rows = spines.map((spine): ShelfRow => {
    const proposal = proposeFromCover(data, { ...spine, idioma: null, isbn_si_visible: null })
    return {
      title: proposal.title,
      number: spine.numero_tomo?.toString() ?? '',
      publisher: proposal.publisher,
      checked: false,
      unsure: !proposal.title || spine.numero_tomo === null || Boolean(proposal.doubt?.series || proposal.doubt?.number),
    }
  })
  // Solo sale marcado lo seguro, completo, que no tengo y que no está repetido en la foto.
  return rows.map((row, i) => {
    const state = rowState(data, rows, i)
    return { ...row, checked: !row.unsure && isComplete(row) && !state.owned && !state.repeated }
  })
}

/** Todo lo que hay que escribir para guardar de golpe las líneas marcadas. */
export function planShelf(data: Collection, rows: ShelfRow[], place: Place, now = new Date().toISOString()) {
  let acc = data
  const series: Series[] = []
  const editions: Edition[] = []
  const volumes: Volume[] = []
  const previous: Volume[] = []

  for (const row of rows.filter((r) => r.checked && isComplete(r))) {
    // Cada línea cuenta con las anteriores: así no se duplica una serie nueva ni un tomo.
    const plan = planSave(acc, asProposal(row), confirmed(row), place, now)
    if (plan.duplicate) continue
    if (plan.newSeries) series.push(plan.newSeries)
    if (plan.newEdition) editions.push(plan.newEdition)
    if (plan.previous) previous.push(plan.previous)
    volumes.push(plan.volume)
    acc = {
      ...acc,
      series: plan.newSeries ? [...acc.series, plan.newSeries] : acc.series,
      editions: plan.newEdition ? [...acc.editions, plan.newEdition] : acc.editions,
      volumes: [...acc.volumes.filter((v) => v.id !== plan.volume.id), plan.volume],
    }
  }
  const added = volumes.map((v) => v.id).filter((id) => !previous.some((p) => p.id === id))
  return { series, editions, volumes, previous, added }
}
