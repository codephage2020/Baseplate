// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFS, type NewTabApi } from '../../src/shared/newtab'
import { SITE_PLATFORMS } from '../../src/shared/platforms'
import { NewTabContext } from '../../src/ui/newtab/context'
import { createNewTabStore } from '../../src/ui/newtab/store'
import { SettingsContent } from '../../src/ui/SettingsView'
import { fakeNewTab, installFakeApi } from './fake-api'

/** Settings as the new tab shows them, on the page's browser features; `section` opened. */
async function renderSettings(section = 'AI 平台', api: NewTabApi = fakeNewTab({})) {
  window.newtab = api
  // The page around Settings reads the saved prefs.
  const store = createNewTabStore(api)
  await store.getState().load()
  render(
    <NewTabContext.Provider value={{ api, store }}>
      <SettingsContent platforms={SITE_PLATFORMS} favicons={{}} />
    </NewTabContext.Provider>,
  )
  fireEvent.click(screen.getByRole('button', { name: section }))
  return api
}

describe('Settings: a site', () => {
  it('opens its page, and asks for nothing else', async () => {
    const { api } = installFakeApi()
    await renderSettings()
    fireEvent.click(await screen.findByRole('button', { name: '打开 DeepSeek 网页' }))
    expect(api.openInWeb).toHaveBeenCalledWith('deepseek', '')
    expect(screen.queryByRole('button', { name: 'API' })).toBeNull()
    expect(screen.queryByLabelText('DeepSeek API Key')).toBeNull()
    expect(screen.queryByRole('button', { name: '新增提供商' })).toBeNull()
  })
})

describe('Settings: Esc in a form', () => {
  /** Esc in `field`: whether it got past the form to the sheet Settings is in (Base UI hears it on the document). */
  function escape(field: HTMLElement) {
    const sheet = vi.fn()
    document.addEventListener('keydown', sheet)
    fireEvent.keyDown(field, { key: 'Escape' })
    document.removeEventListener('keydown', sheet)
    return sheet.mock.calls.length > 0
  }

  it('cancels adding a search prefix, and leaves Settings open', async () => {
    installFakeApi()
    await renderSettings('搜索')
    fireEvent.click(await screen.findByRole('button', { name: '添加前缀' }))
    fireEvent.change(screen.getByLabelText('前缀'), { target: { value: 'gh' } })
    expect(escape(screen.getByLabelText('前缀'))).toBe(false)
    expect(screen.queryByLabelText('前缀')).toBeNull()
    expect(screen.getByRole('button', { name: '添加前缀' })).toBeTruthy()
  })
})

describe('Settings: platform prefs', () => {
  it('keeps the last platform enabled until another is turned on', async () => {
    installFakeApi()
    const api = fakeNewTab({})
    await api.setPlatformPrefs({ disabled: SITE_PLATFORMS.map((p) => p.id).filter((id) => id !== 'kimi') })
    await renderSettings('AI 平台', api)
    const kimi = await screen.findByRole('switch', { name: '使用 Kimi' })
    expect(kimi.hasAttribute('data-disabled')).toBe(true)
    fireEvent.click(screen.getByRole('switch', { name: '使用 Claude' }))
    await waitFor(() => expect(kimi.hasAttribute('data-disabled')).toBe(false))
  })

  it('shows a switch back as it was when it could not be saved', async () => {
    installFakeApi()
    const page = fakeNewTab({})
    page.setPlatformPrefs = vi.fn(async () => {
      throw new Error('QUOTA_BYTES_PER_ITEM quota exceeded')
    })
    await renderSettings('AI 平台', page)
    const kimi = await screen.findByRole('switch', { name: '使用 Kimi' })
    expect(kimi.getAttribute('aria-checked')).toBe('true')
    await act(async () => fireEvent.click(kimi))
    await waitFor(() => expect(screen.getByRole('switch', { name: '使用 Kimi' }).getAttribute('aria-checked')).toBe('true'))
  })
})

