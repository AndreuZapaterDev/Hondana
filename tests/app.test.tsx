import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import { fakeAuth } from './fakeAuth'
import { sample } from './fixtures'
import { renderApp } from './render'

beforeEach(() => localStorage.clear())

async function rellenar(email: string, password: string, button: 'Entrar' | 'Crear cuenta') {
  const user = userEvent.setup()
  await screen.findByLabelText('Email')
  if (button === 'Crear cuenta') await user.click(screen.getByRole('button', { name: '¿No tienes cuenta? Crea una' }))
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Contraseña'), password)
  await user.click(screen.getByRole('button', { name: button }))
}

const dentro = () => screen.findByText('Todavía no hay tomos.')

describe('sin sesión', () => {
  test('pide email y contraseña', async () => {
    renderApp({ auth: fakeAuth() })
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
  })

  test('entra con email y contraseña', async () => {
    const auth = fakeAuth()
    renderApp({ auth })
    await rellenar('  ana@ejemplo.es ', 'secreto-123', 'Entrar')

    expect(auth.sent).toEqual([{ kind: 'entrar', email: 'ana@ejemplo.es', password: 'secreto-123' }])
    expect(await dentro()).toBeInTheDocument()
  })

  test('cualquier email puede crear una cuenta', async () => {
    const auth = fakeAuth()
    renderApp({ auth })
    await rellenar('nueva@ejemplo.es', 'secreto-123', 'Crear cuenta')

    expect(auth.sent).toEqual([{ kind: 'crear', email: 'nueva@ejemplo.es', password: 'secreto-123' }])
    expect(await dentro()).toBeInTheDocument()
  })

  test('si hace falta confirmar el correo, lo dice', async () => {
    renderApp({ auth: fakeAuth({ confirmEmail: true }) })
    await rellenar('nueva@ejemplo.es', 'secreto-123', 'Crear cuenta')
    expect(await screen.findByRole('status')).toHaveTextContent('Revisa tu correo')
  })

  test('no crea la cuenta con una contraseña corta', async () => {
    const auth = fakeAuth()
    renderApp({ auth })
    await rellenar('nueva@ejemplo.es', 'corta', 'Crear cuenta')
    expect(await screen.findByRole('alert')).toHaveTextContent('al menos 8 caracteres')
    expect(auth.sent).toEqual([])
  })

  test('pide los dos campos antes de enviar nada', async () => {
    const auth = fakeAuth()
    renderApp({ auth })
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe tu email y tu contraseña.')
    expect(auth.sent).toEqual([])
  })

  test.each([
    ['invalid_credentials', 'El email o la contraseña no son correctos.'],
    ['user_already_exists', 'Ya hay una cuenta con ese email'],
    ['signup_disabled', 'no admite cuentas nuevas'],
    ['email_not_confirmed', 'confirmar tu correo'],
    ['over_request_rate_limit', 'Espera unos minutos'],
    ['weak_password', 'contraseña más larga'],
    [undefined, 'Revisa tu conexión'],
  ])('explica el fallo %s', async (code, text) => {
    renderApp({ auth: fakeAuth({ error: { code, message: 'x' } }) })
    await rellenar('ana@ejemplo.es', 'secreto-123', 'Entrar')
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
  })
})

describe('varias cuentas en el mismo aparato', () => {
  async function conLaColeccionDeOtra() {
    const auth = fakeAuth({ session: { user: { id: 'id-yo@hondana.local', email: 'yo@hondana.local' } } })
    const app = renderApp({ auth, data: sample() })
    await waitFor(async () => expect((await app.store.read()).series).not.toHaveLength(0))
    await app.services.photos.upload(new Blob(['x']))
    // A partir de aquí no hay conexión: lo que quede en local es lo que se vería.
    app.remote.fetchAll = () => new Promise(() => {})
    act(() => auth.expire())
    return app
  }

  test('otra cuenta no ve lo que dejó la anterior', async () => {
    const app = await conLaColeccionDeOtra()
    await rellenar('otra@ejemplo.es', 'secreto-123', 'Entrar')

    await waitFor(async () => expect((await app.store.read()).series).toHaveLength(0))
    expect((await app.store.read()).volumes).toHaveLength(0)
    expect(app.photos.size).toBe(0)
  })

  test('la misma cuenta conserva su copia para usarla sin conexión', async () => {
    const app = await conLaColeccionDeOtra()
    await rellenar('yo@hondana.local', 'secreto-123', 'Entrar')

    await screen.findByRole('heading', { name: 'Hondana' })
    expect((await app.store.read()).series).not.toHaveLength(0)
    expect(app.photos.size).toBe(1)
  })
})

describe('con sesión', () => {
  test('muestra Hondana vacía', async () => {
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Hondana' })).toBeInTheDocument()
    expect(await dentro()).toBeInTheDocument()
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
