import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom lacks these; the components call them. (Node-environment tests share this file.)
if (typeof Element !== 'undefined') Element.prototype.scrollTo ??= function () {}
// react-resizable-panels measures its panels.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
// ascii-sharks pauses its loop off-screen with one of these.
globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver
if (typeof document !== 'undefined') {
  if (!document.fonts) Object.defineProperty(document, 'fonts', { value: { load: () => Promise.resolve([]) } })
  // ascii-sharks draws on a canvas; jsdom has no 2D context.
  const canvas = document.createElement('canvas')
  if (!canvas.getContext('2d')) {
    HTMLCanvasElement.prototype.getContext = (() => ({
      setTransform() {},
      clearRect() {},
      fillRect() {},
      fillText() {},
      drawImage() {},
      measureText: () => ({ width: 8 }),
      fillStyle: '',
      font: '',
      textAlign: '',
      textBaseline: '',
      strokeStyle: '',
      lineWidth: 1,
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext
  }
}
// A site's mark decodes its icon (AsciiSiteMark); jsdom's Image has no decode.
if (typeof Image !== 'undefined' && !HTMLImageElement.prototype.decode) {
  HTMLImageElement.prototype.decode = () => Promise.resolve()
}
// The theme follows the system setting through this; jsdom has none.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}
globalThis.crypto.randomUUID ??= () => Math.random().toString(16).slice(2) as `${string}-${string}-${string}-${string}-${string}`

afterEach(() => {
  if (typeof document !== 'undefined') cleanup()
})
