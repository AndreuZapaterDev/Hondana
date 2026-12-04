export const ACCENTS = ['#FFB224', '#FF7A59', '#7C9CFF', '#3DD68C']
const ACCENT = 'hondana.acento'
const BACKUP = 'hondana.copia'

export const currentAccent = () => localStorage.getItem(ACCENT) ?? ACCENTS[0]

export function applyAccent(color = currentAccent()) {
  localStorage.setItem(ACCENT, color)
  document.documentElement.style.setProperty('--color-accent', color)
}

export const lastBackup = () => localStorage.getItem(BACKUP)
export const rememberBackup = () => localStorage.setItem(BACKUP, new Date().toISOString())

/** Aviso si hace más de 30 días de la última copia (o del primer tomo, si no hay ninguna). */
export function backupOverdue(firstCreatedAt: string | undefined, now = Date.now()) {
  const since = lastBackup() ?? firstCreatedAt
  return since !== undefined && now - Date.parse(since) > 30 * 24 * 60 * 60 * 1000
}
