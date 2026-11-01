// Driving a site's own controls for a new chat: its model menu, thinking
// strength and file upload. Plain DOM, so tests can run it.
import type { PageChoices, PageFile } from '../shared/adapter'
import type { Selectors } from '../shared/selectors'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** An element's first line of text: a menu item's name, without its description. */
/** An element's first line of text, without icon-font glyphs (Claude's menus start with one). */
const firstLine = (el: Element) =>
  ((el as HTMLElement).innerText ?? el.textContent ?? '')
    .replace(ICON_GLYPHS, '')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? ''

const isChecked = (el: Element) => el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true'

const MENU_SETTLE_MS = 400

const menus = () => [...document.querySelectorAll('[role="menu"], [role="listbox"]')]

/** A click as a pointer makes it: menus built on pointer events need the whole sequence. */
function press(el: Element): void {
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }))
  }
  ;(el as HTMLElement).click()
}

/** The pointer moving onto an element, each event as the browser sends it (enter doesn't bubble). */
function hover(el: Element): void {
  for (const type of ['pointerover', 'pointerenter', 'pointermove']) {
    el.dispatchEvent(new PointerEvent(type, { bubbles: type !== 'pointerenter', pointerType: 'mouse' }))
  }
  for (const type of ['mouseover', 'mouseenter', 'mousemove']) {
    el.dispatchEvent(new MouseEvent(type, { bubbles: type !== 'mouseenter' }))
  }
}

/** The first menu that wasn't open before, once it shows. */
async function newMenu(before: Set<Element>, ms = 2_000): Promise<Element | null> {
  for (let waited = 0; waited <= ms; waited += 100) {
    const menu = menus().find((m) => !before.has(m) && m.isConnected)
    if (menu) return menu
    await sleep(100)
  }
  return null
}

async function closeMenus(): Promise<void> {
  for (let i = 0; i < 3 && menus().length > 0; i++) {
    ;(document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
    )
    await sleep(150)
  }
}

async function openMenu(sel: Selectors): Promise<Element | null> {
  // The menu's button can render a beat after the composer.
  let trigger = sel.menu ? document.querySelector(sel.menu) : null
  for (let waited = 0; sel.menu && !trigger && waited < 5_000; waited += 200) {
    await sleep(200)
    trigger = document.querySelector(sel.menu)
  }
  if (!trigger) return null
  const before = new Set(menus())
  press(trigger)
  const menu = await newMenu(before)
  // Menus animate in; their items ignore the pointer until they settle.
  if (menu) await sleep(MENU_SETTLE_MS)
  return menu
}

const modelName = (el: Element, sel: Selectors) =>
  ((sel.modelName ? el.querySelector(sel.modelName)?.textContent : null) ?? firstLine(el)).trim()

async function openEffortMenu(menu: Element, sel: Selectors): Promise<Element | null> {
  const item = [...menu.querySelectorAll(sel.effortMenu!)].find(
    (e) => !sel.effortMenuLabel || firstLine(e).startsWith(sel.effortMenuLabel),
  )
  if (!item) return null
  const before = new Set(menus())
  // Submenus open on hover on some sites, on a click on others.
  hover(item)
  const sub = await newMenu(before, 1_000)
  if (sub) return sub
  press(item)
  return newMenu(before, 1_000)
}

/** The thinking switch, given a moment to render after the composer. */
async function waitForToggle(sel: Selectors, ms = 5_000): Promise<Element | null> {
  for (let waited = 0; waited <= ms; waited += 200) {
    const toggle = thinkingToggle(sel)
    if (toggle) return toggle
    await sleep(200)
  }
  return null
}

function thinkingToggle(sel: Selectors): Element | null {
  return (
    [...document.querySelectorAll(sel.thinkingToggle!)].find(
      (e) => !sel.thinkingLabel || firstLine(e).includes(sel.thinkingLabel),
    ) ?? null
  )
}

const OFF = { id: 'off', name: '不思考' }

/** What the site's controls offer now; with `model`, after picking that model. */
/** Icon-font glyphs a site's label carries instead of text (a sparkle, a chevron). */
const ICON_GLYPHS = /[\uE000-\uF8FF\u200B-\u200D\uFEFF]/g