describe('Settings: what cannot be taken back is asked first', () => {
  /** Opens the question with `name`, cancels it, opens it again and confirms. */
  async function cancelThenConfirm(name: string, question: string, confirm: string, done: () => void) {
    fireEvent.click(await screen.findByRole('button', { name }))
    expect(screen.getByRole('alertdialog').textContent).toContain(question)
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    done()
    fireEvent.click(screen.getAllByRole('button', { name })[0])
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: confirm }).at(-1)!))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  }

  it('removing the picture, and deleting one kept in the library', async () => {
    installFakeApi()
    const page = fakeNewTab({ backdrop: 'picture', picture: { source: 'upload', link: null } }, 'blob:mine')
    page.pictureLibrary = async () => [{ id: 'library:1:海边', at: 1, title: '海边' }]
    page.setBackground = vi.fn(async () => {})
    page.removePicture = vi.fn(async () => {})
    await renderSettings('外观', page)
    await cancelThenConfirm('移除', '移除现在的图？', '移除', () => expect(page.setBackground).not.toHaveBeenCalled())
    expect(page.setBackground).toHaveBeenCalledWith(null)
    await cancelThenConfirm('删掉 海边', '从图库删掉「海边」？', '删掉', () => expect(page.removePicture).not.toHaveBeenCalled())
    expect(page.removePicture).toHaveBeenCalledWith('library:1:海边')
  })
})

describe('Settings layout', () => {
  it('keeps one section on show, named as the user names the thing', async () => {
    installFakeApi()
    await renderSettings()
    const nav = screen.getByRole('navigation', { name: '设置分类' })
    const names = [...nav.querySelectorAll('button')].map((b) => b.textContent)
    expect(names).toEqual(['外观', '新标签页', '常用网址', '搜索', 'AI 平台', '快捷键', '关于'])
    expect(nav.querySelector('[aria-current="page"]')!.textContent).toBe('AI 平台')
    fireEvent.click(screen.getByRole('button', { name: '快捷键' }))
    expect(await screen.findByText('在任何网页上打开命令栏')).toBeTruthy()
    expect(nav.querySelector('[aria-current="page"]')!.textContent).toBe('快捷键')
  })

  it('groups clock styling under focus mode and leaves the home visibility switches independent', async () => {
    installFakeApi()
    const page = await renderSettings('新标签页')
    expect(screen.queryByRole('button', { name: /往上移|往下移/ })).toBeNull()
    const summary = screen.getByText('专注模式时钟')
    expect(summary.closest('details')?.open).toBe(false)
    fireEvent.click(summary)
    fireEvent.click(screen.getByRole('button', { name: '竖排' }))
    await waitFor(async () => expect((await page.prefs()).clock.face).toBe('stacked'))
    fireEvent.click(screen.getByText('显示时间和问候'))
    await waitFor(() => expect(screen.queryByText('专注模式时钟')).toBeNull())
    expect(screen.getByRole('switch', { name: '显示常用网址' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '常用网址' }))
    expect(screen.queryByRole('group', { name: '每行几个' })).toBeNull()
  })

  it('opens on the page\'s look, and the bookmarks row\'s own settings sit with the rows', async () => {
    installFakeApi()
    const api = await renderSettings('外观')
    expect(screen.getByRole('heading', { level: 2, name: '外观' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '新标签页' }))
    // The rows are here, and the bookmarks row's look with them — while the
    // row is on. Off, the choice is not offered: nothing would show it.
    expect(screen.getByRole('switch', { name: '显示书签' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByRole('group', { name: '书签的样子' })).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: '显示书签' }))
    await waitFor(() => expect(screen.getByRole('group', { name: '书签的样子' })).toBeTruthy())
    // A bookmarks row turned on with no view picked would show nothing; the
    // bar is chosen with the switch, so the switch alone is enough.
    await waitFor(async () => expect((await api.prefs()).bookmarks).toBe('bar'))
    // The sites row's own settings are their own section, with no bookmarks in it.
    fireEvent.click(screen.getByRole('button', { name: '常用网址' }))
    expect(screen.getByRole('group', { name: '常用网站的个数' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: '书签的样子' })).toBeNull()
  })
})

