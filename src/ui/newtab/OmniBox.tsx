import { Columns2, CornerDownLeft, Globe, Sparkles, ArrowUpRight, Search } from 'lucide-react'
import { forwardRef, useImperativeHandle, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  value: string
  onChange(value: string, caret: number): void
  onSend(): void
  /** ⌘Enter (Ctrl+Enter): a second way to send, e.g. a web search. */
  onSendAlt?(): void
  placeholder: string
  disabled?: boolean
  /** Extra controls under the text, left of the send button. */
  children?: ReactNode
  rows?: number
  /** Files pasted or dropped onto the box; without it, they're ignored. */
  onFiles?(files: File[]): void
  className?: string
  /** Controls above and below the text. */
  context?: ReactNode
  leading?: ReactNode
  /** What the send button does, in a word (提问, 搜索, 站内搜). */
  sendLabel?: string
  /** Enter sends even an empty box (the question is optional). */
  allowEmpty?: boolean
  /** Visible action including its active destination. */
  badge?: string
  /** Whether several AI platforms are being asked together. */
  multi?: boolean
  /**
   * A key the box itself didn't take (Enter that sends is not offered).
   * True when the page handled it.
   */
  onKey?(event: KeyboardEvent<HTMLTextAreaElement>): boolean
}

export interface ComposerHandle {
  focus(): void
}

/** The message box used everywhere: Enter sends, Shift+Enter breaks a line. */
export const OmniBox = forwardRef<ComposerHandle, Props>(function OmniBox(
  { value, onChange, onSend, onSendAlt, placeholder, disabled, children, rows = 3, onFiles, className, context, leading, sendLabel, allowEmpty, badge, multi, onKey },
  ref,
) {
  const input = useRef<HTMLTextAreaElement>(null)

  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }), [])
  const canSend = !disabled && (allowEmpty || value.trim().length > 0)

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (onKey?.(e)) {
      e.preventDefault()
      return
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (onSendAlt && (e.metaKey || e.ctrlKey)) {
        if (value.trim()) onSendAlt()
      } else if (canSend) onSend()
    }
  }

  return (
    <div
      data-slot="composer"
      // The glass, the border's colour and the focus halo are the slot's and
      // .target-composer's (index.css); the box itself only keeps the width.
      className={cn('target-composer @container flex flex-col rounded-lg border', className)}
      onDragOver={(e) => onFiles && e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={(e) => {
        if (!onFiles || e.dataTransfer.files.length === 0) return
        e.preventDefault()
        onFiles([...e.dataTransfer.files])
      }}
    >
      {context}
      <div className="composer-body flex min-w-0 flex-wrap items-center gap-2 p-3">
        <span className="intent-mark" aria-hidden>
          {sendLabel === '前往' ? <ArrowUpRight /> : sendLabel === '搜索' ? <Search /> : multi ? <Columns2 /> : <Sparkles />}
        </span>
        <textarea
          ref={input}
          rows={rows}
          value={value}
          placeholder={placeholder}
          aria-label="提问、搜索或打开网址"
          className={cn(
            'min-w-0 flex-1 resize-none self-center bg-transparent px-1.5 py-1 text-base outline-none select-text placeholder:text-muted-foreground',
            'basis-0', rows === 1 && 'max-h-[min(32vh,12rem)] field-sizing-content',
          )}
          onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
          onKeyDown={onKeyDown}
          onPaste={(e) => {
            if (!onFiles || e.clipboardData.files.length === 0) return
            e.preventDefault()
            onFiles([...e.clipboardData.files])
          }}
        />
        <button type="button" disabled={!canSend} onClick={onSend} aria-label={sendLabel ?? '发送'} className="target-send">
          {badge ?? sendLabel ?? '发送'} <CornerDownLeft size={12}/>
        </button>
      </div>
      <div className="omni-tools">
        {leading}
        {onSendAlt && value.trim() && <button type="button" aria-label="网页搜索" title="网页搜索 (⌘ / Ctrl + Enter)" onClick={onSendAlt}><Globe size={13}/></button>}
      </div>
      {children}
    </div>
  )
})
