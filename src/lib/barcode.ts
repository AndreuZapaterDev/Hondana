// Lectura de EAN-13: BarcodeDetector donde existe (Chrome en Android) y ZXing en el resto.

type Source = HTMLVideoElement | HTMLCanvasElement | ImageBitmap
type Read = (source: Source) => Promise<string | null>

interface NativeDetector {
  detect(source: Source): Promise<Array<{ rawValue: string }>>
}
interface NativeDetectorClass {
  new (options: { formats: string[] }): NativeDetector
  getSupportedFormats(): Promise<string[]>
}

async function native(): Promise<Read | null> {
  const Detector = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector
  if (!Detector) return null
  const formats = await Detector.getSupportedFormats().catch(() => [] as string[])
  if (!formats.includes('ean_13')) return null
  const detector = new Detector({ formats: ['ean_13'] })
  return async (source) => (await detector.detect(source))[0]?.rawValue ?? null
}

async function zxing(): Promise<Read> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
  ])
  const reader = new BrowserMultiFormatReader(
    new Map<number, unknown>([
      [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]],
      [DecodeHintType.TRY_HARDER, true],
    ]),
  )
  const canvas = document.createElement('canvas')
  return async (source) => {
    const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width
    const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height
    if (!width) return null
    // Una foto grande se reduce para que la lectura sea rápida.
    const scale = Math.min(1, 1280 / width)
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(source, 0, 0, canvas.width, canvas.height)
    try {
      return reader.decodeFromCanvas(canvas).getText()
    } catch {
      return null // No hay ningún código en este fotograma.
    }
  }
}

export const decoder = async (): Promise<Read> => (await native()) ?? zxing()