export async function readChoices(sel: Selectors, model?: string): Promise<PageChoices> {
  const files = Boolean(sel.fileInput && document.querySelector(sel.fileInput))
  if (sel.thinkingToggle) {
    const toggle = thinkingToggle(sel)
    if (!toggle) return { models: [], efforts: [], files }
    const on = { id: 'on', name: sel.thinkingLabel ?? '思考' }
    return { models: [], efforts: [OFF, on], effort: toggle.matches(sel.thinkingOn ?? '[aria-pressed="true"]') ? 'on' : 'off', files }
  }
  if (!sel.menu || !sel.model) return { models: [], efforts: [], files }
  try {
    let menu = await openMenu(sel)
    if (!menu) return { models: [], efforts: [], files }
    if (model) {
      const item = [...menu.querySelectorAll(sel.model)].find((e) => modelName(e, sel) === model)
      if (item && !isChecked(item)) {
        press(item)
        await sleep(500)
        await closeMenus()
        menu = await openMenu(sel)
        if (!menu) return { models: [], efforts: [], files }
      }
    }
    let items = [...menu.querySelectorAll(sel.model)]
    // Right after a page loads, its menu may list only the current model.
    for (let tries = 0; items.length < 2 && tries < 3; tries++) {
      await closeMenus()
      await sleep(1_000)
      menu = await openMenu(sel)
      if (!menu) return { models: [], efforts: [], files }
      items = [...menu.querySelectorAll(sel.model)]
    }
    const choices: PageChoices = {
      models: items.map((e) => ({ id: modelName(e, sel), name: modelName(e, sel) })),
      model: items.filter(isChecked).map((e) => modelName(e, sel))[0],
      efforts: [],
      files,
    }
    const sub = sel.effortMenu && sel.effort ? await openEffortMenu(menu, sel) : null
    if (sub) {
      const efforts = [...sub.querySelectorAll(sel.effort!)]
      choices.efforts = efforts.map((e) => ({ id: firstLine(e), name: firstLine(e) }))
      choices.effort = efforts.filter(isChecked).map(firstLine)[0]
    }
    return choices
  } finally {
    await closeMenus()
  }
}

/** Picks a model and thinking strength in the site's controls; says what it couldn't find. */
export async function applyChoices(sel: Selectors, options: { model?: string; effort?: string }): Promise<boolean> {
  if (!options.model && !options.effort) return true
  if (sel.thinkingToggle) {
    if (!options.effort) return true
    const toggle = await waitForToggle(sel)
    if (!toggle) throw new Error('没找到思考开关')
    if (toggle.matches(sel.thinkingOn ?? '[aria-pressed="true"]') !== (options.effort === 'on')) press(toggle)
    return true
  }
  if (!sel.menu || !sel.model) throw new Error('这个网站没有模型菜单')
  try {
    let menu = await openMenu(sel)
    if (!menu) throw new Error('打不开模型菜单')
    if (options.model) {
      const find = (m: Element) => [...m.querySelectorAll(sel.model!)].find((e) => modelName(e, sel) === options.model)
      let item = find(menu)
      // Right after a page loads, its menu may list only the current model.
      for (let tries = 0; !item && tries < 5; tries++) {
        await closeMenus()
        await sleep(1_000)
        menu = await openMenu(sel)
        item = menu ? find(menu) : undefined
      }
      if (!item) throw new Error(`没找到模型「${options.model}」`)
      if (!isChecked(item)) {
        press(item)
        await sleep(500)
        await closeMenus()
        if (options.effort) menu = await openMenu(sel)
      }
    }
    if (options.effort) {
      if (!menu?.isConnected) menu = await openMenu(sel)
      const sub = menu && sel.effortMenu && sel.effort ? await openEffortMenu(menu, sel) : null
      const item = sub ? [...sub.querySelectorAll(sel.effort!)].find((e) => firstLine(e) === options.effort) : null
      if (!item) throw new Error(`没找到思考强度「${options.effort}」`)
      if (!isChecked(item)) press(item)
      await sleep(300)
    }
    return true
  } finally {
    await closeMenus()
  }
}

/** Removes files a site kept in its composer's draft (from a send that never went). */
export async function clearAttachments(sel: Selectors): Promise<boolean> {
  if (!sel.attachmentRemove) return true
  for (let round = 0; round < 20; round++) {
    const remove = document.querySelector(sel.attachmentRemove)
    if (!remove) return true
    press(remove)
    await sleep(200)
  }
  throw new Error('清不掉草稿里的附件')
}

/**
 * Hands files to the page's upload input, as a file picker would, then waits
 * until nothing is uploading and the send button is enabled.
 */
export async function attachFiles(
  sel: Selectors,
  files: PageFile[],
  sendReady: () => boolean,
  timeoutMs = 120_000,
): Promise<boolean> {
  const input = sel.fileInput ? document.querySelector<HTMLInputElement>(sel.fileInput) : null
  if (!input) throw new Error('没找到网页的上传入口')
  const count = (selector?: string) => (selector ? document.querySelectorAll(selector).length : 0)
  const doneBefore = count(sel.attached)
  const transfer = new DataTransfer()
  for (const f of files) transfer.items.add(new File([new Uint8Array(f.data)], f.name, { type: f.type }))
  input.files = transfer.files
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await sleep(500)
  let readySince = 0
  for (let waited = 0; waited < timeoutMs; waited += 250) {
    const ready =
      (!sel.uploading || !document.querySelector(sel.uploading)) &&
      (!sel.attached || count(sel.attached) >= doneBefore + files.length) &&
      sendReady()
    if (!ready) readySince = 0
    else if (!readySince) readySince = Date.now()
    else if (Date.now() - readySince >= 1_500) return true
    await sleep(250)
  }
  throw new Error('附件没有上传完')
}
