import { polyphonic } from 'pinyin-pro'
import { contextPrompt } from '../../src/shared/box-query'
import type { ContextSource } from '../../src/shared/ipc'
import { listContexts, harvest } from '../lib/context-harvester'
// The service worker: answers the new tab's calls, and puts questions into the
// sites' own pages. It keeps nothing of a conversation: answers live on the
// sites, as they do when the user asks there.
import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'
import type {
  AskPanelsRequest,
  ChatChoices,
  ChatOptions,
  PanelFailure,
  ShellState,
} from '../../src/shared/ipc'
import {
  inOrder,
  isPlatformId,
  normalizeUrl,
  platformById,
  platformForHost,
  SITE_PLATFORMS,
  type PlatformId,
} from '../../src/shared/platforms'
import { AdapterHost } from '../lib/adapter-host'
import { Health } from '../lib/health'
import { SelectorStore } from '../lib/selector-store'
import { adoptTab } from '../lib/tab-group'
import { attachmentsOf } from '../../src/shared/files'
import type { Broadcast } from '../lib/bridge'
import { callListener, fromSite } from '../lib/trust'
import type { Selectors } from '../../src/shared/selectors'
import { normalizeHostDots } from '../../src/shared/box-query'
import { addSite, siteFromMenu } from '../lib/sites'
import { urlOf } from '../../src/shared/newtab'
import { commandBar } from '../lib/command-bar'
import { answeredOnSite, askInSite } from '../lib/sender'
import { askInPanels as askPanels, reviewPanels, trackSingle, panelReplies } from '../lib/panel-windows'
import { relayFromSite } from '../lib/relay-bridge'
import { learnEngine } from '../lib/search-engine'
import { answerFrom, choicesKey, NOTHING, type Remembered } from '../lib/choices-cache'
import { oneAtATime } from '../lib/one-at-a-time'
import { enabledOf, readSettings } from '../lib/settings'

/** Tells every open page (new tabs) something changed. */
export function broadcast(name: string, value: unknown = null): void {
  void browser.runtime.sendMessage({ kind: 'event', name, value } satisfies Broadcast).catch(() => {
    // No page open to hear it.
  })
}

/** A platform's icon, shipped with the extension (public/platform/<id>.png): every platform has one, whatever the browser has cached.
    The paths are getURL's own literal list, so each call passes one. */
const platformIconOf = (id: PlatformId) => {
  const paths: Record<string, '/platform/chatgpt.png' | '/platform/claude.png' | '/platform/deepseek.png' | '/platform/doubao.png' | '/platform/kimi.png' | '/platform/tongyi.png' | '/platform/yuanbao.png'> = {
    chatgpt: '/platform/chatgpt.png',
    claude: '/platform/claude.png',
    deepseek: '/platform/deepseek.png',
    doubao: '/platform/doubao.png',
    kimi: '/platform/kimi.png',
    tongyi: '/platform/tongyi.png',
    yuanbao: '/platform/yuanbao.png',
  }
  return browser.runtime.getURL(paths[id])
}

/** A site's own page: the tab already open on it, else a new one. */
async function openSite(platform: PlatformId, url: string): Promise<void> {
  const target = url || platformById(platform).url
  const origin = new URL(platformById(platform).url).origin
  const tabs = await browser.tabs.query({ url: `${origin}/*` })
  // The tab already on that conversation, else any of the site's.
  const exact = url ? tabs.find((t) => t.url && normalizeUrl(t.url) === normalizeUrl(url)) : undefined
  if (exact?.id !== undefined) {
    await browser.tabs.update(exact.id, { active: true })
    if (exact.windowId !== undefined) await browser.windows.update(exact.windowId, { focused: true })
    return
  }
  const [existing] = tabs
  if (existing?.id !== undefined) {
    await browser.tabs.update(existing.id, { active: true, ...(url ? { url: target } : {}) })
    if (existing.windowId !== undefined) await browser.windows.update(existing.windowId, { focused: true })
  } else {
    const tab = await browser.tabs.create({ url: target })
    if (tab.id !== undefined) await adoptTab(tab.id).catch(() => {})
  }
}

/** 添加到常用网站 on a page's right-click menu: the page itself, into the new tab's sites. */
const SITE_MENU = 'add-site'
const SELECTORS_ALARM = 'refresh-selectors'
/** A question carried in from a browser bar is a line or two, not a document. */
const MAX_ASKED = 4_000

