import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import { fakeAuth } from './fakeAuth'
import { renderApp } from './render'

beforeEach(() => localStorage.clear())

async function pedirEnlace(email: string) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Email'), email)
  await user.click(screen.getByRole('button', { name: 'Enviarme el enlace' }))
}

describe('sin sesión', () => {
  test('pide el email para entrar', async () => {
    renderApp({ auth: fakeAuth() })
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  test('envía el enlace sin permitir crear usuarios nuevos', async () => {
    const auth = fakeAuth()
    renderApp({ auth })
    await pedirEnlace('  yo@hondana.local ')

    expect(auth.sent).toEqual([
      {
        email: 'yo@hondana.local',
        options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
      },
    ])
    expect(await screen.findByRole('status')).toHaveTextContent('Revisa tu correo')
  })

  test.each([
    [{ code: 'otp_disabled', message: 'Signups not allowed for otp' }, 'Ese email no tiene acceso a esta app.'],
    [{ code: 'over_email_send_rate_limit', message: 'rate limit' }, 'Espera unos minutos'],
    [{ message: 'Failed to fetch' }, 'Revisa tu conexión'],
  ])('explica el fallo %o', async (signInError, text) => {
    renderApp({ auth: fakeAuth({ signInError }) })
    await pedirEnlace('yo@hondana.local')
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
  })
})

describe('con sesión', () => {
  test('muestra Hondana vacía', async () => {
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Hondana' })).toBeInTheDocument()
    expect(await screen.findByText('Todavía no hay tomos.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  test('permite cerrar sesión desde el perfil', async () => {
    renderApp({ path: '/perfil' })
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  test('sin conexión y con la sesión caducada sigue abriendo la colección', async () => {
    const first = renderApp()
    await screen.findByRole('heading', { name: 'Hondana' })
    first.unmount()

    // Supabase no puede renovar la sesión y responde sin ella, pero no la da por cerrada.
    renderApp({ auth: fakeAuth() })
    expect(await screen.findByRole('heading', { name: 'Hondana' })).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })
})
