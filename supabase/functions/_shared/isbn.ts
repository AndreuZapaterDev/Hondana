// Código compartido entre la app y las funciones del servidor.

function check13(first12: string) {
  const sum = [...first12].reduce((total, d, i) => total + Number(d) * (i % 2 ? 3 : 1), 0)
  return String((10 - (sum % 10)) % 10)
}

/** Devuelve el ISBN-13 o null si no es un ISBN válido (otros códigos de barras no valen). */
export function toIsbn13(input: string): string | null {
  const code = input.replace(/[\s-]/g, '').toUpperCase()
  if (/^97[89]\d{10}$/.test(code)) return check13(code.slice(0, 12)) === code[12] ? code : null
  if (!/^\d{9}[\dX]$/.test(code)) return null
  const sum = [...code].reduce((total, d, i) => total + (d === 'X' ? 10 : Number(d)) * (10 - i), 0)
  if (sum % 11 !== 0) return null
  const first12 = '978' + code.slice(0, 9)
  return first12 + check13(first12)
}
