import { type Collection, emptyCollection, TABLES, type TableName } from './types'

const VERSION = 1

type Kind = 'text' | 'int' | 'number' | 'bool' | readonly string[]
/** [tipo, obligatorio] */
type Field = [Kind, boolean]

const req = (kind: Kind): Field => [kind, true]
const opt = (kind: Kind): Field => [kind, false]
const base = { id: req('text'), created_at: req('text') }

const SCHEMA: Record<TableName, Record<string, Field>> = {
  series: {
    ...base, title: req('text'), original_title: opt('text'), author: opt('text'), jp_total: opt('int'),
    publication: req(['ongoing', 'finished']), anilist_id: opt('int'), cover_url: opt('text'),
    notes: opt('text'), color: req('text'),
  },
  editions: {
    ...base, series_id: req('text'), publisher: opt('text'), format: opt('text'), es_total: opt('int'),
    following: req('bool'),
  },
  shelves: { ...base, name: req('text'), kind: req(['shelf', 'box']) },
  boards: { ...base, shelf_id: req('text'), number: req('int'), double_row: req('bool'), capacity: opt('int') },
  volumes: {
    ...base, edition_id: req('text'), number: opt('int'), special_label: opt('text'), isbn: opt('text'),
    cover_url: opt('text'), status: req(['owned', 'wanted', 'ordered', 'lent']), read: req('bool'),
    purchased_on: opt('text'), price: opt('number'), board_id: opt('text'), shelf_row: req(['front', 'back']),
    position: opt('int'), lent_to: opt('text'), lent_on: opt('text'), notes: opt('text'),
  },
}

const REFERENCES: Array<[TableName, string, TableName]> = [
  ['editions', 'series_id', 'series'],
  ['boards', 'shelf_id', 'shelves'],
  ['volumes', 'edition_id', 'editions'],
  ['volumes', 'board_id', 'boards'],
]

type Raw = Record<string, unknown>

function validValue(kind: Kind, value: unknown) {
  if (Array.isArray(kind)) return kind.includes(value as string)
  if (kind === 'int') return Number.isInteger(value)
  if (kind === 'number') return Number.isFinite(value)
  if (kind === 'bool') return typeof value === 'boolean'
  return typeof value === 'string' && value !== ''
}

/** Comprueba todo antes de importar, para no dejar la colección a medias. */
function validate(input: unknown): Collection {
  const result = emptyCollection()
  const ids = {} as Record<TableName, Set<unknown>>
  for (const table of TABLES) {
    const rows = (input as Raw)[table]
    if (!Array.isArray(rows)) throw new Error(`La copia está incompleta: falta "${table}".`)
    const clean = rows.map((row: Raw, i) => {
      const out: Raw = {}
      for (const [name, [kind, required]] of Object.entries(SCHEMA[table])) {
        const value = row?.[name] ?? null
        if (value === null ? required : !validValue(kind, value)) {
          throw new Error(`Dato no válido en ${table}, fila ${i + 1}: "${name}".`)
        }
        out[name] = value
      }
      return out
    })
    ids[table] = new Set(clean.map((r) => r.id))
    if (ids[table].size !== clean.length) throw new Error(`Hay identificadores repetidos en ${table}.`)
    ;(result[table] as unknown) = clean
  }
  for (const [table, field, target] of REFERENCES) {
    for (const row of result[table] as unknown as Raw[]) {
      if (row[field] !== null && !ids[target].has(row[field])) {
        throw new Error(`Referencia rota en ${table}: "${field}".`)
      }
    }
  }
  const numbers = result.volumes.filter((v) => v.number !== null).map((v) => `${v.edition_id}#${v.number}`)
  if (new Set(numbers).size !== numbers.length) throw new Error('Hay tomos repetidos en una misma edición.')
  return result
}

const NOT_A_BACKUP = 'Este archivo no es una copia de Hondana.'

export const toJson = (data: Collection) =>
  JSON.stringify({ app: 'hondana', version: VERSION, exported_at: new Date().toISOString(), ...data }, null, 1)

export function fromJson(text: string): Collection {
  let parsed: Raw
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error(NOT_A_BACKUP)
  }
  if (parsed?.app !== 'hondana') throw new Error(NOT_A_BACKUP)
  if (parsed.version !== VERSION) throw new Error('La versión de esta copia no es compatible.')
  return validate(parsed)
}

// Un único CSV con todas las tablas: la columna "tabla" dice qué es cada fila.
const COLUMNS = ['tabla', ...new Set(TABLES.flatMap((t) => Object.keys(SCHEMA[t])))]

const quote = (value: unknown) => (value === null || value === undefined ? '' : `"${String(value).replaceAll('"', '""')}"`)

export function toCsv(data: Collection) {
  const lines = TABLES.flatMap((table) =>
    (data[table] as unknown as Raw[]).map((row) =>
      COLUMNS.map((column) => quote(column === 'tabla' ? table : row[column])).join(','),
    ),
  )
  // La marca BOM hace que las hojas de cálculo lean bien las tildes.
  return '\uFEFF' + [COLUMNS.join(','), ...lines].join('\n') + '\n'
}

function parseRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') value += c
      else if (text[i + 1] === '"') value += text[++i]
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(value)
      value = ''
    } else if (c === '\n') {
      row.push(value)
      rows.push(row)
      row = []
      value = ''
    } else if (c !== '\r') value += c
  }
  if (value !== '' || row.length) rows.push([...row, value])
  return rows.filter((r) => r.some((v) => v !== ''))
}

function typed(kind: Kind, text: string) {
  if (text === '') return null
  if (kind === 'int' || kind === 'number') return Number(text)
  if (kind === 'bool') {
    const lower = text.toLowerCase()
    return lower === 'true' ? true : lower === 'false' ? false : text
  }
  return text
}

export function fromCsv(text: string): Collection {
  const [header, ...rows] = parseRows(text.replace(/^\uFEFF/, ''))
  if (header?.[0] !== 'tabla' || COLUMNS.some((c) => !header.includes(c))) throw new Error(NOT_A_BACKUP)
  const data = emptyCollection() as unknown as Record<string, Raw[]>
  for (const cells of rows) {
    const table = cells[0] as TableName
    if (!TABLES.includes(table)) throw new Error(NOT_A_BACKUP)
    data[table].push(
      Object.fromEntries(
        Object.entries(SCHEMA[table]).map(([name, [kind]]) => [name, typed(kind, cells[header.indexOf(name)] ?? '')]),
      ),
    )
  }
  return validate(data)
}
