import { useState } from 'react'
import { urlOf, type Site } from '../../shared/newtab'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/**
 * Adds a site by its address, naming it after its host unless the user names
 * it. Typing "github.com" is what a new tab takes for an address anyway. One
 * the user has already added (`added`, their own sites) is not added twice.
 */
export function AddSite({ added, onAdd, compact = false }: { added: Site[]; onAdd(site: Site): void; compact?: boolean }) {
  const [address, setAddress] = useState('')
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')

  const add = () => {
    const url = urlOf(address)
    if (!url) {
      setProblem('这不是一个网址：像 example.com 或 https://example.com 这样写')
      return
    }
    // "github.com" and "https://github.com/" are the one site.
    if (added.some((site) => sameAddress(site.url, url))) {
      setProblem('这个网站已经在常用网站里了')
      return
    }
    onAdd({ url, title: name.trim() || hostOf(url) })
    setAddress('')
    setName('')
    setProblem('')
  }

  return (
    <form
      className="@container flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Input
          value={address}
          onChange={(e) => {
            setAddress(e.target.value)
            setProblem('')
          }}
          placeholder="网址，如 github.com"
          aria-label="网址"
          className={compact ? 'h-8 basis-full text-xs @[360px]:flex-1' : 'h-8 flex-1'}
          autoComplete="off"
          spellCheck={false}
        />
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="名字（可不填）"
          aria-label="名字"
          className={compact ? 'h-8 flex-1 text-xs @[360px]:w-32 @[360px]:flex-none' : 'h-8 w-32 text-xs'}
          autoComplete="off"
        />
        <Button type="submit" variant="outline" size="sm" disabled={!address.trim()} className="border-glass-border bg-glass">
          添加
        </Button>
      </div>
      {problem && (
        <p className="text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
    </form>
  )
}

function sameAddress(a: string, b: string): boolean {
  try {
    return new URL(a).href === new URL(b).href
  } catch {
    return a === b
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
