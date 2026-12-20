import { ArrowUp, Globe } from 'lucide-react'
import { Button } from '../components/ui/button'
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
  rows?: number
  /** Files pasted or dropped onto the box; without it, they're ignored. */
  onFiles?(files: File[]): void
  className?: string
  context?: ReactNode
  leading?: ReactNode
  actions?: ReactNode
  /** What the send button does, in a word (提问, 搜索, 站内搜). */
  sendLabel?: string
  /** Enter sends even an empty box (the question is optional). */
  allowEmpty?: boolean
  /**
   * A key the box itself didn't take (Enter that sends is not offered).
   * True when the page handled it.
   */
  onKey?(event: KeyboardEvent<HTMLTextAreaElement>): boolean
}

export interface ComposerHandle {
  focus(): void
}

/** Enter sends, Shift+Enter breaks a line. */
export const OmniBox = forwardRef<ComposerHandle, Props>(function OmniBox(
  {
    value,
    onChange,
    onSend,
    onSendAlt,
    placeholder,
    disabled,
    rows = 3,
    onFiles,
    className,
    context,
    leading,
    actions,
    sendLabel,
    allowEmpty,
    onKey,
  },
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
      className={cn('target-composer omni-shell @container flex flex-col rounded-lg border', className)}
      onDragOver={(e) => onFiles && e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={(e) => {
        if (!onFiles || e.dataTransfer.files.length === 0) return
        e.preventDefault()
        onFiles([...e.dataTransfer.files])
      }}
    >
      {context}
      <div className="composer-body">
        {leading}
        <textarea
          ref={input}
          rows={rows}
          value={value}
          placeholder={placeholder}
          aria-label="提问、搜索或打开网址"
          className={cn(
            'min-w-0 flex-1 resize-none self-center bg-transparent text-base outline-none select-text placeholder:text-muted-foreground',
            'basis-0',
            rows === 1 && 'max-h-[min(32vh,12rem)] field-sizing-content',
          )}
          onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
          onKeyDown={onKeyDown}
          onPaste={(e) => {
            if (!onFiles || e.clipboardData.files.length === 0) return
            e.preventDefault()
            onFiles([...e.clipboardData.files])
          }}
        />
        <div className="flex shrink-0 items-center gap-0.5 text-muted-foreground">
          {actions}
          {onSendAlt && value.trim() && (
            <Button variant="ghost" size="icon" aria-label="网页搜索" title="网页搜索 (⌘ / Ctrl + Enter)" onClick={onSendAlt}>
              <Globe />
            </Button>
          )}
          <Button
            variant="ghost"
            disabled={!canSend}
            onClick={onSend}
            aria-label={sendLabel ?? '发送'}
            title={sendLabel ?? '发送'}
            className="target-send ml-1"
          >
            {canSend && sendLabel && <span className="hidden @min-[480px]:inline">{sendLabel}</span>}
            <ArrowUp className="size-5" />
          </Button>
        </div>
      </div>
    </div>
  )
})
