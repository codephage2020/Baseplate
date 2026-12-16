import { useEffect, useState, type ReactNode } from 'react'
import { Layers, MessagesSquare } from 'lucide-react'
import type { ContextSource } from '../../shared/ipc'
import type { Site } from '../../shared/newtab'
import { platformForHost } from '../../shared/platforms'
import { Favicon } from './Favicon'

export function AmbientDock({ recipients, recent, sources, pins, resume, summarize, children }: {
  recent?: () => Promise<Site[]>
  recipients: string
  sources: ContextSource[]
  pins: Site[]
  resume?(id: number): void
  summarize(group: ContextSource): void
  children: ReactNode
}) {
  const group = sources.find(s => s.current && s.group)
  const isChat = (page: Site) => {
    const url = URL.parse(page.url)
    return url && platformForHost(url.hostname) && /\/(c|chat|conversation|session|a\/chat\/s|chat\/share|t)\/.+/.test(url.pathname)
  }
  const chat = sources.filter(s => !s.group).map(s => s.pages[0]).find(isChat)
  const [last, setLast] = useState<Site>()
  useEffect(() => {
    let live = true
    if (!chat && recent) void recent().then(items => { if (live) setLast(items.find(isChat)) }, () => {})
    return () => { live = false }
  }, [recent, chat])
  const action = 'flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs hover:bg-muted'
  return <div className="absolute inset-x-0 bottom-2 mx-auto flex w-fit max-w-[96%] items-center rounded-full border border-glass-border bg-glass-strong px-1.5 py-1 shadow-float backdrop-blur-xl">
    <div className="flex min-w-0 items-center overflow-x-auto">
      {chat && <button className={action} title={chat.title} onClick={() => resume?.(chat.id)}><MessagesSquare size={15}/>续聊<span className="max-w-28 truncate max-sm:hidden">{chat.title}</span></button>}
      {!chat && recent && last && <a className={action} href={last.url} title={last.title}><MessagesSquare size={15}/>续聊<span className="max-w-28 truncate max-sm:hidden">{last.title}</span></a>}
      {group && recipients && <button className={action} title={group.title + ' · 发送给 ' + recipients + '\n' + group.pages.map(p => p.title).join('\n')} onClick={() => summarize(group)}><Layers size={15}/>汇总标签组 · {group.pages.length}</button>}
      {pins.slice(0, 6).map(p => <a key={p.url} href={p.url} title={p.title} aria-label={p.title} className="shrink-0 rounded-full p-2 transition-transform hover:-translate-y-0.5 hover:bg-muted motion-reduce:transition-none"><Favicon url={p.url} size={16}/></a>)}
    </div>
    {children}
  </div>
}
