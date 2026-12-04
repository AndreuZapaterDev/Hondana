import { type FormEvent, useState } from 'react'
import type { AuthClient } from '../lib/auth'

type State = { kind: 'idle' | 'sending' | 'confirm' } | { kind: 'error'; message: string }

const MIN_PASSWORD = 8

const ERRORS: Record<string, string> = {
  invalid_credentials: 'El email o la contraseña no son correctos.',
  user_already_exists: 'Ya hay una cuenta con ese email. Pulsa "Ya tengo cuenta".',
  signup_disabled: 'Ahora mismo la app no admite cuentas nuevas.',
  email_not_confirmed: 'Falta confirmar tu correo: abre el enlace que te enviamos.',
  over_request_rate_limit: 'Demasiados intentos seguidos. Espera unos minutos.',
  weak_password: 'Elige una contraseña más larga o menos común.',
  email_address_invalid: 'Ese email no es válido.',
  validation_failed: 'Ese email no es válido.',
}

export function Login({ auth }: { auth: AuthClient }) {
  const [creating, setCreating] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const fail = (message: string) => setState({ kind: 'error', message })

  async function submit(event: FormEvent) {
    event.preventDefault()
    const credentials = { email: email.trim(), password }
    if (!credentials.email || !password) return fail('Escribe tu email y tu contraseña.')
    if (creating && password.length < MIN_PASSWORD) return fail(`La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`)
    setState({ kind: 'sending' })
    const { data, error } = await (creating ? auth.signUp(credentials) : auth.signInWithPassword(credentials))
    if (error) return fail(ERRORS[error.code ?? ''] ?? 'No se ha podido entrar. Revisa tu conexión e inténtalo de nuevo.')
    // Si hay sesión, la app ya ha cambiado de pantalla. Sin ella, Supabase pide confirmar el correo.
    if (!data.session) setState({ kind: 'confirm' })
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-5">
      <h1 className="font-title text-[30px] font-bold tracking-[-0.02em]">Hondana</h1>
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
        <label htmlFor="email" className="text-[13px] text-muted">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-13 rounded-xl border border-line bg-field px-4 text-base outline-accent"
        />
        <label htmlFor="password" className="text-[13px] text-muted">
          Contraseña
        </label>
        <input
          id="password"
          type="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-13 rounded-xl border border-line bg-field px-4 text-base outline-accent"
        />
        <button
          type="submit"
          disabled={state.kind === 'sending'}
          className="h-14 cursor-pointer rounded-2xl bg-accent font-bold text-on-accent disabled:opacity-60"
        >
          {creating ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          setCreating(!creating)
          setState({ kind: 'idle' })
        }}
        className="min-h-11 cursor-pointer text-soft underline"
      >
        {creating ? 'Ya tengo cuenta' : '¿No tienes cuenta? Crea una'}
      </button>
      {state.kind === 'confirm' && (
        <p role="status" className="text-owned">
          Revisa tu correo y abre el enlace para confirmar la cuenta.
        </p>
      )}
      {state.kind === 'error' && (
        <p role="alert" className="text-missing">
          {state.message}
        </p>
      )}
    </main>
  )
}
