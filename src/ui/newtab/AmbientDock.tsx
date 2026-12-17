import { useEffect, useState, type ReactNode } from 'react'
import { Layers, History, ArrowUpRight, Sparkles } from 'lucide-react'
import type { ContextSource } from '../../shared/ipc'
import { DEFAULT_SITES, type Site } from '../../shared/newtab'
import { platformForHost } from '../../shared/platforms'
import { Favicon } from './Favicon'

export function monogram(title: string) {
  const known: Record<string, string> = { 知乎: 'ZH', 哔哩哔哩: 'BL', 少数派: 'SP', 掘金: 'JJ', 淘宝: 'TB' }
  if (Object.hasOwn(known, title)) return known[title]
  return (title.match(/[A-Z0-9]/g)?.join('').slice(0, 2) || title.slice(0, 2)).toUpperCase()
}

/** Built-in icon key for a known everyday site, served locally from /sites/<key>.png. */
export function bundledSiteIcon(url: string): string | undefined {
  return DEFAULT_SITES.find((s) => s.url === url)?.icon
}

function hostOf(url: string): string {
  return (URL.parse(url)?.hostname ?? url).replace(/^www\./, '')
}

function PinVisual({ site }: { site: Site }) {
  const [broken, setBroken] = useState(false)
  const key = bundledSiteIcon(site.url)
  if (key && !broken) {
    return (
      <span className="pin-icon" data-has-img="true" aria-hidden="true">
        <img
          src={`/sites/${key}.png`}
          alt=""
          width={20}
          height={20}
          draggable={false}
          className="size-5 object-contain"
          onError={() => setBroken(true)}
        />
      </span>
    )
  }
  if (typeof window !== 'undefined' && typeof window.newtab?.favicon === 'function') {
    return (
      <span className="pin-icon" aria-hidden="true">
        <Favicon url={site.url} size={20} />
      </span>
    )
  }
  return (
    <span className="pin-icon font-mono text-2xs font-bold" aria-hidden="true">
      {monogram(site.title)}
    </span>
  )
}

export function AmbientDock({
  recipients,
  recent,
  sources,
  pins,
  resume,
  summarize,
  children,
}: {
  recent?: () => Promise<Site[]>
  recipients: string
  sources: ContextSource[]
  pins: Site[]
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
        <nav aria-label="快捷入口" className="pin-gallery">
          {pins.slice(0, 6).map((p) => (
            <a data-over-water="" key={p.url} href={p.url} title={p.title} aria-label={p.title} className="pin-tile">
              <div className="pin-tile-top">
                <PinVisual site={p} />
                <ArrowUpRight className="pin-arrow" aria-hidden />
              </div>
              <span className="pin-title truncate">{p.title}</span>
              <span className="pin-host truncate">{hostOf(p.url)}</span>
            </a>
          ))}
        </nav>
      </div>
      {children}
    </>
  )
}
