// What kind of file is sent with a message decides how it travels.
import type { Attachment } from './ipc'

const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|toml|ini|xml|html?|css|log|sql|sh|py|js|mjs|ts|tsx|jsx|rs|go|java|kt|swift|c|cc|cpp|h|hpp|rb|php)$/i

/** Text is pasted into the message, images shown to the model, anything else a document. */
export function kindOf(file: { name: string; type: string }): 'text' | 'image' | 'document' {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('text/') || file.type === 'application/json' || TEXT_FILE.test(file.name)) return 'text'
  return 'document'
}

/** Bytes as base64, in chunks a spread call can take. */
export function base64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/** Base64 back to bytes, when a message carried the file as text. */
export function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** A file as it crosses runtime messaging: Chrome serializes it as JSON, so bytes travel as base64. */
export interface WireAttachment {
  name: string
  type: string
  data: string
}

/** The files of a send request, back to bytes. */
export const attachmentsOf = (wire: unknown): Attachment[] =>
  (Array.isArray(wire) ? wire : []).flatMap((a: WireAttachment) =>
    typeof a?.name === 'string' && typeof a?.type === 'string' && typeof a?.data === 'string'
      ? [{ name: a.name, type: a.type, data: fromBase64(a.data) }]
      : [],
  )
