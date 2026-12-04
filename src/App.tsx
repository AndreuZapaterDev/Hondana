import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { Login } from './components/Login'
import { CollectionProvider } from './data/context'
import type { Services } from './data/services'
import type { Store } from './data/store'
import type { AuthClient } from './lib/auth'
import { Buscar } from './screens/Buscar'
import { Coleccion } from './screens/Coleccion'
import { Escanear } from './screens/Escanear'
import { Estanterias } from './screens/Estanterias'
import { Perfil } from './screens/Perfil'
import { Serie } from './screens/Serie'

/** Recuerda que ya entré, para abrir sin conexión aunque la sesión no se pueda renovar. */
const INSIDE = 'hondana.dentro'
/** De quién es la copia local. Se conserva aunque la sesión caduque. */
const ACCOUNT = 'hondana.cuenta'

export function App({ auth, store, services }: { auth: AuthClient; store: Store; services: Services }) {
  const [inside, setInside] = useState<boolean | undefined>(() => (localStorage.getItem(INSIDE) ? true : undefined))
  const [hasSession, setHasSession] = useState(false)

  useEffect(() => {
    const { data } = auth.onAuthStateChange((event, session) => {
      setHasSession(Boolean(session))
      if (session) {
        const previous = localStorage.getItem(ACCOUNT)
        if (previous && previous !== session.user.id) {
          // Entra otra persona en este aparato: la copia anterior no es suya.
          void store.clearLocal()
          void services.photos.clear()
        }
        localStorage.setItem(ACCOUNT, session.user.id)
        localStorage.setItem(INSIDE, '1')
      } else if (event === 'SIGNED_OUT') localStorage.removeItem(INSIDE)
      setInside(Boolean(localStorage.getItem(INSIDE)))
    })
    return () => data.subscription.unsubscribe()
  }, [auth, store, services])

  if (inside === undefined) return null
  if (!inside) return <Login auth={auth} />

  async function signOut() {
    await auth.signOut({ scope: 'local' })
    await store.clearLocal()
    await services.photos.clear()
  }

  return (
    <CollectionProvider store={store} services={services} hasSession={hasSession}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Buscar />} />
            <Route path="escanear" element={<Escanear />} />
            <Route path="coleccion" element={<Coleccion />} />
            <Route path="serie/:id" element={<Serie />} />
            <Route path="estanterias" element={<Estanterias />} />
            <Route path="perfil" element={<Perfil onSignOut={() => void signOut()} />} />
            <Route path="*" element={<Buscar />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </CollectionProvider>
  )
}
