import { Keyboard, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { COMMAND_BAR_KEYS } from '../../shared/command-bar'
import { isMac, withMod } from '../../shared/keys'
import { Button } from '@/components/ui/button'
import { Kbd } from '../Kbd'
import { Panel } from '../Panel'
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
    { keys: withMod('T'), what: '新标签页：问 AI、打开网址或搜索' },
    { keys: withMod('回车'), what: '用浏览器的默认搜索引擎搜索' },
    { keys: withMod('1–8'), what: '打开输入框下面对应的那一行' },
    { keys: '↓ ↑', what: '选输入框下面的一行，回车打开' },
    {
      keys: shortcutLabel(barKey, isMac() ? '⌘⇧K' : COMMAND_BAR_KEYS.other),
      what: '在任何网页上打开命令栏',
    },
  ]

  return (
    <Section title="快捷键" hint="在浏览器里；命令栏的那个可以改。">
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.what} data-slot="panel" className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2 text-sm">
            <span className="min-w-0">{row.what}</span>
            <Kbd>{row.keys}</Kbd>
          </li>
        ))}
      </ul>
      <Panel>
        <Button variant="outline" size="sm" onClick={() => window.newtab.openShortcutsPage?.()}>
          <Keyboard />
          打开 chrome://extensions/shortcuts
        </Button>
      </Panel>
      <Panel>
        <Button variant="outline" size="sm" onClick={() => window.newtab.openOptionsPage?.()}>
          <Settings2 />
          在标签页里打开设置
        </Button>
      </Panel>
    </Section>
  )
}