const none: ChatChoices = { models: [], efforts: [], files: false, documents: false }

/** A question a page asked to send (`askInSite`), as far as it can be read. */
function startOf(value: unknown): { platforms: PlatformId[]; text: string; options?: Partial<Record<PlatformId, ChatOptions>>; attachments?: unknown } | null {
  const start = (value ?? {}) as { platforms?: unknown; text?: unknown; options?: unknown; attachments?: unknown }
  if (!Array.isArray(start.platforms) || !start.platforms.every(isPlatformId)) return null
  if (typeof start.text !== 'string' || !start.text.trim()) return null
  const options = typeof start.options === 'object' && start.options !== null ? (start.options as Partial<Record<PlatformId, ChatOptions>>) : undefined
  return { platforms: start.platforms, text: start.text, ...(options ? { options } : {}), ...('attachments' in start ? { attachments: start.attachments } : {}) }
}

/**
 * A question a page asked to put in several platforms' own windows
 * (`askInPanels`), as far as it can be read.
 */
function panelsOf(value: unknown): (Omit<AskPanelsRequest, 'attachments'> & { attachments?: unknown }) | null {
  const request = (value ?? {}) as { windowId?: unknown; platforms?: unknown; text?: unknown; options?: unknown; attachments?: unknown }
  if (!Array.isArray(request.platforms) || request.platforms.length < 2 || !request.platforms.every(isPlatformId)) return null
  if (typeof request.text !== 'string' || !request.text.trim()) return null
  const options = typeof request.options === 'object' && request.options !== null ? (request.options as Partial<Record<PlatformId, ChatOptions>>) : undefined
  return {
    ...('roundId' in request && typeof request.roundId === 'string' ? { roundId: request.roundId } : {}),
    ...(typeof request.windowId === 'number' ? { windowId: request.windowId } : {}),
    platforms: request.platforms,
    text: request.text,
    ...(options ? { options } : {}),
    ...('attachments' in request ? { attachments: request.attachments } : {}),
  }
}

/**
 * A question typed in the browser's own bar or on a page's command bar: the
 * new tab opens with the box filled, where the platform is the user's to pick
 * and the question is one Enter away.
 */
async function askInNewTab(text: string): Promise<void> {
  const asked = text.trim().slice(0, MAX_ASKED)
  if (!asked) return
  const url = `${browser.runtime.getURL('/newtab.html')}?ask=${encodeURIComponent(asked)}`
  await browser.tabs.create({ url, active: true })
}

/** Text for the omnibox's own markup: it reads XML, so & and < would break it. */
function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * What the 「换一家问」 row on `from`'s page may offer: every other platform the
 * user has on, in their order.
 */
async function siteRelaysFrom(from: unknown): Promise<PlatformId[]> {
  if (!isPlatformId(from)) return []
  const settings = await readSettings()
  // The row turned off: nothing to offer, so nothing shows.
  if (!settings.relayOnSite) return []
  return enabledOf(settings).filter((id) => id !== from)
}

/** The selectors each site's page is driven with: bundled, downloaded, or a fallback. */
const selectors = new SelectorStore()

/** Asks each site's own page to work. */
const host = new AdapterHost((id) => selectors.forPlatform(id))

/** Which sites' pages no longer match their selectors, shown in Settings. */
const health = new Health(host, selectors, (states) => broadcast('health', states))

/**
 * What each platform offers, as last read, in storage.local (a browser restart
 * keeps it). The box never reads a site to paint its pickers: what is
 * remembered is what it shows, and a platform is read again only when it is
 * opened — its tab finishes loading (`refreshChoices`). Reading on every new
 * tab meant driving a page for something that changes a few times a year.
 */
const CHOICES = 'choices'

type RememberedAll = Record<string, Remembered>

async function rememberedAll(): Promise<RememberedAll> {
  return ((await browser.storage.local.get(CHOICES))[CHOICES] ?? {}) as RememberedAll
}

async function remembered(platform: PlatformId, model?: string): Promise<Remembered | undefined> {
  return (await rememberedAll())[choicesKey(platform, model)]
}

async function remember(platform: PlatformId, model: string | undefined, choices: ChatChoices): Promise<void> {
  // The site may have changed while it was read: one write at a time.
  await oneAtATime(CHOICES, async () => {
    const all = await rememberedAll()
    await browser.storage.local.set({ [CHOICES]: { ...all, [choicesKey(platform, model)]: { at: Date.now(), choices } } })
  })
}

