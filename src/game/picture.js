import { isNativeShell } from '../native-shell.js'

/** The bytes of a data: picture, without fetching it. Pages may not allow a fetch of data: addresses. */
export function pictureBlob(dataUrl) {
  const [head, body] = String(dataUrl).split(',')
  const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
  return new Blob([bytes], { type: /^data:([^;]+)/.exec(head)?.[1] || 'image/png' })
}

/** An address an <img> can show under a page policy that allows blob: pictures but not data: ones. */
export function pictureUrl(dataUrl) {
  if (isNativeShell || typeof URL.createObjectURL !== 'function') return dataUrl
  return URL.createObjectURL(pictureBlob(dataUrl))
}
