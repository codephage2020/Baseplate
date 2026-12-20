import { Keyboard } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isMac, withMod } from '../../shared/keys'
import { Button } from '@/components/ui/button'
import { Kbd } from '../Kbd'
import { Section } from './Section'

interface Shortcut {
  keys: string
  what: string
}

/**
 * How a bound shortcut is written to the reader: ⌘⇧K on a Mac, Ctrl+Shift+K
 * elsewhere. Chrome spells the chord for its own platform, so either spelling
 * comes out written the way this system writes it.
 */
export function shortcutLabel(shortcut: string | null, fallback: string): string {
  if (!shortcut) return fallback
  const mac = isMac()
  const written = shortcut
    .replace(/Command|⌘/gi, mac ? '⌘' : 'Ctrl')
    .replace(/Shift|⇧/gi, mac ? '⇧' : 'Shift')
    .replace(/Alt|Option|⌥/gi, mac ? '⌥' : 'Alt')
    .replace(/Ctrl|Control|⌃/gi, mac ? '⌃' : 'Ctrl')
  return mac ? written.replace(/\+/g, '') : written
}

/**
 * How to get around without the mouse. Chrome is the one that knows each key:
 * the command bar's is read from the browser as it has it bound now (it can
 * be rebound), not from what the manifest suggested. 快捷键 opens
 * chrome://extensions/shortcuts, where it is changed.
 */
export function ShortcutsSection() {
  const [barKey, setBarKey] = useState<string | null>(null)
  useEffect(() => {
    void window.newtab.commandShortcut?.().then(setBarKey, () => setBarKey(null))
  }, [])

  const rows: Shortcut[] = [
    { keys: withMod('T'), what: '打开新标签页' },
    { keys: withMod('回车'), what: '用所选搜索引擎搜索网页' },
    { keys: withMod('1–8'), what: '选择第 1–8 条建议' },
    { keys: withMod(','), what: '打开或关闭设置' },
    { keys: withMod('K'), what: '切换新标签页浮层' },
    { keys: isMac() ? '⌥ ↓' : 'Alt+↓', what: '展开或收起网站抽屉' },
    { keys: '↓ ↑', what: '选择搜索建议，回车打开' },
    {
      keys: shortcutLabel(barKey, '未绑定'),
      what: '在任何网页上打开命令栏',
    },
  ]

  return (
    <Section title="快捷键">
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.what} className="flex items-center justify-between gap-4 hairline-b py-2 text-sm">
            <span className="min-w-0">{row.what}</span>
            <Kbd>{row.keys}</Kbd>
          </li>
        ))}
      </ul>
      {window.newtab.openShortcutsPage && (
        <Button variant="outline" size="sm" className="self-start" onClick={() => window.newtab.openShortcutsPage?.()}>
          <Keyboard />
          更改命令栏快捷键
        </Button>
      )}
    </Section>
  )
}
