import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy, Plus, Sparkles, Zap } from 'lucide-react'
import type { NewTabApi, PanelReply } from '../../shared/newtab'
import { platformColor } from '../../shared/box-query'
import type { Platform } from '../../shared/platforms'

export function ReplyStage({
  api,
  id,
  asked,
  platforms,
  close,
  compare,
  question,
}: {
  api: NewTabApi
  question: string
  id: string
  asked: string[]
  platforms: readonly Platform[]
  close(): void
  compare(id: string): void
}) {
  const [rows, setRows] = useState<PanelReply[]>([])
  const [judge, setJudge] = useState(platforms.find((p) => !asked.includes(p.id))?.id ?? asked[0])
  const [status, setStatus] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [revision, setRevision] = useState(0)
  const [retry, setRetry] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const deadline = Date.now() + 300_000
    const poll = async () => {
      try {
        const replies = await api.panelReplies!(id)
        if (!live) return
        setRows(replies)
        if (replies.length && replies.every((row) => row.done)) return
        if (Date.now() > deadline) throw Error('读取超时')
        timer = setTimeout(poll, 750)
      } catch (e) {
        if (live) {
          setStatus(String(e))
          setRetry(true)
        }
      }
    }
    void poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [api, id, revision])

  const review = async () => {
    setReviewing(true)
    setStatus('正在汇总各平台回复…')
    try {
      setStatus(await api.reviewPanels!(id, judge))
      setRevision((n) => n + 1)
    } catch (e) {
      setStatus(String(e))
    } finally {
      setReviewing(false)
    }
  }

  const copyReply = (key: string, text: string) => {
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopiedKey(key)
        setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500)
      },
      () => setStatus('复制失败'),
    )
  }

  const second = platforms.find((p) => !asked.includes(p.id))

  return (
    <section className="reply-stage" aria-label="模型回复">
      <div className="mb-4 flex flex-wrap items-center gap-2.5 text-xs">
        <button type="button" className="reply-toolbar-btn" onClick={close}>
          <ArrowLeft size={13} />
          返回首页
        </button>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{question}</span>
        {asked.length === 1 && second && (
          <button type="button" disabled={!rows[0]?.done} className="reply-toolbar-btn ml-auto" onClick={() => compare(second.id)}>
            <Plus size={13} />
            拉 {second.name} 对比
          </button>
        )}
        {asked.length > 1 && (
          <>
            <select aria-label="裁判模型" className="ml-auto" value={judge} onChange={(e) => setJudge(e.target.value)}>
              {platforms.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="target-send"
              disabled={retry || !api.reviewPanels || reviewing || rows.length < asked.length || rows.some((r) => !r.done)}
              onClick={review}
            >
              <Zap size={13} />
              {reviewing ? '正在评审…' : rows.some((r) => r.review) ? '重新交叉评审' : '一键交叉评审'}
            </button>
          </>
        )}
      </div>
      {(status || retry) && (
        <div role="status" className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
          <span>{status}</span>
          {retry && (
            <button
              type="button"
              className="reply-toolbar-btn"
              onClick={() => {
                setRetry(false)
                setStatus('')
                setRevision((n) => n + 1)
              }}
            >
              重新读取
            </button>
          )}
        </div>
      )}
      <div className={asked.length > 1 ? 'grid gap-4 md:grid-cols-2' : 'grid gap-4'}>
        {rows.map((row) => {
          const key = row.platform + String(row.review)
          const platformName = platforms.find((p) => p.id === row.platform)?.name ?? row.platform
          return (
            <article key={key} className={'reply-pane min-w-0 ' + (row.review ? 'order-first col-span-full' : '')}>
              <div className="flex items-center gap-2.5 hairline-b px-4 py-3 text-xs font-semibold">
                {row.review ? (
                  <Sparkles size={14} className="shrink-0 text-brand-text" />
                ) : (
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: platformColor(row.platform) }}
                  />
                )}
                <span>{row.review ? `综合评审，${platformName}` : platformName}</span>
                <span className="ml-auto inline-flex items-center gap-1.5 font-normal text-muted-foreground">
                  {!row.done && !row.error && <span className="reply-live-dot" aria-hidden />}
                  {row.error ?? (row.done ? '已完成' : '生成中…')}
                </span>
                <button
                  type="button"
                  className="reply-toolbar-btn h-7 px-2"
                  aria-label="复制回复"
                  onClick={() => copyReply(key, row.text)}
                >
                  {copiedKey === key ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
              <div className="max-h-[48vh] overflow-auto p-5 text-md leading-7 whitespace-pre-wrap select-text [overflow-wrap:anywhere]">
                {row.text}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
