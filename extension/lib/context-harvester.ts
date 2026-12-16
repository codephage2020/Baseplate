import { browser } from 'wxt/browser'
import type { ContextPage, ContextSource, ContextBlock } from '../../src/shared/ipc'

// Self-contained so Chrome can serialize it into the isolated world.
export function extractPage(): ContextBlock {
  const root = document.querySelector('main, [role="main"]') ?? document.querySelector('article') ?? document.body
  const skip = 'nav,footer,aside,script,style,noscript,form,input,textarea,select,button,[contenteditable],iframe,[hidden],[aria-hidden=true],[role=navigation],.ad,.ads,.advertisement,[id^="ad-"],[class*="advert-"],#baseplate-command'
  let text = ''
  function visit(node: Node) {
    if (text.length >= 12000) return
    if (node.nodeType === Node.TEXT_NODE) {
      text += (node.textContent ?? '').replace(/\s+/g, ' ')
      return
    }
    if (!(node instanceof HTMLElement) || node.matches(skip)) return
    const style = getComputedStyle(node)
    if (style.display === 'none' || style.visibility === 'hidden') return
    if (node.tagName === 'PRE') {
      text += '\n```\n' + (node.innerText ?? node.textContent) + '\n```\n'
      return
    }
    const block = node.tagName === 'BR' || style.display !== 'inline'
    if (block) text += '\n'
    for (const child of node.childNodes) {
      visit(child)
      if (text.length >= 12000) break
    }
    if (block) text += '\n'
  }
  visit(root)
  return { title: document.title || location.hostname, url: location.href, text: text.replace(/\n{3,}/g, '\n\n').trim().slice(0, 12000) }
}

export async function listContexts(windowId?: number, senderId?: number): Promise<ContextSource[]> {
  const tabs = await browser.tabs.query(windowId === undefined ? { currentWindow: true } : { windowId })
  const active = tabs.find(t => senderId === undefined ? t.active : t.id === senderId)
  const pages = tabs.filter(t => t.id !== undefined && /^https?:\/\//.test(t.url ?? ''))
    .sort((a,b) => Number(b.id === active?.id) - Number(a.id === active?.id) || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))
  const groupId = (active?.groupId ?? -1) >= 0 ? active?.groupId : pages[0]?.groupId
  const items = pages.map((t,i) => ({
    key: 'tab:' + t.id, title: t.title || t.url!, current: i === 0,
    pages: [{ id: t.id!, title: t.title || t.url!, url: t.url!, favicon: t.favIconUrl }],
  }))
  const groups = await browser.tabGroups.query({ windowId: active?.windowId }).catch(() => [])
  const grouped = groups.map(g => ({
    key: 'group:' + g.id, title: g.title || '未命名标签组', group: true, current: g.id === groupId,
    pages: items.flatMap((item,i) => pages[i].groupId === g.id ? item.pages : []),
  })).filter(g => g.pages.length)
  return [...items.slice(0,1), ...grouped.filter(g => g.current), ...items.slice(1), ...grouped.filter(g => !g.current)]
}

export async function harvest(pages: ContextPage[]): Promise<ContextBlock[]> {
  return Promise.all(pages.map(async page => {
    const tab = await browser.tabs.get(page.id).catch(() => undefined)
    if (!tab || tab.url !== page.url || !/^https?:\/\//.test(page.url)) throw Error('页面已变化，请重新选择：' + page.title)
    // A pre-existing tab may have no content script. Direct injection also
    // works in that case when the manifest grants access to this origin.
    const [injected] = await browser.scripting.executeScript({ target: { tabId: page.id }, func: extractPage })
      .catch(() => [])
    const block = injected?.result ?? await browser.tabs.sendMessage(page.id, { kind: 'extract-context' }, { frameId: 0 })
      .catch(() => null) as ContextBlock | null
    if (!block) throw Error('无法访问 ' + new URL(page.url).hostname + '，请检查扩展的网站访问权限并刷新原标签页后重试')
    if (block.url !== page.url) throw Error('页面已变化，请重新选择：' + page.title)
    if (!block.text?.trim()) throw Error('页面暂无可读正文，请等待加载完成后重试：' + page.title)
    return block
  }))
}
