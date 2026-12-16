import { ArrowUp, Globe, Square } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { forwardRef, useImperativeHandle, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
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
  /** While a reply is being written: the send button stops it instead. */
  onStop?(): void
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
export const Composer = forwardRef<ComposerHandle, Props>(function Composer(
  { value, onChange, onSend, onSendAlt, placeholder, disabled, children, rows = 3, onFiles, className, context, leading, sendLabel, allowEmpty, onStop, onKey },
  ref,
) {
  const input = useRef<HTMLTextAreaElement>(null)
  const still = useReducedMotion()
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
        <textarea
          ref={input}
          rows={rows}
          value={value}
          placeholder={placeholder}
          aria-label="提问、搜索或打开网址"
          className={cn(
            'min-w-0 flex-1 resize-none self-center bg-transparent px-1.5 py-1 text-base outline-none select-text placeholder:text-muted-foreground',
            'basis-full', rows === 1 && 'max-h-[min(32vh,12rem)] field-sizing-content',
          )}
          onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
          onKeyDown={onKeyDown}
          onPaste={(e) => {
            if (!onFiles || e.clipboardData.files.length === 0) return
            e.preventDefault()
            onFiles([...e.clipboardData.files])
          }}
        />
        {leading}
        <div className="ml-auto flex items-center gap-2">
          {onSendAlt && (
            <Button type="button" variant="ghost" aria-label="网页搜索" title="网页搜索 (⌘ / Ctrl + Enter)" disabled={!value.trim()}
              className="rounded-full px-3 text-muted-foreground" onClick={onSendAlt}>
              <Globe /><span className="@max-[440px]:hidden">网页搜索</span>
            </Button>
          )}
          <AnimatePresence initial={false} mode="popLayout">
            {onStop && (
              <motion.div
                key="stop"
                initial={still ? false : { opacity: 0, scale: 0.82, x: 8 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={still ? { opacity: 0 } : { opacity: 0, scale: 0.82, x: 8 }}
                transition={still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }}
                className="shrink-0 self-center"
              >
                <Button size="icon-sm" onClick={onStop} aria-label="停止" title="停止回答">
                  <Square className="size-3 fill-current" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          {/* The one button on the box's right end, there from the first paint:
              what it does is named by the target (提问, 搜索, 站内搜, 前往). */}
          {!onStop && (
            <Button
              size="sm"
              disabled={!canSend}
              onClick={onSend}
              aria-label={sendLabel ?? '发送'}
              title={sendLabel ?? '发送'}
              className="target-send size-10 shrink-0 rounded-full border-transparent p-0"
            >
              <ArrowUp className="size-5" />
            </Button>
          )}
        </div>
      </div>
      {children && <div className="flex items-end gap-2 px-2 pt-0 pb-2"><div className="min-w-0 flex-1">{children}</div></div>}
    </div>
  )
})
