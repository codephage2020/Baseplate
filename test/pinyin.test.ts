// Pinyin in the box, on a small reading table rather than pinyin-pro.
import { describe, expect, it } from 'vitest'
import { pageMatcher, pinyinMatches, pinyinOf, spellingsOf, wantsReadings, type Readings } from '../src/shared/pinyin'

const TABLE: Record<string, string[]> = {
  潮: ['chao'], 汐: ['xi'], 表: ['biao'], 水: ['shui'], 中: ['zhong'], 文: ['wen'],
  重: ['zhong', 'chong'], 庆: ['qing'], 银: ['yin'], 行: ['xing', 'hang', 'heng'],
  百: ['bai'], 度: ['du'], 绿: ['lv', 'lu'], 色: ['se'],
}
const readings: Readings = (char) => TABLE[char] ?? []

describe('pinyinMatches', () => {
  it('reads full pinyin, initials, and the two mixed', () => {
    for (const letters of ['chaoxi', 'cx', 'chaox', 'cxi', 'chaoxibiao', 'cxb', 'xib']) {
      expect(pinyinMatches('潮汐表', letters, readings), letters).toBe(true)
    }
  })

  it('takes the last character typed in part, and zh/ch/sh as an initial', () => {
    expect(pinyinMatches('潮汐表', 'chaoxibi', readings)).toBe(true)
    expect(pinyinMatches('中文', 'zhw', readings)).toBe(true)
    expect(pinyinMatches('水中', 'shzh', readings)).toBe(true)
  })

  it('reads every reading of a polyphone, and ü either way', () => {
    expect(pinyinMatches('银行', 'yinhang', readings)).toBe(true)
    expect(pinyinMatches('银行', 'yinxing', readings)).toBe(true)
    expect(pinyinMatches('重庆', 'chongqing', readings)).toBe(true)
    expect(pinyinMatches('绿色', 'lvse', readings)).toBe(true)
    expect(pinyinMatches('绿色', 'luse', readings)).toBe(true)
  })

  it('spells only a run: no character skipped, none half typed but the last', () => {
    expect(pinyinMatches('潮水汐', 'cx', readings)).toBe(false)
    expect(pinyinMatches('潮汐表', 'chaxi', readings)).toBe(false)
    expect(pinyinMatches('潮汐表', 'xc', readings)).toBe(false)
  })

  it('reads Latin letters as themselves around the Han, and skips spaces', () => {
    expect(pinyinMatches('GitHub 中文', 'githubzw', readings)).toBe(true)
    expect(pinyinMatches('GitHub 中文', 'gitzw', readings)).toBe(false)
  })

  it('never matches a title with no Han in it', () => {
    expect(pinyinMatches('chaoxi', 'cx', readings)).toBe(false)
  })
})

describe('what is typed', () => {
  it('takes two letters or more as pinyin, the spaces left out', () => {
    expect(pinyinOf('Chao Xi')).toBe('chaoxi')
    expect(pinyinOf('c')).toBeNull()
    expect(pinyinOf('c3')).toBeNull()
    expect(pinyinOf('github.com')).toBeNull()
  })

  it('wants readings for pinyin and for a short Han word, nothing else', () => {
    expect(wantsReadings('cx')).toBe(true)
    expect(wantsReadings('百度')).toBe(true)
    expect(wantsReadings('百')).toBe(false)
    expect(wantsReadings('百度 网盘')).toBe(false)
    expect(wantsReadings('今天杭州的天气怎么样')).toBe(false)
  })

  it('spells a Han word every polyphone\'s way', () => {
    expect(spellingsOf('重庆', readings)).toEqual(['zhongqing', 'chongqing'])
    expect(spellingsOf('百度', readings)).toEqual(['baidu'])
    expect(spellingsOf('百家', readings)).toEqual([])
  })
})

describe('pageMatcher', () => {
  it('matches as written with no readings, and by pinyin or a host with them', () => {
    expect(pageMatcher('cx')('潮汐表', 'https://tide.example/')).toBe(false)
    expect(pageMatcher('cx', readings)('潮汐表', 'https://tide.example/')).toBe(true)
    expect(pageMatcher('百度', readings)('首页', 'https://www.baidu.com/')).toBe(true)
    expect(pageMatcher('百度', readings)('首页', 'https://example.com/?q=baidu')).toBe(false)
    expect(pageMatcher('Tide', readings)('潮汐表', 'https://tide.example/')).toBe(true)
  })
})
