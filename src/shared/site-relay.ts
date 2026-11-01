// The 「换一家问」 row on a site's own page: whether it shows now, and what each
// button carries to the other site. The page itself (relay.content.ts) draws
// it; the rules live here, where they can be tested without a browser.
import type { Message } from './adapter'

/** The reply on the page, as its transcript has it. */
export interface OnPage {
  /** The question last asked, and what led up to it. */
  before: Message[]
  question: string
  /** The last answer, once the site has finished writing it. */
  answer: string
}

/**
 * Whether a reply has finished: it says something, and the site marks no
 * reply as streaming and shows no stop button. A site that has drawn nothing
 * yet is not finished either.
 */
export function replyFinished({ answer }: OnPage, { streaming, stop }: { streaming: boolean; stop: boolean }): boolean {
  return answer.trim().length > 0 && !streaming && !stop
}

/**
 * The message one 「换一家问」 button sends: the question asked here, after the
 * conversation that led to it.
 */
export function relayMessage(platform: string, page: OnPage): string {
  const source = platform.trim()
  const turns = page.before.map((m) => `【${m.role === 'user' ? '我' : source}】\n${m.text}`)
  const question = page.question.trim()
  if (!turns.length) return question
  return (
    `下面是我之前在 ${source} 上的一段对话，请在此基础上继续回答我接下来的问题。\n\n` +
    `<对话记录>\n${turns.join('\n\n')}\n</对话记录>\n\n${question}`
  )
}