/** Forgets what was remembered of a platform's choices (all models, or one). */
async function forgetChoices(platform: PlatformId, model?: string): Promise<void> {
  const prefix = `choices:${platform}:`
  await oneAtATime(CHOICES, async () => {
    const all = await rememberedAll()
    const keys = Object.keys(all).filter((k) => k.startsWith(prefix) && (model === undefined || k === `${prefix}${model}`))
    if (!keys.length) return
    const left = Object.fromEntries(Object.entries(all).filter(([key]) => !keys.includes(key)))
    await browser.storage.local.set({ [CHOICES]: left })
  })
}

/**
 * Reads a platform's choices again and keeps them: the one moment a site is
 * read is when it is opened. The models it had are read again too, each under
 * its own key, so a picker that was showing one still has it.
 */
async function refreshChoices(platform: PlatformId): Promise<void> {
  const all = await rememberedAll()
  const prefix = `choices:${platform}:`
  const models = [undefined, ...Object.keys(all).filter((k) => k.startsWith(prefix) && k !== prefix).map((k) => k.slice(prefix.length))]
  for (const model of models) await readChoices(platform, model).catch(() => {})
}

/** Reading again is one at a time per platform and model; a second look joins the first. */
const reading = new Map<string, Promise<ChatChoices>>()

function chatChoices(platform: PlatformId, model?: string): Promise<ChatChoices> {
  return (async () => {
    // What was remembered, whatever its age: it is read again when the
    // platform is opened, not while the box is drawing.
    const known = answerFrom(await remembered(platform, model))
    if (known) return known
    // Nothing remembered yet: a site's selectors often say enough to start with.
    const quick = declared(platform, await selectors.forPlatform(platform))
    // The first look at a platform fills this in for the next one.
    void refreshChoices(platform).catch(() => {})
    return quick ?? NOTHING
  })()
}

function readChoices(platform: PlatformId, model?: string): Promise<ChatChoices> {
  const key = choicesKey(platform, model)
  const pending = reading.get(key)
  if (pending) return pending
  const run = readChoicesNow(platform, model)
    .then(async (choices) => {
      // A read that found nothing is not worth keeping over a better one.
      if (choices.models.length || choices.efforts.length) await remember(platform, model, choices)
      // The composer may be open, still showing what was read before.
      broadcast('choices', { platform, model: model ?? null, choices })
      return choices
    })
    .finally(() => reading.delete(key))
  reading.set(key, run)
  return run
}

/**
 * How long reading a site's menus may take before the composer is told what
 * was remembered instead. The tab it reads in may still be loading; waiting
 * for that too (the host's own waits) made a picker take half a minute.
 */
const CHOICES_READ_MS = 8_000

/** What a new chat offers now, on its own page. */
async function readChoicesNow(platform: PlatformId, model?: string): Promise<ChatChoices> {
  const sel = await selectors.forPlatform(platform)
  // What the site's selectors already say: its models (a list, not a read) and
  // whether it has a thinking switch at all. Neither needs the page open, and
  // most sites have no model menu, so this is the whole answer for them.
  const known = declared(platform, sel)
  // A model menu's items are not in the DOM until the menu is opened, so that
  // one is the only thing worth a page: a tab already open on the site, never
  // one opened for it.
  const needsMenu = Boolean(sel?.menu) && !(sel?.models?.length)
  if (!needsMenu) return known ?? NOTHING
  const tab = await host.openTab(platform)
  if (tab === undefined) return known ?? NOTHING
  try {
    const choices = await host.call(platform, 'choices', model === undefined ? [] : [model], { timeoutMs: CHOICES_READ_MS })
    return {
      models: choices.models.length ? choices.models : (known?.models ?? []),
      model: choices.model ?? known?.model,
      efforts: choices.efforts.length ? choices.efforts : (known?.efforts ?? []),
      effort: choices.effort ?? known?.effort,
      files: choices.files,
      // A site's upload takes documents too.
      documents: choices.files,
    }
  } catch {
    return known ?? none
  }
}

/**
 * What a site's selectors say its composer offers without opening its page: a
 * listed set of models, and a thinking switch (two states). `files` waits for
 * the page, so it is left false until one is read.
 */
