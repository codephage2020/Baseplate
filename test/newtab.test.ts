import { describe, expect, it } from 'vitest'
import { isThemeChoice } from '../src/shared/appearance'
import { DEFAULT_PREFS, greetingFor, greetingLine, isLayoutId, LAYOUTS, urlOf } from '../src/shared/newtab'

describe('urlOf', () => {
  it('opens what looks like an address', () => {
    expect(urlOf('example.com')).toBe('https://example.com')
    expect(urlOf('github.com/codephage2020/Baseplate')).toBe('https://github.com/codephage2020/Baseplate')
    expect(urlOf('https://claude.ai/new')).toBe('https://claude.ai/new')
    expect(urlOf('localhost:5173')).toBe('http://localhost:5173')
    expect(urlOf('192.168.1.1')).toBe('http://192.168.1.1')
  })

  it('asks what reads as a question', () => {
    expect(urlOf('潮汐是怎么形成的')).toBeNull()
    expect(urlOf('what is example.com')).toBeNull()
    expect(urlOf('node.js')).toBeNull() // "js" is a file extension here, and a word, not a site
    expect(urlOf('1.5')).toBeNull()
    expect(urlOf('')).toBeNull()
  })
})

describe('greetingFor', () => {
  it('follows the time of day', () => {
    expect([3, 8, 12, 15, 21].map(greetingFor)).toEqual(['夜深了', '早上好', '中午好', '下午好', '晚上好'])
  })
})

describe('isThemeChoice', () => {
  it('keeps the three settings and drops anything else', () => {
    expect(['system', 'dark', 'light'].every(isThemeChoice)).toBe(true)
    expect(isThemeChoice('dim')).toBe(false)
    expect(isThemeChoice(undefined)).toBe(false)
  })
})

describe('the new tab layouts', () => {
  it('names the four, and keeps only those', () => {
    expect(LAYOUTS.map((l) => l.id)).toEqual(['center', 'start', 'split'])
    expect(isLayoutId('split')).toBe(true)
    expect(isLayoutId('grid')).toBe(false)
    expect(DEFAULT_PREFS.layout).toBe('center')
  })
})

describe('the greeting', () => {
  it('says the hour and the day, and nothing else', () => {
    // The lunar date is set beside this line by the clock, not inside it.
    expect(greetingLine(new Date(2026, 9, 28, 15), '10月28日星期三')).toBe('下午好，10月28日星期三')
    expect(greetingLine(new Date(2026, 9, 28, 3), '10月28日星期三')).toBe('夜深了，10月28日星期三')
  })
})
