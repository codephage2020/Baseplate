// @vitest-environment jsdom
//
// The adapter's DOM logic against anonymized snapshots of the real pages
// (test/fixtures, made with scripts/capture-fixture.mjs). When a site changes,
// capture it again and run these: a failure names the platform and the rule
// that broke, and the fix usually goes in selectors.json.
import { latestReply, replySnapshot } from '../src/page/latest-reply'
import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { platformById, type PlatformId, type SitePlatformId } from '../src/shared/platforms'
import { BUNDLED_SELECTORS } from '../src/shared/selectors'
import { diagnose, focusComposer, loginStatus, sendButton } from '../src/page/dom'

function load(platform: PlatformId): void {
  const html = fs.readFileSync(path.join(__dirname, 'fixtures', `${platform}.html`), 'utf8')
  document.open()
  document.write(html)
  document.close()
}

describe.each(['claude', 'deepseek', 'kimi', 'chatgpt', 'doubao', 'tongyi', 'yuanbao'] as const)('%s', (platform) => {
  const sel = BUNDLED_SELECTORS.platforms[platform as SitePlatformId]

  beforeAll(() => {
    load(platform)
  })

  it('extracts the last assistant reply from the captured page', () => {
    const last = [...document.querySelectorAll(sel.message)].at(-1)!
    expect(last.matches(sel.user)).toBe(false)
    const answer = latestReply(sel)
    expect(answer).toBeTruthy()
    expect(last.textContent?.replace(/\s/g, '')).toContain(answer!.replace(/\s/g, '').slice(0, 8))
  })

  it('finds the composer', () => {
    expect(document.querySelector(sel.composer)).not.toBeNull()
  })

  it('finds the send button beside the composer', () => {
    // ChatGPT and Doubao render their send button only once the composer has
    // text; Qianwen's is found by its label, which the fixture has as filler.
    if (platform === 'chatgpt' || platform === 'doubao' || platform === 'tongyi') return
    expect(sendButton(sel)).not.toBeNull()
  })

  it('diagnoses a signed-in page as working', () => {
    const d = diagnose(platformById(platform), sel)
    expect(d).toMatchObject({ challenge: false, composer: true })
    expect(d.loggedIn).not.toBe(false)
  })

  it('does not report a signed-in page as signed out', () => {
    expect(loginStatus(sel).loggedIn).not.toBe(false)
  })
})

describe('a page with no sign-in marker but its account menu (Qianwen)', () => {
  const sel = BUNDLED_SELECTORS.platforms.tongyi
  it('is signed in while the avatar shows, and signed out without it', () => {
    load('tongyi')
    expect(loginStatus(sel).loggedIn).toBe(true)
    // Signed out, the sidebar's account menu is gone (a 登录 button shows instead).
    document.querySelector('button[aria-haspopup="menu"] > img')!.parentElement!.remove()
    expect(loginStatus(sel).loggedIn).toBe(false)
  })
})

describe('a page whose composer shows before it can send (Yuanbao)', () => {
  const sel = BUNDLED_SELECTORS.platforms.yuanbao
  const page = `
    <div class="yb-recent-conv-list yb-recent-conv-list--loading"></div>
    <div class="ql-editor" contenteditable="true"></div>`

  it('waits for the page to finish loading before typing', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = page
    let focused: boolean | undefined
    void focusComposer(sel).then((ok) => (focused = ok))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(focused).toBeUndefined()
    document.querySelector('.yb-recent-conv-list')!.classList.remove('yb-recent-conv-list--loading')
    await vi.advanceTimersByTimeAsync(500)
    expect(focused).toBe(true)
    vi.useRealTimers()
  })

  it('uses the composer anyway when the page never finishes', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = page
    let focused: boolean | undefined
    void focusComposer(sel).then((ok) => (focused = ok))
    await vi.advanceTimersByTimeAsync(16_000)
    expect(focused).toBe(true)
    vi.useRealTimers()
  })
})

describe('latest turn safety', () => {
  it('uses the fallback without buttons and refuses pending turns and invalid CSS', () => {
    document.body.innerHTML = '<div class="ds-message"><div class="ds-markdown">结果<button>复制</button></div></div>'
    const sel = BUNDLED_SELECTORS.platforms.deepseek
    expect(latestReply(sel)).toBe('结果')
    const streaming = { ...sel, streaming: '.ds-message' }
    expect(replySnapshot(streaming)).toEqual({text: '结果', done: false})
    expect(latestReply(streaming)).toBeNull()
    expect(latestReply({ ...sel, message: '[' })).toBeNull()
    document.body.insertAdjacentHTML('beforeend', '<div class="ds-message">下一题</div>')
    expect(latestReply(sel)).toBeNull()
  })
})
