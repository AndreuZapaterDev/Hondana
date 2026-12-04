import { LayoutGrid, type LucideIcon, Rows3, ScanBarcode, Search, User } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { useCollection } from '../data/context'

type Item = { to: string; label: string; wideLabel?: string; Icon: LucideIcon }

const BOTTOM: Item[] = [
  { to: '/', label: 'Buscar', wideLabel: 'Inicio', Icon: Search },
  { to: '/escanear', label: 'Escanear', Icon: ScanBarcode },
  { to: '/coleccion', label: 'Colección', Icon: LayoutGrid },
  { to: '/estanterias', label: 'Estanterías', Icon: Rows3 },
]

// En el menú lateral, el escaneo es un botón propio.
const SIDE: Item[] = [
  ...BOTTOM.filter((item) => item.to !== '/escanear'),
  { to: '/perfil', label: 'Perfil y copias', Icon: User },
]

export function Layout() {
  const { toast, dismiss, synced, notify } = useCollection()

  async function undo() {
    const run = toast!.undo!
    dismiss()
    try {
      await run()
    } catch {
      notify({ message: 'No se ha podido deshacer. Revisa tu conexión.' })
    }
  }

  return (
    <div className="min-h-dvh wide:flex">
      <aside className="sticky top-0 hidden h-dvh w-62 shrink-0 flex-col gap-1 border-r border-line bg-bar px-4 py-7 wide:flex">
        <p className="mb-6 flex items-center gap-2.5 px-2 font-title text-[19px] font-bold">
          <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-accent text-on-accent">H</span>
          Hondana
        </p>
        <nav aria-label="Menú lateral" className="flex flex-col gap-1">
          {SIDE.map(({ to, label, wideLabel, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-lg px-3 text-sm ${isActive ? 'bg-accent/12 font-semibold text-accent' : 'text-soft'}`
              }
            >
              <Icon aria-hidden="true" size={20} />
              {wideLabel ?? label}
            </NavLink>
          ))}
        </nav>
        <Link to="/escanear" className="btn-primary mt-auto min-h-12 rounded-xl px-1 text-sm whitespace-nowrap">
          <ScanBarcode aria-hidden="true" size={18} />
          Escanear con la webcam
        </Link>
        <p className="mt-2 px-2 text-xs text-muted">{synced ? 'Sincronizado' : 'Usando la copia local'}</p>
      </aside>

      <main className="min-w-0 flex-1 px-5 pt-7 pb-28 wide:px-10 wide:pt-8 wide:pb-10">
        <Outlet />
      </main>

      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-bar px-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] wide:hidden">
        {BOTTOM.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-11 flex-col items-center gap-1 py-1.5 text-[11px] ${isActive ? 'font-semibold text-accent' : 'text-muted'}`
            }
          >
            <Icon aria-hidden="true" size={24} />
            {label}
          </NavLink>
        ))}
      </nav>

      {toast && (
        <div className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-line bg-raised px-4 py-2 shadow-xl wide:bottom-6">
          <p aria-live="polite" className="py-2 text-sm">{toast.message}</p>
          {toast.undo && (
            <button type="button" className="btn-secondary shrink-0" onClick={() => void undo()}>
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  )
}
