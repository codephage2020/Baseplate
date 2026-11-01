// @vitest-environment jsdom
// The adapter driving a site's own controls, against a small stand-in for a
// site's model menu (opens on click, strengths on hover), a thinking switch
// and an upload box.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyChoices, attachFiles, clearAttachments, readChoices } from '../src/page/choices'
import type { Selectors } from '../src/shared/selectors'

const base: Selectors = { composer: 'textarea', send: 'button.send', message: '.m', user: '.u' }

/** A menu like Kimi's: models with aria-checked, and a strength submenu opened by hovering. */
function siteMenu(models: string[], efforts: Record<string, string[]>) {
  let model = models[0]
  let effort = efforts[model][0]
  document.body.innerHTML = '<button id="trigger">model</button><textarea></textarea>'
  const close = () => document.querySelectorAll('[role="menu"]').forEach((m) => m.remove())
  document.addEventListener('keydown', (e) => e.key === 'Escape' && close())
  document.getElementById('trigger')!.addEventListener('click', () => {
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    for (const name of models) {
      const item = document.createElement('button')
      item.className = 'model'
      item.setAttribute('aria-checked', String(name === model))
      item.innerHTML = `<span class="name">${name}</span><span>说明</span>`
      item.addEventListener('click', () => {
        model = name
        effort = efforts[name][0]
        close()
      })
      menu.append(item)
    }
    const effortItem = document.createElement('button')
    effortItem.className = 'effort-item'
    effortItem.textContent = '思考强度'
    effortItem.addEventListener('mouseenter', () => {
      const sub = document.createElement('div')
      sub.setAttribute('role', 'menu')
      for (const name of efforts[model]) {
        const option = document.createElement('button')
        option.className = 'effort'
        option.setAttribute('aria-checked', String(name === effort))
        option.textContent = name
        option.addEventListener('click', () => {
          effort = name
          close()
        })
        sub.append(option)
      }
      document.body.append(sub)
    })
    menu.append(effortItem)
    document.body.append(menu)
  })
  return { state: () => ({ model, effort }) }
}

const menuSel: Selectors = {
  ...base,
  menu: '#trigger',
  model: '.model',
  modelName: '.name',
  effortMenu: '.effort-item',
  effort: '.effort',
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('a model menu', () => {
  it('reads the models, the strengths the current one offers, and what is picked', async () => {
    siteMenu(['快速', 'K3'], { 快速: ['标准', '进阶'], K3: ['标准', '进阶', '极致'] })
    expect(await readChoices(menuSel)).toEqual({
      models: [
        { id: '快速', name: '快速' },
        { id: 'K3', name: 'K3' },
      ],
      model: '快速',
      efforts: [
        { id: '标准', name: '标准' },
        { id: '进阶', name: '进阶' },
      ],
      effort: '标准',
      files: false,
    })
    expect(document.querySelector('[role="menu"]')).toBeNull() // left closed
  })

  it('reads the strengths of another model after picking it', async () => {
    const site = siteMenu(['快速', 'K3'], { 快速: ['标准'], K3: ['标准', '极致'] })
    expect((await readChoices(menuSel, 'K3')).efforts.map((e) => e.id)).toEqual(['标准', '极致'])
    expect(site.state().model).toBe('K3')
  })

  it('picks a model and a strength', async () => {
    const site = siteMenu(['快速', 'K3'], { 快速: ['标准'], K3: ['标准', '极致'] })
    await applyChoices(menuSel, { model: 'K3', effort: '极致' })
    expect(site.state()).toEqual({ model: 'K3', effort: '极致' })
  })

  it('says which choice the site does not have', async () => {
    siteMenu(['快速'], { 快速: ['标准'] })
    await expect(applyChoices(menuSel, { effort: '极致' })).rejects.toThrow('没找到思考强度「极致」')
  })
})

describe('a thinking switch', () => {
  const sel: Selectors = { ...base, thinkingToggle: 'button[aria-pressed]', thinkingLabel: '思考', thinkingOn: '[aria-pressed="true"]' }
  const page = (pressed: boolean) => {
    document.body.innerHTML = `<button aria-pressed="false">搜索</button><button aria-pressed="${pressed}">思考</button>`
    const toggle = document.querySelectorAll('button')[1]
    toggle.addEventListener('click', () => toggle.setAttribute('aria-pressed', String(toggle.getAttribute('aria-pressed') !== 'true')))
    return toggle
  }

  it('reads as off or on, by its label', async () => {
    page(true)
    expect(await readChoices(sel)).toMatchObject({ efforts: [{ id: 'off' }, { id: 'on', name: '思考' }], effort: 'on' })
  })

  it('is pressed only when it is not already as asked', async () => {
    const toggle = page(false)
    await applyChoices(sel, { effort: 'off' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    await applyChoices(sel, { effort: 'on' })
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
  })
})

describe('attaching files', () => {
  const sel: Selectors = { ...base, fileInput: 'input[type=file]', uploading: '.card.busy', attached: '.card.done', attachmentRemove: '.card .remove' }

  /** An upload box: each file gets a card, busy for a while, then done. */
  function uploadBox(ms: number) {
    document.body.innerHTML = '<input type="file"><div id="cards"></div><button class="send">发送</button>'
    const input = document.querySelector('input')!
    let picked: File[] = []
    Object.defineProperty(input, 'files', { get: () => picked, set: (list: File[]) => (picked = [...list]) })
    input.addEventListener('change', () => {
      for (const f of picked) {
        const card = document.createElement('div')
        card.className = 'card busy'
        card.innerHTML = `${f.name}<span class="remove"></span>`
        card.querySelector('.remove')!.addEventListener('click', () => card.remove())
        document.getElementById('cards')!.append(card)
        setTimeout(() => (card.className = 'card done'), ms)
      }
    })
  }

  beforeEach(() => {
    // jsdom has no DataTransfer.
    vi.stubGlobal(
      'DataTransfer',
      class {
        private list: File[] = []
        items = { add: (f: File) => this.list.push(f) }
        get files() {
          return this.list
        }
      },
    )
  })

  it('waits for every file to finish uploading, even when the send button never waits', async () => {
    // Longer than the settle the wait gives any upload, so only the markers can hold it.
    uploadBox(3_000)
    await attachFiles(sel, [{ name: 'a.txt', type: 'text/plain', data: new Uint8Array([1]) }], () => true, 10_000)
    expect(document.querySelectorAll('.card.done')).toHaveLength(1)
  })

  it('gives up on an upload that never finishes', async () => {
    uploadBox(60_000)
    await expect(attachFiles(sel, [{ name: 'a.txt', type: '', data: new Uint8Array([1]) }], () => true, 1_500)).rejects.toThrow(
      '附件没有上传完',
    )
  })

  it('clears files left in the draft', async () => {
    uploadBox(0)
    await attachFiles(sel, [{ name: 'old.txt', type: '', data: new Uint8Array([1]) }], () => true, 5_000)
    await clearAttachments(sel)
    expect(document.querySelectorAll('.card')).toHaveLength(0)
  })
})
