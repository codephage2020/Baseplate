import { describe, expect, it } from 'vitest'
import { inOrder } from '../src/shared/platforms'

describe('inOrder', () => {
  it('puts the platforms the user ordered first, then the rest, each once', () => {
    expect(inOrder(['kimi', 'claude']).map((p) => p.id)).toEqual([
      'kimi',
      'claude',
      'deepseek',
      'chatgpt',
      'doubao',
      'tongyi',
      'yuanbao',
    ])
  })

  it('ignores ids that are no platform (a plugin since removed)', () => {
    expect(inOrder(['gone', 'chatgpt', 'chatgpt']).map((p) => p.id)).toEqual([
      'chatgpt',
      'claude',
      'deepseek',
      'kimi',
      'doubao',
      'tongyi',
      'yuanbao',
    ])
  })
})
