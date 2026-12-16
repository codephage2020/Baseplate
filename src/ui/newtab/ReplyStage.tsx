import { useEffect, useState } from 'react'
import { Copy, Zap } from 'lucide-react'
import type { NewTabApi, PanelReply } from '../../shared/newtab'
import type { Platform } from '../../shared/platforms'

export function ReplyStage({ api, id, asked, platforms, close, compare, question }: {
  api: NewTabApi
  question: string
  id: string
  asked: string[]
  platforms: readonly Platform[]
  close(): void
  compare(id: string): void
}) {
  const [rows, setRows] = useState<PanelReply[]>([])
  const [judge, setJudge] = useState(platforms.find(p => !asked.includes(p.id))?.id ?? asked[0])
  const [status, setStatus] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [revision, setRevision] = useState(0)
  const [retry, setRetry] = useState(false)
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const deadline = Date.now() + 300_000
    const poll = async () => {
      try {
        const replies = await api.panelReplies!(id)
        if (!live) return
        setRows(replies)
        if (replies.length && replies.every(row => row.done)) return
        if (Date.now() > deadline) throw Error('读取超时')
        timer = setTimeout(poll, 750)
      } catch (e) {
        if (live) { setStatus(String(e)); setRetry(true) }
      }
    }
    void poll()
    return () => { live = false; clearTimeout(timer) }
  }, [api, id, revision])
  const review = async () => {
    setReviewing(true)
    setStatus('正在汇总各平台回复…')
    try {
      setStatus(await api.reviewPanels!(id, judge))
      setRevision(n => n + 1)
    } catch (e) { setStatus(String(e)) }
    finally { setReviewing(false) }
  }
  const second = platforms.find(p => !asked.includes(p.id))
  return <section className="reply-stage" aria-label="模型回复">
    <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
      <button onClick={close}>← 返回首页</button>
      <span className="min-w-0 flex-1 truncate opacity-60">{question}</span>
      {asked.length === 1 && second && <button disabled={!rows[0]?.done} className="ml-auto" onClick={() => compare(second.id)}>＋ 拉 {second.name} 对比</button>}
      {asked.length > 1 && <>
        <select aria-label="裁判模型" className="ml-auto" value={judge} onChange={e => setJudge(e.target.value)}>
          {platforms.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
        </select>
        <button className="target-send" disabled={retry || !api.reviewPanels || reviewing || rows.length < asked.length || rows.some(r => !r.done)} onClick={review}>
          <Zap size={14}/>{reviewing ? '正在评审…' : rows.some(r => r.review) ? '重新交叉评审' : '一键交叉评审'}
        </button>
      </>}
    </div>
    <div role="status" className="mb-2 text-xs">{status} {retry && <button onClick={() => {setRetry(false); setStatus(''); setRevision(n => n+1)}}>重新读取</button>}</div>
    <div className={asked.length > 1 ? 'grid gap-4 md:grid-cols-2' : 'grid gap-4'}>
      {rows.map(row => <article key={row.platform + String(row.review)} className={'reply-pane min-w-0 ' + (row.review ? 'order-first col-span-full' : '')}>
        <div className="flex items-center gap-2 border-b px-4 py-3 text-xs font-semibold">
          {row.review && '综合评审 · '}{platforms.find(p => p.id === row.platform)?.name}
          <span className="ml-auto font-normal opacity-60">{row.error ?? (row.done ? '已完成' : '生成中…')}</span>
          <button aria-label="复制回复" onClick={() => void navigator.clipboard.writeText(row.text).catch(() => setStatus('复制失败'))}><Copy size={14}/></button>
        </div>
        <div className="max-h-[48vh] overflow-auto p-5 text-md leading-7 whitespace-pre-wrap select-text [overflow-wrap:anywhere]">{row.text}</div>
      </article>)}
    </div>
  </section>
}
