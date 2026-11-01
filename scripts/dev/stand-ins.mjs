// Stand-in pages for the extension checks: a chat page shaped like DeepSeek's
// (composer, send button, messages) and an article to select text on.
export const fakeDeepSeekPage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>你好 - DeepSeek</title></head>
<body>
<div id="chat"></div>
<script>
  // A saved chat (…/a/chat/s/<id>) is drawn as the site draws one: its title
  // in both places, the history list beside it, and the two messages — what
  // reading a conversation from its own page has to find. A slow site is a
  // chat whose id says so ('/a/chat/s/slow…'): nothing in the page for five
  // seconds after load, as a site that hydrates its transcript does.
  if (location.pathname.includes('/a/chat/s/slow')) {
    document.documentElement.dataset.pending = '1'
    window.addEventListener('load', () => setTimeout(() => (document.documentElement.dataset.ready = '1'), 5_000))
  }
  if (location.pathname.includes('/a/chat/s/')) {
    const title = new URLSearchParams(location.search).get('t') || '已保存的对话'
    document.title = title + ' - DeepSeek'
    // (The title comes with the page; the messages are drawn later.)
    const history = document.createElement('nav')
    for (const name of [title]) {
      const link = document.createElement('a')
      link.href = location.pathname
      link.className = 'ds-history-item'
      link.textContent = name
      history.append(link)
    }
    document.body.prepend(history)
    const chat = document.getElementById('chat')
    const draw = () => {
    for (const [role, text] of [['user', '说说 CodeBlock 功能'], ['assistant', 'CodeBlock 是代码展示组件。']]) {
      const message = document.createElement('div')
      message.className = 'ds-message'
      const words = document.createElement('div')
      words.className = role === 'user' ? 'ds-collapsible-text' : 'ds-markdown ds-assistant-message-main-content'
      words.textContent = role === 'user' ? text : '（' + title + '）' + text
      message.append(words)
      chat.append(message)
    }
    }
    if (document.documentElement.dataset.pending) {
      const timer = setInterval(() => {
        if (document.documentElement.dataset.ready !== '1') return
        clearInterval(timer)
        draw()
      }, 100)
    } else draw()
  }
</script>
<div class="composer">
  <input type="file" multiple hidden />
  <textarea name="search"></textarea>
  <div role="button" class="ds-button--primary ds-button--circle">发送</div>
</div>
<script>
  const chat = document.getElementById('chat')
  const box = document.querySelector('textarea')
  const button = document.querySelector('[role="button"]')
  // Files handed to the upload input go out with the next message, by name and size.
  const input = document.querySelector('input[type="file"]')
  let files = []
  input.addEventListener('change', () => { files = [...input.files] })
  // A user message, then the answer arriving a beat later and staying.
  button.addEventListener('click', () => {
    const sent = files.map((f) => f.name + '(' + f.size + 'B)').join(',')
    files = []
    const text = box.value + (sent ? ' [附件:' + sent + ']' : '')
    box.value = ''
    const question = document.createElement('div')
    question.className = 'ds-message'
    const words = document.createElement('div')
    words.className = 'ds-collapsible-text'
    words.textContent = text
    question.append(words)
    chat.append(question)
    setTimeout(() => {
      const reply = document.createElement('div')
      reply.className = 'ds-message'
      const main = document.createElement('div')
      main.className = 'ds-assistant-message-main-content'
      const markdown = document.createElement('div')
      markdown.className = 'ds-markdown'
      markdown.textContent = '收到：' + text
      main.append(markdown)
      reply.append(main)
      chat.append(reply)
    }, 600)
  })
</script>
</body></html>`

export const articlePage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>潮汐是怎么回事</title></head>
<body style="font: 16px/1.7 -apple-system, sans-serif; max-width: 640px; margin: 40px auto;">
<h1>潮汐是怎么回事</h1>
<p id="target">海水每天有规律地涨落，这种周期性的水位变化称为潮汐。潮汐主要由月球和太阳的引力作用产生，其中月球的影响更大。</p>
<p><button id="label">提交</button></p>
<p>海边的人们据此安排出海和赶海的时间。</p>
</body></html>`

/**
 * DeepSeek's stand-in, answering slowly (a piece every 300 ms, 40 pieces) and,
 * like the real site, turning its send button into a stop button meanwhile.
 */
export const slowDeepSeekPage = fakeDeepSeekPage.replace(
  `  button.addEventListener('click', () => {`,
  `  let streaming = null
  button.addEventListener('click', () => {
    if (streaming) {
      clearInterval(streaming)
      streaming = null
      return
    }`,
).replace(
  `    setTimeout(() => {
      const reply = document.createElement('div')
      reply.className = 'ds-message'
      const main = document.createElement('div')
      main.className = 'ds-assistant-message-main-content'
      const markdown = document.createElement('div')
      markdown.className = 'ds-markdown'
      markdown.textContent = '收到：' + text
      main.append(markdown)
      reply.append(main)
      chat.append(reply)
    }, 600)`,
  `    const reply = document.createElement('div')
    reply.className = 'ds-message'
    const main = document.createElement('div')
    main.className = 'ds-assistant-message-main-content'
    const markdown = document.createElement('div')
    markdown.className = 'ds-markdown'
    main.append(markdown)
    reply.append(main)
    chat.append(reply)
    let n = 0
    streaming = setInterval(() => {
      n += 1
      markdown.textContent = '片段'.repeat(n)
      if (n === 40) {
        clearInterval(streaming)
        streaming = null
      }
    }, 300)`,
)

