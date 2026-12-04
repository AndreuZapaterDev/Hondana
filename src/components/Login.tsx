import { type FormEvent, useState } from 'react'
import type { AuthClient } from '../lib/auth'

type State = { kind: 'idle' | 'sending' | 'sent' } | { kind: 'error'; message: string }

function errorMessage(code?: string) {
  if (code === 'otp_disabled' || code === 'signup_disabled') return 'Ese email no tiene acceso a esta app.'
  if (code === 'over_email_send_rate_limit') return 'Has pedido varios enlaces seguidos. Espera unos minutos.'
  return 'No se ha podido enviar el enlace. Revisa tu conexión e inténtalo de nuevo.'
}

export function Login({ auth }: { auth: AuthClient }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setState({ kind: 'sending' })
    const { error } = await auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    setState(error ? { kind: 'error', message: errorMessage(error.code) } : { kind: 'sent' })
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-5">
      <h1 className="font-title text-[30px] font-bold tracking-[-0.02em]">Hondana</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor="email" className="text-[13px] text-muted">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-13 rounded-xl border border-line bg-field px-4 text-base outline-accent"
        />
        <button
          type="submit"
          disabled={state.kind === 'sending'}
          className="h-14 cursor-pointer rounded-2xl bg-accent font-bold text-on-accent disabled:opacity-60"
        >
          Enviarme el enlace
        </button>
      </form>
      {state.kind === 'sent' && (
        <p role="status" className="text-owned">
          Revisa tu correo y abre el enlace para entrar.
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
