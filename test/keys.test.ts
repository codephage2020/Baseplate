import { afterEach, describe, expect, it, vi } from 'vitest'
import { modKey, withMod } from '../src/shared/keys'

afterEach(() => vi.unstubAllGlobals())

describe('keys', () => {
  it('writes ⌘ on a Mac and Ctrl elsewhere', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel' })
    expect([modKey(), withMod('回车')]).toEqual(['⌘', '⌘ 回车'])
    vi.stubGlobal('navigator', { platform: 'Win32' })
    expect([modKey(), withMod('回车')]).toEqual(['Ctrl', 'Ctrl+回车'])
    vi.stubGlobal('navigator', { userAgentData: { platform: 'macOS' }, platform: '' })
    expect(modKey()).toBe('⌘')
  })
})
