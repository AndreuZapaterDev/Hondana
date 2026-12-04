import type { SupabaseClient } from '@supabase/supabase-js'

/** La parte del acceso de Supabase que usa la interfaz. */
export type AuthClient = {
  onAuthStateChange(callback: (event: string, session: unknown) => void): {
    data: { subscription: { unsubscribe(): void } }
  }
  signInWithOtp(request: {
    email: string
    options: { shouldCreateUser: boolean; emailRedirectTo: string }
  }): Promise<{ error: { code?: string; message: string } | null }>
  signOut(options?: { scope: 'local' }): Promise<unknown>
}

export const asAuthClient = (client: SupabaseClient): AuthClient => client.auth as unknown as AuthClient
