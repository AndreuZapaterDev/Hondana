import type { AuthClient, Credentials } from '../src/lib/auth'

type Session = { user: { id: string; email: string } } | null
type Failure = { code?: string; message: string }

/** Doble en memoria del cliente de acceso de Supabase. */
export function fakeAuth(options: { session?: Session; error?: Failure; confirmEmail?: boolean } = {}) {
  let session: Session = options.session ?? null
  let listener: (event: string, session: Session) => void = () => {}
  const sent: Array<{ kind: 'entrar' | 'crear' } & Credentials> = []

  const enter = (email: string) => {
    session = { user: { id: `id-${email}`, email } }
    listener('SIGNED_IN', session)
  }

  const client: AuthClient = {
    onAuthStateChange(callback) {
      listener = callback
      queueMicrotask(() => callback('INITIAL_SESSION', session))
      return { data: { subscription: { unsubscribe() {} } } }
    },
    async signInWithPassword(credentials) {
      sent.push({ kind: 'entrar', ...credentials })
      if (!options.error) enter(credentials.email)
      return { data: { session }, error: options.error ?? null }
    },
    async signUp(credentials) {
      sent.push({ kind: 'crear', ...credentials })
      if (!options.error && !options.confirmEmail) enter(credentials.email)
      return { data: { session }, error: options.error ?? null }
    },
    async signOut() {
      session = null
      listener('SIGNED_OUT', null)
      return { error: null }
    },
  }

  /** La sesión caduca sin que yo pulse "Cerrar sesión". */
  const expire = () => {
    session = null
    listener('SIGNED_OUT', null)
  }

  return { client, sent, expire }
}
