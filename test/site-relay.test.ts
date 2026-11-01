// The 「换一家问」 row on a site's own page: when it shows, and the text each
// button carries. The page draws it (relay.content.ts); these are the rules.
import { describe, expect, it } from 'vitest'
import { relayMessage, replyFinished } from '../src/shared/site-relay'

const chat = (answer: string) => ({
  before: [
    { role: 'user' as const, text: '什么是潮汐' },
    { role: 'assistant' as const, text: '海水涨落' },
  ],
  question: '和月亮有关吗',
  answer,
})

describe("the row on a site's page", () => {
  it('shows only once the site has finished writing the answer', () => {
    expect(replyFinished(chat('月亮引力更大'), { streaming: false, stop: false })).toBe(true)
    // Still writing, or its stop button on screen.
    expect(replyFinished(chat('月亮引'), { streaming: true, stop: false })).toBe(false)
    expect(replyFinished(chat('月亮引力更大'), { streaming: false, stop: true })).toBe(false)
    // A chat with nothing answered yet.
    expect(replyFinished(chat(''), { streaming: false, stop: false })).toBe(false)
  })

  it('carries the conversation that led to the question', () => {
    expect(relayMessage('Claude', chat('月亮引力更大'))).toBe(
      '下面是我之前在 Claude 上的一段对话，请在此基础上继续回答我接下来的问题。\n\n' +
        '<对话记录>\n【我】\n什么是潮汐\n\n【Claude】\n海水涨落\n</对话记录>\n\n和月亮有关吗',
    )
  })

  it('asks a first question on its own', () => {
    expect(relayMessage('Claude', { before: [], question: '什么是潮汐', answer: '海水涨落' })).toBe('什么是潮汐')
  })
})