/**
 * Closes the welcome page a fresh install opens and the site tabs it opened
 * in the Baseplate group: those load the real sites (Playwright doesn't
 * route tabs an extension opens), and would be used instead of the stand-in
 * pages.
 */
export async function withoutKeptTabs(worker) {
  await worker.evaluate(async () => {
    // The welcome page may still be opening them: close until none come for a while.
    for (let quiet = 0; quiet < 3; ) {
      await new Promise((r) => setTimeout(r, 500))
      const groups = await chrome.tabGroups.query({ title: 'Baseplate' })
      const welcome = await chrome.tabs.query({ url: chrome.runtime.getURL('/welcome.html') })
      const tabs = [...welcome, ...(await Promise.all(groups.map((g) => chrome.tabs.query({ groupId: g.id })))).flat()]
      if (tabs.length) {
        await chrome.tabs.remove(tabs.map((t) => t.id))
        quiet = 0
      } else quiet++
    }
  })
}

/**
 * A stand-in shaped like Kimi's page, whose composer behaves like a Lexical
 * editor: it keeps its own text, undoes any change to its DOM it didn't make
 * (execCommand, textContent), and takes text only from paste and beforeinput
 * events, as Lexical does.
 */
export const strictEditorKimiPage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>Kimi</title></head>
<body>
<div data-testid="sidebar-user-menu-trigger"></div>
<div id="chat"></div>
<div class="chat-input">
  <div class="chat-input-editor" contenteditable="true" data-lexical-editor="true" role="textbox"></div>
  <div class="send-button-container">发送</div>
</div>
<script>
  const chat = document.getElementById('chat')
  const editor = document.querySelector('.chat-input-editor')
  let model = ''
  let own = false
  const render = () => { own = true; editor.textContent = model; own = false }
  new MutationObserver(() => { if (!own && editor.textContent !== model) render() })
    .observe(editor, { childList: true, characterData: true, subtree: true })
  editor.addEventListener('beforeinput', (e) => {
    e.preventDefault()
    if (e.inputType === 'insertText') { model = e.data ?? ''; render() }
  })
  editor.addEventListener('paste', (e) => {
    e.preventDefault()
    model = e.clipboardData.getData('text/plain'); render()
  })
  document.querySelector('.send-button-container').addEventListener('click', () => {
    const text = model
    if (!text) return
    model = ''; render()
    const question = document.createElement('div')
    question.className = 'chat-content-item chat-content-item-user'
    question.innerHTML = '<div class="segment-content-box"></div>'
    question.firstChild.textContent = text
    chat.append(question)
    setTimeout(() => {
      const reply = document.createElement('div')
      reply.className = 'chat-content-item chat-content-item-assistant'
      reply.innerHTML = '<div class="markdown-container"></div>'
      reply.firstChild.textContent = '收到：' + text
      chat.append(reply)
    }, 600)
  })
</script>
</body></html>`

/**
 * Kimi's stand-in with a conversation already on it (a saved chat opened from
 * its address), so the 「换一家问」 row has an answer to sit under. Kimi's own
 * composer, as strictEditorKimiPage has it.
 */
export const savedKimiPage = strictEditorKimiPage.replace(
  `  const chat = document.getElementById('chat')`,
  `  const chat = document.getElementById('chat')
  if (location.pathname.startsWith('/chat/')) {
    for (const [role, text] of [['user', '什么是潮汐'], ['assistant', '海水在月球引力下的涨落']]) {
      const item = document.createElement('div')
      item.className = 'chat-content-item chat-content-item-' + role
      item.innerHTML = role === 'user' ? '<div class="segment-content-box"></div>' : '<div class="markdown-container"></div>'
      item.firstChild.textContent = text
      chat.append(item)
    }
  }`,
)

// 千问's page as far as the extension can read it: a history list (rows carrying
// the session id), a Slate composer, and the account menu's avatar, which only
// a signed-in page shows (a page with the composer and no avatar reads signed
// out, whatever its rows say).
export const fakeQianwenPage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>千问</title></head>
<body>
<nav>
  <div data-session-id="abc123def" data-session-switch-target="normal"><span>潮汐是怎么形成的</span></div>
  <div data-session-id="def456ghi" data-session-switch-target="normal"><span>所有权是什么</span></div>
  <button type="button" aria-haspopup="menu"><img alt=""><span>账号</span></button>
</nav>
<div data-slate-editor="true" contenteditable="true"></div>
<button aria-label="发送消息">发送</button>
</body></html>`
