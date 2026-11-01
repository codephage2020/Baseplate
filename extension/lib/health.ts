// Whether each site's page still matches its selectors, in the extension.
// After a failed call the page is diagnosed (src/shared/health.ts): a bot
// check or a signed-out page is said as such; a signed-in page missing what
// the selectors look for, still missing a little later, is broken, and the
// platform falls back to an earlier selector revision if there is one. A
// later success clears it. States live in storage.session, so a suspended
// worker remembers them.
import { browser } from 'wxt/browser'
import { judge, type Failure } from '../../src/shared/health'
import type { AdapterHealthState } from '../../src/shared/ipc'
import type { PlatformId } from '../../src/shared/platforms'
import type { AdapterHost } from './adapter-host'
import { oneAtATime } from './one-at-a-time'
import type { SelectorStore } from './selector-store'

type States = Partial<Record<PlatformId, AdapterHealthState>>

export class Health {
  constructor(
    private readonly host: AdapterHost,
    private readonly selectors: SelectorStore,
    private readonly onChange: (states: States) => void,
    /** How long to wait before checking a broken-looking page again. */
    private readonly confirmMs = 8_000,
  ) {}

  async snapshot(): Promise<States> {
    const { health } = await browser.storage.session.get('health')
    return (health as States | undefined) ?? {}
  }

  async ok(id: PlatformId): Promise<void> {
    await this.update((states) => {
      if (!states[id]) return false
      delete states[id]
    })
  }

  /** Diagnoses the platform's tab after `failure`; says what is wrong, if anything. */
  async failed(id: PlatformId, failure: Failure, tabId?: number): Promise<void> {
    const tab = tabId ?? (await this.host.openTab(id))
    if (tab === undefined) return
    let state = await this.look(id, failure, tab)
    // A page still loading looks the same as a broken one for a moment.
    if (state?.state === 'broken') {
      await new Promise((r) => setTimeout(r, this.confirmMs))
      state = await this.look(id, failure, tab)
    }
    if (!state) return
    if (state.state === 'broken') {
      const revision = await this.selectors.revisionOf(id)
      state = { ...state, revision, fellBackTo: await this.selectors.fallBack(id) }
    }
    const found = state
    await this.update((states) => void (states[id] = found))
  }

  private async look(id: PlatformId, failure: Failure, tabId: number): Promise<AdapterHealthState | null> {
    try {
      const d = await this.host.send(tabId, 'diagnose', [], { timeoutMs: 10_000 })
      return judge(d, failure, d.loggedIn === false)
    } catch {
      return null // the tab went away or never answered: unknown, not broken
    }
  }

  /**
   * Changes the states one change at a time: platforms failing together (a
   * comparison) each read the states and write them back. `change` returns
   * false when there is nothing to save.
   */
  private update(change: (states: States) => boolean | void): Promise<void> {
    return oneAtATime('health', async () => {
      const states = await this.snapshot()
      if (change(states) === false) return
      await browser.storage.session.set({ health: states })
      this.onChange(states)
    })
  }
}