function declared(platform: PlatformId, sel: Selectors | undefined): ChatChoices | null {
  const models = sel?.models ?? []
  if (!models.length && !sel?.thinkingToggle) return null
  return {
    models: models.map((name) => ({ id: name, name })),
    ...(models.length ? { model: models[0] } : {}),
    efforts: sel?.thinkingToggle ? [{ id: 'off', name: '不思考' }, { id: 'on', name: sel.thinkingLabel ?? '思考' }] : [],
    ...(sel?.thinkingToggle ? { effort: 'off' } : {}),
    // A site with an upload input in its page takes files; its documents too
    // (the page's own upload does the reading). Known without opening it.
    files: Boolean(sel?.fileInput),
    documents: Boolean(sel?.fileInput),
  }
}

const handlers: Record<string, (...args: never[]) => unknown> = {
  listContexts: () => listContexts(),
  harvest,
  async getState(): Promise<ShellState> {
    const settings = await readSettings()
    const enabled = enabledOf(settings)
    return {
      // In the user's order.
      platforms: inOrder(settings.order),
      enabled,
      favicons: Object.fromEntries(SITE_PLATFORMS.map((p) => [p.id, platformIconOf(p.id)])),
      health: await health.snapshot(),
    }
  },
  chatChoices: (platform: unknown, model: unknown) =>
    isPlatformId(platform) ? chatChoices(platform, typeof model === 'string' ? model : undefined) : none,
  // A question for one platform, on its site and in front: answered there,
  // and nothing of it kept here (see sender.ts). False when it isn't one.
  askInSite: async (start: unknown): Promise<boolean> => {
    const ask = startOf(start)
    if (!ask) return false
    if (!answeredOnSite(ask.platforms)) return false
    let tabId: number | undefined
    await askInSite(host, ask.platforms[0], ask.text, {
      onTab: id => { tabId = id },
      options: ask.options?.[ask.platforms[0]],
      attachments: attachmentsOf(ask.attachments),
      health,
    })
    const id = (start as { roundId?: string }).roundId
    if (typeof id === 'string' && tabId !== undefined) await trackSingle(id, { tabId, platform: ask.platforms[0] })
    return true
  },
  panelReplies: (id: unknown) => typeof id === 'string' && id ? panelReplies(host, id) : [],
  reviewPanels: (id: unknown, judge: unknown) => typeof id === 'string' && id && isPlatformId(judge)
    ? reviewPanels(host, null, id, judge) : '无效评审请求',
  answeredOnSite: async (platforms: unknown): Promise<boolean> =>
    Array.isArray(platforms) && platforms.every(isPlatformId) ? answeredOnSite(platforms) : false,
  // Several platforms at once: a real window each, tiled, its new chat typed
  // and sent. The answers are on the sites; nothing is read back here.
  askInPanels: (request: unknown): Promise<PanelFailure[]> => {
    const ask = panelsOf(request)
    if (!ask) return Promise.resolve([])
    return askPanels(host, { ...ask, attachments: attachmentsOf(ask.attachments) }, health)
  },
  // What the 「换一家问」 row on a site's page may offer (see siteRelaysFrom).
  siteRelayTargets: (from: unknown) => siteRelaysFrom(from),
  openInWeb: (platform: unknown, url: unknown) =>
    isPlatformId(platform) ? openSite(platform, typeof url === 'string' ? url : '') : undefined,
}

