import { Flashlight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { decoder } from '../lib/barcode'
import { toIsbn13 } from '../../supabase/functions/_shared/isbn'

/** Tiempo sin ver un código para volver a aceptarlo. */
const FORGET_MS = 1500

export type ScanMode = 'isbn' | 'cover' | 'shelf'

/** Cámara en directo: en modo ISBN avisa de cada código; en los otros hace la foto. */
export function Camera(props: {
  mode: ScanMode
  paused: boolean
  onIsbn: (isbn: string) => void
  onPhoto: (photo: Blob) => void
  onCoverMode: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [torch, setTorch] = useState<boolean | null>(null)
  // Referencia para que el bucle no reinicie la cámara al cambiar.
  const state = useRef(props)
  useEffect(() => {
    state.current = props
  })

  useEffect(() => {
    let stream: MediaStream | undefined
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    let last = { isbn: '', at: 0 }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador no da acceso a la cámara. Escribe el ISBN o sube una foto.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
      } catch {
        setError('No se ha podido abrir la cámara. Revisa el permiso, o escribe el ISBN.')
        return
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop())
      track.current = stream.getVideoTracks()[0]
      const capabilities = track.current.getCapabilities?.() as { torch?: boolean } | undefined
      if (capabilities?.torch) setTorch(false)
      const element = video.current!
      element.srcObject = stream
      await element.play().catch(() => {})
      setReady(true)
      const read = await decoder()

      const looking = () => !state.current.paused && state.current.mode === 'isbn'
      const tick = async () => {
        if (stopped) return
        if (looking() && element.readyState >= 2) {
          const code = await read(element).catch(() => null)
          const isbn = code && toIsbn13(code)
          if (isbn && !stopped && looking()) {
            const again = isbn === last.isbn && Date.now() - last.at < FORGET_MS
            last = { isbn, at: Date.now() }
            if (!again) {
              navigator.vibrate?.(60)
              state.current.onIsbn(isbn)
            }
          }
        } else if (last.isbn) {
          // Mientras hay una ficha abierta, el mismo código no vuelve a saltar al cerrarla.
          last.at = Date.now()
        }
        timer = setTimeout(() => void tick(), 150)
      }
      void tick()
    }

    void start()
    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  async function toggleTorch() {
    await track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
    setTorch(!torch)
  }

  function shoot() {
    const element = video.current!
    const canvas = document.createElement('canvas')
    canvas.width = element.videoWidth
    canvas.height = element.videoHeight
    canvas.getContext('2d')!.drawImage(element, 0, 0)
    canvas.toBlob((blob) => blob && props.onPhoto(blob), 'image/jpeg', 0.9)
  }

  const photo = props.mode !== 'isbn'
  const frame = { isbn: 'h-44 w-4/5 max-w-sm', cover: 'aspect-[2/3] h-full max-h-96', shelf: 'h-full max-h-72 w-[92%]' }[props.mode]

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {error ? (
        <p className="m-auto max-w-xs px-6 text-center text-soft">{error}</p>
      ) : (
        <>
          <video ref={video} muted playsInline aria-label="Cámara" className="absolute inset-0 size-full object-cover" />
          <div className="relative flex min-h-0 flex-1 items-center justify-center py-3">
            <div aria-hidden="true" className={`relative rounded-2xl shadow-[0_0_0_100vmax_rgba(5,5,7,0.55)] ${frame}`}>
              {['top-0 left-0 rounded-tl-2xl border-t-4 border-l-4', 'top-0 right-0 rounded-tr-2xl border-t-4 border-r-4', 'bottom-0 left-0 rounded-bl-2xl border-b-4 border-l-4', 'right-0 bottom-0 rounded-br-2xl border-r-4 border-b-4'].map((corner) => (
                <span key={corner} className={`absolute size-10 border-accent ${corner}`} />
              ))}
              {!photo && <div className="absolute inset-x-4 top-1/2 h-0.5 bg-accent" />}
            </div>
          </div>
          <div className="relative flex flex-col items-center gap-1 px-6 pb-2 text-center text-sm">
            {photo ? (
              <>
                <p>{props.mode === 'cover' ? 'Encuadra la portada entera' : 'Encuadra una balda, de frente y con buena luz'}</p>
                <button type="button" disabled={!ready || props.paused} onClick={shoot} className="btn-primary min-h-12 px-8">Hacer foto</button>
              </>
            ) : (
              <>
                <p>Apunta al código de barras de la contraportada</p>
                <button type="button" onClick={props.onCoverMode} className="min-h-11 cursor-pointer text-soft underline">¿Sin código? Haz foto a la portada</button>
              </>
            )}
          </div>
        </>
      )}
      {torch !== null && (
        <button type="button" aria-label="Linterna" aria-pressed={torch} onClick={() => void toggleTorch()} className={`absolute top-3 right-3 flex size-12 cursor-pointer items-center justify-center rounded-full ${torch ? 'bg-accent text-on-accent' : 'bg-surface'}`}>
          <Flashlight aria-hidden="true" size={20} />
        </button>
      )}
    </div>
  )
}
