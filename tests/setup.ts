import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom no sabe crear direcciones para archivos en memoria.
URL.createObjectURL ??= () => 'blob:prueba'
URL.revokeObjectURL ??= () => {}