describe('Settings: 常用网址', () => {
  it('previews the first visible sites at the chosen size and shape, including name visibility', async () => {
    installFakeApi()
    const page = await renderSettings('常用网址', fakeNewTab({
      customSites: [{ title: '我的博客', url: 'https://blog.example/' }],
      hiddenSites: ['https://github.com/'],
    }))
    const preview = screen.getByRole('group', { name: '图标预览' })
    expect(within(preview).getByText('我的博客')).toBeTruthy()
    expect(within(preview).queryByText('GitHub')).toBeNull()
    const icon = preview.querySelector('img')!
    expect(icon.getAttribute('src')).toBe('/sites/zh.png')
    expect(icon.width).toBe(24)
    fireEvent.click(screen.getByRole('button', { name: '大' }))
    fireEvent.click(screen.getByRole('button', { name: '圆形' }))
    expect(icon.width).toBe(30)
    expect(icon.parentElement?.style.width).toBe('56px')
    expect(icon.parentElement?.classList.contains('rounded-full')).toBe(true)
    fireEvent.click(screen.getByRole('switch', { name: '显示网站名称' }))
    expect(within(preview).queryByText('我的博客')).toBeNull()
    await waitFor(async () => expect((await page.prefs()).siteRow).toMatchObject({ size: 'large', radius: 'round', showNames: false }))
  })
})

describe('Settings: 外观', () => {
  it('previews all six backgrounds, follows the theme and remembers the selected one', async () => {
    installFakeApi()
    const page = await renderSettings('外观', fakeNewTab({ theme: 'light', backdrop: 'wave' }, 'blob:my-picture'))
    const group = within(screen.getByRole('group', { name: '背景' }))
    const option = (name: string) => group.getByRole('button', { name })
    const image = (name: string) => option(name).querySelector('img')?.getAttribute('src')
    expect(group.getAllByRole('button')).toHaveLength(6)
    expect(image('光韵')).toBe('/previews/wave-light.webp')
    expect(image('图片')).toBe('blob:my-picture')
    fireEvent.click(screen.getByRole('button', { name: '深色' }))
    expect(image('山湖')).toBe('/alpine-night.webp')
    expect(image('ASCII 动画')).toBe('/previews/ocean-dark.webp')
    fireEvent.click(option('山湖'))
    expect(group.getAllByRole('button', { pressed: true })).toEqual([option('山湖')])
    await waitFor(async () => expect((await page.prefs()).backdrop).toBe('alpine'))
  })

  it('has no choice of which marks are drawn, and none of the style either', async () => {
    installFakeApi()
    await renderSettings('外观')
    // The style is one interface now: no 样式 field, no ASCII/普通 pair.
    expect(screen.queryByText('样式')).toBeNull()
    expect(screen.queryByRole('button', { name: 'ASCII' })).toBeNull()
    expect(screen.queryByRole('button', { name: '普通' })).toBeNull()
    // Marks follow the platforms asked; there is no separate control for them.
    expect(screen.queryByText('水面的图案')).toBeNull()
    expect(screen.queryAllByRole('checkbox')).toEqual([])
  })

  it('sets the ASCII water\'s fish, surface and click, and offers them only for the water', async () => {
    installFakeApi()
    const api = await renderSettings('外观', fakeNewTab({ backdrop: 'ocean' }))
    const group = (name: string) => screen.getByRole('group', { name })
    const level = (field: string, name: string) => within(group(field)).getByRole('button', { name })
    await waitFor(() => expect(level('鱼群', '适中').getAttribute('aria-pressed')).toBe('true'))
    fireEvent.click(level('鱼群', '无'))
    await waitFor(async () => expect((await api.prefs()).ocean).toEqual({ fish: 0, surface: 2, splash: 2 }))
    fireEvent.click(level('水面', '汹涌'))
    await waitFor(async () => expect((await api.prefs()).ocean).toEqual({ fish: 0, surface: 3, splash: 2 }))
    fireEvent.click(level('点击效果', '轻'))
    await waitFor(async () => expect((await api.prefs()).ocean).toEqual({ fish: 0, surface: 3, splash: 1 }))
    await waitFor(() => expect(level('点击效果', '轻').getAttribute('aria-pressed')).toBe('true'))
    fireEvent.click(screen.getByRole('button', { name: '纯色' }))
    await waitFor(() => expect(screen.queryByRole('group', { name: '鱼群' })).toBeNull())
  })

  it('says why a picture link brought no picture, and that the worker never answered', async () => {
    installFakeApi()
    const api = await renderSettings('外观', fakeNewTab({ backdrop: 'picture', picture: { source: 'link', link: null } }))
    api.refreshPicture = vi
      .fn<typeof api.refreshPicture>()
      .mockResolvedValueOnce({ ok: false, error: '这个地址给的不是图片' })
      .mockRejectedValueOnce(new Error('refreshPicture: no answer'))
      .mockResolvedValueOnce({ ok: true, fetched: true })
    const use = async (link: string) => {
      fireEvent.change(await screen.findByLabelText('图片链接'), { target: { value: link } })
      fireEvent.click(screen.getByRole('button', { name: '应用' }))
    }
    await use('https://example.com/page.html')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('没换成：这个地址给的不是图片'))
    await use('https://example.com/other.jpg')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('没换成：refreshPicture: no answer'))
    await use('https://example.com/photo.jpg')
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })
})

