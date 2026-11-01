// What each platform's composer offers is remembered, and shown as it was
// last read: a platform is read when it is opened, not while the box draws.
import { describe, expect, it } from 'vitest'
import { answerFrom, choicesKey, NOTHING } from '../../extension/lib/choices-cache'

const all = { models: [{ id: 'a', name: 'A' }], efforts: [{ id: 'low', name: '低' }], files: true, documents: true }

describe('what the composer offers', () => {
  it('is keyed by platform and model, apart', () => {
    expect(choicesKey('deepseek')).toBe('choices:deepseek:')
    expect(choicesKey('deepseek', 'x')).toBe('choices:deepseek:x')
  })

  it('is answered from what was remembered, whatever its age', () => {
    expect(answerFrom({ at: Date.now(), choices: all })).toEqual(all)
    // A set read a year ago is still what the box shows: it is read again
    // only when its platform is opened.
    expect(answerFrom({ at: 0, choices: all })).toEqual(all)
  })

  it('is nothing at all when nothing was remembered', () => {
    expect(answerFrom(undefined)).toBeNull()
    expect(NOTHING).toEqual({ models: [], efforts: [], files: false, documents: false })
  })
})
