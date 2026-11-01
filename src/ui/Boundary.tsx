import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface Props {
  /** What is inside, for the console: `[sites] crashed: …`. */
  name: string
  /** Shown in its place once it has thrown; nothing if left out (a widget just goes). */
  fallback?: (error: Error) => ReactNode
  children: ReactNode
}

/**
 * Keeps one part's error to that part. Without it a throw while drawing
 * empties the whole page, and the new tab is every new tab: a widget that
 * fails leaves the box, and a page that fails says so instead of going blank.
 */
export class Boundary extends Component<Props, { error: Error | null }> {
  override state = { error: null as Error | null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`[${this.props.name}] crashed:`, error, info.componentStack)
  }

  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    return this.props.fallback ? this.props.fallback(error) : null
  }
}

/** What a page, or a panel of one, shows in place of what failed. */
export function Crashed({ error, className }: { error: Error; className?: string }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center justify-center gap-3 p-6 text-center text-sm', className)}>
      <p className="font-medium">这里出错了</p>
      <p className="max-w-md break-words text-muted-foreground">{error.message || String(error)}</p>
      <Button variant="outline" size="sm" onClick={() => location.reload()}>
        重新加载
      </Button>
    </div>
  )
}

/** A page's own fallback: the whole page, with the error in it. */
export const pageCrashed = (error: Error) => <Crashed error={error} className="h-full bg-background text-foreground" />
