export const date = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('es-ES')} ${n === 1 ? one : many}`