export default defineBackground(() => {
  // For the checks in scripts/dev (DevTools on the worker too): the live selector store and health.
  Object.assign(globalThis, { baseplateDebug: { selectors, health } })

  // The row on a site's page asks what it may offer once the page is loaded.
  // (Chrome wants an answer through `reply` and `true`: a returned promise is
  // not an answer, and the page would see its channel close.)
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    const from = (message as { kind?: unknown; from?: unknown } | undefined)?.kind === 'site-relay-targets' ? (message as { from?: unknown }).from : undefined
    if (from === undefined || !fromSite(sender)) return false
    void siteRelaysFrom(from).then(reply, () => reply([]))
    return true
  })

  // A site's own page, the 「换一家问」 row on it: the question the row carries
  // opens on the target's page, in front, and is asked there — the same way a
  // question from the new tab is. Only that site's page may ask it, and
  // nothing waits for an answer here.
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    if (!relayFromSite(message) || !fromSite(sender)) return false
    const settings = readSettings()
    // One target: the first (the row sends one at a time).
    const [target] = message.targets.filter(isPlatformId)
    if (!target) return false
    // Asked for as the click happens: a page opens on the user's gesture, and
    // the worker goes on asking it there after the click is over. The row hears
    // back once the question is in, or why it isn't.
    void (async () => {
      if (!(await settings).relayOnSite) return
      await askInSite(host, target, message.text, { health })
    })().then(
      () => reply({ ok: true }),
      (err: unknown) => {
        console.warn('Baseplate: relay from a site failed', err)
        reply({ ok: false, error: err instanceof Error ? err.message : String(err) })
      },
    )
    return true
  })

  // A fix pushed to selectors.json on GitHub reaches the extension within hours.
  void browser.alarms.get(SELECTORS_ALARM).then((alarm) => {
    if (!alarm) void browser.alarms.create(SELECTORS_ALARM, { periodInMinutes: 6 * 60, delayInMinutes: 1 })
  })
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SELECTORS_ALARM) void selectors.refresh()
  })
  // A search the new tab started lands: its engine is the browser's default.
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url) void learnEngine(tabId, change.url)
  })
  browser.tabs.onUpdated.addListener((_tabId, change, tab) => {
    if (change.status !== 'complete' || !tab.url) return
    let platform: PlatformId | undefined
    try {
      platform = platformForHost(new URL(tab.url).hostname)?.id
    } catch {
      return
    }
    if (!platform) return
    // A page that just loaded has its menus back (a sign-in, a reload, a site
    // that changed): this is the one moment its choices are read again.
    void refreshChoices(platform)
  })

  // Settings changed in a page (Settings' platform list): the pages hear the
  // platforms now on, in order.
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return
    void readSettings().then((s) => broadcast('enabled', enabledOf(s)))
  })

  // The omnibox: "bp 潮汐" opens the new tab with the question in its box
  // (an address opens instead), and says in the suggestion what it will do.
  browser.omnibox.setDefaultSuggestion({ description: '问 AI、打开网址或搜索：%s' })
  browser.omnibox.onInputChanged.addListener((text, suggest) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const address = urlOf(normalizeHostDots(trimmed))
    suggest([
      {
        content: trimmed,
        description: address ? `打开 ${escapeXml(address)}` : `问 AI：${escapeXml(trimmed)}`,
      },
    ])
  })
  browser.omnibox.onInputEntered.addListener((text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const url = urlOf(normalizeHostDots(trimmed))
    if (url) return void browser.tabs.create({ url })
    void askInNewTab(trimmed)
  })

  // 添加到常用网站 on a page's right-click menu.
  browser.runtime.onInstalled.addListener(() => {
    void browser.contextMenus.removeAll().then(() => {
      browser.contextMenus.create({ id: SITE_MENU, title: '添加到常用网站', contexts: ['page', 'link'] })
    })
  })
  // 添加到常用网站: the page (or the link) as one of the new tab's own sites,
  // named after its title. The same prefs the new tab keeps.
  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== SITE_MENU) return
    const site = siteFromMenu({ linkUrl: info.linkUrl, pageUrl: info.pageUrl ?? tab?.url }, info.linkUrl ? '' : tab?.title)
    if (site) void addSite(site)
  })

  browser.runtime.onMessage.addListener((raw, sender, reply) => {
    const msg = raw as { kind?: string; judge?: unknown; round?: unknown }
    if (msg?.kind !== 'panel-review' || !fromSite(sender) || !sender.tab?.id || sender.frameId !== 0 ||
        typeof msg.round !== 'string' || !isPlatformId(msg.judge)) return false
    void reviewPanels(host, sender.tab.id, msg.round, msg.judge).then(reply, e => reply(String(e)))
    return true
  })

  // Keep other tabs' bodies inside the worker. Only the chosen AI receives them.
  browser.runtime.onMessage.addListener((raw, sender, reply) => {
    const msg = raw as { kind?: string; sources?: ContextSource[]; clipboard?: string; tabId?: number }
    if (sender.id !== browser.runtime.id || sender.frameId !== 0 || !sender.tab?.id ||
        !['bar-submit', 'bar-switch'].includes(msg?.kind ?? '')) return false
    const { windowId, id } = sender.tab
    void (async () => {
      const available = await listContexts(windowId, id)
      if (msg.kind === 'bar-switch') {
        if (!available.some(s => s.key === 'tab:' + msg.tabId)) throw Error('标签页已关闭')
        await browser.tabs.update(msg.tabId!, { active: true })
        return
      }
      const ask = startOf(msg)
      const enabled = enabledOf(await readSettings())
      if (!ask?.platforms.length || !ask.platforms.every(p => enabled.includes(p))) throw Error('请先启用 AI 平台')
      const pages = (msg.sources ?? []).flatMap(source => {
        const live = available.find(s => s.key === source.key)
        if (!live || source.pages.some(p => !live.pages.some(l => l.id === p.id && l.url === p.url))) throw Error('网页已变化，请重新选择')
        return source.pages
      })
      const blocks = await harvest([...new Map(pages.map(p => [p.id,p])).values()])
      if (msg.clipboard) blocks.push({ title: '剪贴板', url: '', text: msg.clipboard.slice(0,12000) })
      const text = contextPrompt(ask.text, blocks)
      if (ask.platforms.length === 1) await askInSite(host, ask.platforms[0], text, { health })
      else {
        const failed = await askPanels(host, { platforms: ask.platforms, windowId, text }, health)
        if (failed.length) throw Error(failed.map(f => f.platform + '：' + f.error).join('；'))
      }
    })().then(() => reply({ ok: true }), e => reply({ error: String(e) }))
    return true
  })

  // A web-accessible frame must prove it came from our isolated launcher
  // before accepting input. Tokens are single-use and bound to the host tab.
  const barTokens = new Map<number, string>()
  browser.tabs.onRemoved.addListener(id => { barTokens.delete(id) })
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    const msg = message as { kind?: string; nonce?: string }
    if (msg?.kind !== 'verify-command' || sender.url !== browser.runtime.getURL('/command.html') ||
        !sender.tab?.id || !sender.frameId) return false
    const ok = !!msg.nonce && barTokens.get(sender.tab.id) === msg.nonce
    if (ok) barTokens.delete(sender.tab.id)
    reply(ok)
    return false
  })

  // A page's command bar asks what is around it: the tabs of its window and the
  // browser's frequent sites, which a content script cannot read itself.
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    if ((message as { kind?: string } | undefined)?.kind !== 'command-bar-pages' || sender.id !== browser.runtime.id || sender.frameId !== 0) return false
    void (async () => {
      const sites = await browser.topSites.get().catch(() => [])
      const sources = await listContexts(sender.tab?.windowId, sender.tab?.id)
      const enabled = enabledOf(await readSettings())
      const chars = new Set(sources.map(s => s.title).join('').match(/\p{Script=Han}/gu) ?? [])
      const readings = Object.fromEntries([...chars].map(c => [c, polyphonic(c, { toneType: 'none', type: 'array', v: true })[0]]))
      const nonce = crypto.randomUUID()
      if (sender.tab?.id) barTokens.set(sender.tab.id, nonce)
      reply({
        nonce, sources, enabled, readings,
        theme: ((await browser.storage.local.get('newtab')).newtab as { theme?: string } | undefined)?.theme ?? 'system',
        tabs: sources.flatMap(s => s.group ? [] : s.pages),
        sites: sites.map((site) => ({ title: site.title, url: site.url })),
      })
    })()
    return true
  })

  // A page's command bar: an address opens in that tab, a search goes to the
  // browser's engine, a question opens the new tab with it in the box.
  browser.runtime.onMessage.addListener((message, sender) => {
    if (!commandBar(message)) return false
    const ask = message.ask
    if (ask.kind === 'open') {
      if (sender.tab?.id !== undefined) void browser.tabs.update(sender.tab.id, { url: ask.url })
    } else if (ask.kind === 'search') {
      void browser.search.query({ text: ask.text, disposition: 'CURRENT_TAB' })
    } else {
      void askInNewTab(ask.text)
    }
    return false
  })

  // The command bar's own key (the manifest's, rebindable at
  // chrome://extensions/shortcuts): a page's script opens the bar; a browser
  // page that has none says so.
  browser.commands.onCommand.addListener((command) => {
    if (command !== 'open-command-bar') return
    void browser.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => (tab?.id === undefined ? undefined : browser.tabs.sendMessage(tab.id, { kind: 'open-command-bar' })))
      .catch(() => {})
  })

  // The pages' calls (window.baseplate), from the extension's own pages only.
  browser.runtime.onMessage.addListener(callListener(handlers))
})
