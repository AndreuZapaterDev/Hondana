export interface SupabaseEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

/** Devuelve null si falta configuración. Una URL relativa cuelga del origen de la página. */
export function readSupabaseConfig(env: SupabaseEnv, origin: string) {
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  return { url: url.startsWith('/') ? origin + url : url, key }
}
