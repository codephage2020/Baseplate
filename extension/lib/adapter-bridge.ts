// Between the service worker and a site page's content script: the worker
// asks a tab to do one adapter operation and hears a reply when it is done.
import type { AdapterOp, AdapterOps } from '../../src/shared/adapter'
import type { Selectors } from '../../src/shared/selectors'

/** What the content script can do beyond the DOM adapter's ops (AdapterOps). */
export interface ExtensionOps {
  replySnapshot(): { text: string; done: boolean }
  latestReply(): string | null
  reviewBar(round: string, judges: string[]): void
  /** Types into the focused composer as a keyboard would, replacing any draft. */
  type(text: string): boolean
  /**
   * `attach` with each file's bytes as base64: runtime messages are JSON, so
   * a Uint8Array would arrive without its bytes.
   */
  attachEncoded(files: EncodedFile[]): boolean
}

/** A file on its way to a site's page, its bytes as base64. */
export interface EncodedFile {
  name: string
  type: string
  data: string
}

export type AdapterOpName = AdapterOp | keyof ExtensionOps
/** Every operation a site page answers, by name. */
export type OpMap = AdapterOps & ExtensionOps

/** A call from the worker to a site page. */
export interface AdapterCall {
  kind: 'adapter'
  id: number
  op: AdapterOpName
  args: unknown[]
  /** The selectors to use, as the worker serves them now (a fallback, a download). */
  sel?: Selectors
}

/** A site page's answer to a call. */
export type AdapterAnswer =
  | { kind: 'adapter-answer'; id: number; ok: true; value: unknown }
  | { kind: 'adapter-answer'; id: number; ok: false; error: string }

/** Asked before any call: a page still loading has no content script yet. */
export interface AdapterPing {
  kind: 'adapter-ping'
}

export const PONG = 'adapter-pong'

export const adapterCall = (m: unknown): m is AdapterCall => (m as AdapterCall | undefined)?.kind === 'adapter'
export const adapterAnswer = (m: unknown): m is AdapterAnswer => (m as AdapterAnswer | undefined)?.kind === 'adapter-answer'
export const adapterPing = (m: unknown): m is AdapterPing => (m as AdapterPing | undefined)?.kind === 'adapter-ping'
