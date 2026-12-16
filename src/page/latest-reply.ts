import type { Selectors } from '../shared/selectors'

/** Never substitute an earlier answer while the latest turn is pending. */
export function latestReply(sel: Selectors): string | null {
  try {
    if ((sel.streaming && document.querySelector(sel.streaming)) || (sel.stop && document.querySelector(sel.stop))) return null
    const last = [...document.querySelectorAll<HTMLElement>(sel.message)].at(-1)
    if (!last || last.matches(sel.user)) return null
    for (const selector of [sel.assistantText, sel.replyFallback]) {
      if (!selector) continue
      const nodes = last.matches(selector) ? [last] : [...last.querySelectorAll<HTMLElement>(selector)]
      const text = nodes.filter(el => !nodes.some(other => other !== el && other.contains(el))).map(el => {
        const copy = el.cloneNode(true) as HTMLElement
        copy.querySelectorAll('button,script,style,svg,[hidden],[aria-hidden=true],[role=button],.ds-think-content,[class*="reasoning"],#baseplate-relay').forEach(n => n.remove())
        copy.querySelectorAll('br,p,li,pre,h1,h2,h3,tr,div').forEach(n => n.after('\n'))
        return copy.textContent?.trim()
      }).filter(Boolean).join('\n')
      if (text) return text.slice(0, 12000)
    }
  } catch { /* Invalid downloaded CSS: let the panel name the unavailable site. */ }
  return null
}
