import type { AuthClient } from '../src/lib/auth'

type Session = { user: { email: string } } | null

/** Doble en memoria del cliente de acceso de Supabase. */
export function fakeAuth(options: { session?: Session; signInError?: { code?: string; message: string } } = {}) {
  let session: Session = options.session ?? null
  let listener: (event: string, session: Session) => void = () => {}
  const sent: Array<{ email: string; options: unknown }> = []

  const client: AuthClient = {
    onAuthStateChange(callback) {
      listener = callback
      queueMicrotask(() => callback('INITIAL_SESSION', session))
      return { data: { subscription: { unsubscribe() {} } } }
    },
    async signInWithOtp(request) {
      sent.push(request)
      return { error: options.signInError ?? null }
    },
    async signOut() {
      session = null
      listener('SIGNED_OUT', null)
      return { error: null }
    },
  }

  return { client, sent }
}
