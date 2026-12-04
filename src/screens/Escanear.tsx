import { ScanBarcode } from 'lucide-react'
import { Link } from 'react-router'

export function Escanear() {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 py-20 text-center">
      <ScanBarcode aria-hidden="true" size={56} className="text-muted" />
      <h1 className="font-title text-[28px] font-bold">Escanear</h1>
      <p className="text-soft">El escaneo del código de barras llega en la fase 2. De momento, añade los tomos a mano desde cada serie.</p>
      <Link to="/coleccion" className="btn-primary">Ir a la colección</Link>
    </div>
  )
}
