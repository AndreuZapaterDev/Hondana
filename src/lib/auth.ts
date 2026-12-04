import type { SupabaseClient } from '@supabase/supabase-js'

export type Credentials = { email: string; password: string }

type AuthResult = Promise<{ data: { session: unknown }; error: { code?: string; message: string } | null }>

/** La parte del acceso de Supabase que usa la interfaz. */
export type AuthClient = {
  onAuthStateChange(callback: (event: string, session: { user: { id: string } } | null) => void): {
    data: { subscription: { unsubscribe(): void } }
  }
  signInWithPassword(credentials: Credentials): AuthResult
  signUp(credentials: Credentials): AuthResult
  signOut(options?: { scope: 'local' }): Promise<unknown>
}

export const asAuthClient = (client: SupabaseClient): AuthClient => client.auth as unknown as AuthClient
