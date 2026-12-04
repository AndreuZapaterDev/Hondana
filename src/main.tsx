import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/space-grotesk/700.css'
import './index.css'

import { createClient } from '@supabase/supabase-js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { supabaseServices } from './data/services'
import { supabaseRemote } from './data/remote'
import { createStore } from './data/store'
import { asAuthClient } from './lib/auth'
import { applyAccent } from './lib/preferences'
import { withTimeout } from './lib/timeout'
import { readSupabaseConfig } from './lib/config'

const config = readSupabaseConfig(import.meta.env, window.location.origin)

applyAccent()

function root() {
  if (!config) {
    return (
      <p role="alert" className="p-5">
        Falta la configuración de Supabase. Revisa el README.
      </p>
    )
  }
  // Las funciones del servidor esperan a servicios externos, que a veces son lentos; se pueden cancelar.
  const limit = (url: string) => (url.includes('/reconocer-estanteria') ? 60_000 : url.includes('/functions/v1/') ? 30_000 : 15_000)
  const client = createClient(config.url, config.key, { global: { fetch: withTimeout((...args) => fetch(...args), limit) } })
  return <App auth={asAuthClient(client)} store={createStore(supabaseRemote(client))} services={supabaseServices(client)} />
}

createRoot(document.getElementById('root')!).render(<StrictMode>{root()}</StrictMode>)