describe('Settings: 搜索, the rows under the box', () => {
  it('lists every source, all on, and turns one off on its own', async () => {
    installFakeApi()
    const api = await renderSettings('搜索')
    const row = (name: string) => within(screen.getByRole('group', { name: '搜索建议来源' })).getByRole('switch', { name })
    for (const name of ['打开的标签页', '书签', '历史记录', '常用网站', '搜索引擎联想'])
      await waitFor(() => expect(row(name).getAttribute('aria-checked')).toBe('true'))
    fireEvent.click(row('搜索引擎联想'))
    await waitFor(async () =>
      expect((await api.prefs()).box).toEqual({ ...DEFAULT_PREFS.box, engine: false }),
    )
  })

})

describe('Settings: 搜索, the engine a plain Enter asks', () => {
  it('names the engine, and remembers the choice', async () => {
    installFakeApi()
    const api = await renderSettings('搜索')
    // The browser's own is the choice as made: Chrome never says which it is,
    // so the first search's landing is what learns it.
    expect(screen.getByRole('button', { name: '浏览器默认' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '必应' }))
    await waitFor(async () => expect((await api.prefs()).searchEngine).toBe('bing'))
    fireEvent.click(screen.getByRole('button', { name: '浏览器默认' }))
    await waitFor(async () => expect((await api.prefs()).searchEngine).toBe('browser'))
  })
})

describe('Settings: 关于, the backup file', () => {
  const choose = (file: File) => fireEvent.change(screen.getByLabelText('选择备份文件'), { target: { files: [file] } })

  it('exports one file, named for the day', async () => {
    installFakeApi()
    const api = await renderSettings('关于')
    URL.createObjectURL = vi.fn(() => 'blob:backup')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '导出' })))
    expect(api.exportBackup).toHaveBeenCalled()
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toMatch(/^baseplate-\d{4}-\d{2}-\d{2}\.json$/)
    // The download is the feedback: no note saying it went.
    expect(screen.queryByRole('status')).toBeNull()
    click.mockRestore()
  })

  it('asks before a backup replaces the settings', async () => {
    installFakeApi()
    const api = await renderSettings('关于')
    // The page reloads after a successful import (jsdom has none to give it).
    vi.mocked(api.importBackup).mockReturnValueOnce(new Promise(() => {}))
    const file = new File(['{}'], 'baseplate.json')
    await act(async () => choose(file))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('用备份里的设置替换现在的？')
    expect(api.importBackup).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: '替换设置' })))
    expect(api.importBackup).toHaveBeenCalledWith(file)
  })

  it('says why a file was refused', async () => {
    installFakeApi()
    const api = await renderSettings('关于')
    vi.mocked(api.importBackup).mockRejectedValueOnce(new Error('这不是 Baseplate 导出的备份'))
    await act(async () => choose(new File(['x'], 'x.txt')))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: '替换设置' })))
    expect((await screen.findByRole('alert')).textContent).toBe('没能导入：这不是 Baseplate 导出的备份')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

describe('Settings in its narrow column', () => {
  it('names the open section once, above its settings', async () => {
    installFakeApi()
    await renderSettings('外观')
    // The column's own header says which section this is, once: the section
    // inside does not say it again.
    const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings().filter((t) => t === '外观')).toHaveLength(1)
    // Changing the section changes the header with it.
    fireEvent.click(screen.getByRole('button', { name: '快捷键' }))
    expect(await screen.findByRole('heading', { level: 2, name: '快捷键' })).toBeTruthy()
  })
})
