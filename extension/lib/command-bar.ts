// From a page's command bar to the worker: an address to open, a search to
// run, or a question to ask (in a new tab, in the box, one Enter away).
import type { BarAsk } from '../../src/shared/command-bar'

export interface CommandBarMessage {
  kind: 'command-bar'
  ask: BarAsk
}

export const commandBar = (m: unknown): m is CommandBarMessage =>
  (m as CommandBarMessage | undefined)?.kind === 'command-bar' && typeof (m as CommandBarMessage).ask === 'object'
