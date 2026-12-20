import { useEffect, useState, type ReactNode } from 'react'
import { Layers, History, ArrowUpRight, Sparkles } from 'lucide-react'
import type { ContextSource } from '../../shared/ipc'
import { SITE_ROW_DEFAULT, type Site, type SiteRow } from '../../shared/newtab'
import { platformForHost } from '../../shared/platforms'
import { SiteIcon } from './SiteIcon'

function hostOf(url: string): string {
  return (URL.parse(url)?.hostname ?? url).replace(/^www\./, '')
}

export function AmbientDock({
  recipients,
  recent,
  sources,
  pins,
  siteRow = SITE_ROW_DEFAULT,
  resume,
  summarize,
  children,
}: {
  recent?: () => Promise<Site[]>
  recipients: string
  sources: ContextSource[]
  pins: Site[]
  siteRow?: Pick<SiteRow, 'size' | 'radius'>
  resume?(id: number): void
  summarize(group: ContextSource): void
  children: ReactNode
}) {
  const group = sources.find((s) => s.current && s.group)
  const isChat = (page: Site) => {
    const url = URL.parse(page.url)
    return url && platformForHost(url.hostname) && /\/(c|chat|conversation|session|a\/chat\/s|chat\/share|t)\/.+/.test(url.pathname)
  }
  const chat = sources
    .filter((s) => !s.group)
    .map((s) => s.pages[0])
    .find(isChat)
  const [last, setLast] = useState<Site>()
  useEffect(() => {
    let live = true
    if (!chat && recent) void recent().then((items) => { if (live) setLast(items.find(isChat)) }, () => {})
    return () => {
      live = false
    }
  }, [recent, chat])
  const session = chat ?? (recent ? last : undefined)
  const contents = session && (
    <>
      <span>
        <History />
        继续刚才的对话
      </span>
      <strong>{session.title}</strong>
      <ArrowUpRight />
    </>
  )
  return (
    <>
      <div className="ambient-dock">
        {(session || group) && (
          <div className="dock-cards">
            {chat ? (
              <button type="button" onClick={() => resume?.(chat.id)}>
                {contents}
              </button>
            ) : (
              session && <a href={session.url}>{contents}</a>
            )}
            {group && recipients && (
              <button
                type="button"
                aria-label={`汇总标签组 ${group.title}`}
                title={`${group.title}，发送给 ${recipients}\n${group.pages.map((p) => p.title).join('\n')}`}
                onClick={() => summarize(group)}
              >
                <span>
                  <Layers />
                  活跃标签组，一键提炼
                </span>
                <strong>
                  {group.title}（{group.pages.length} 个已打开页面）
                </strong>
                <Sparkles />
              </button>
            )}
          </div>
        )}
        <nav aria-label="快捷入口" className="pin-gallery" data-icon-size={siteRow.size}>
          {pins.slice(0, 6).map((p) => (
            <a data-over-water="" key={p.url} href={p.url} title={`${p.title} (${hostOf(p.url)})`} aria-label={p.title} className="pin-tile">
              <SiteIcon site={p} size={siteRow.size} radius={siteRow.radius} favicon />
              <span className="pin-title truncate">{p.title}</span>
            </a>
          ))}
        </nav>
      </div>
      {children}
    </>
  )
}
