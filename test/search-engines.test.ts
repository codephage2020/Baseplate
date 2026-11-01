import { describe, expect, it } from 'vitest'
import { engineById, engineOfResult, SUGGEST_ORIGINS } from '../src/shared/search-engines'

describe('engineOfResult', () => {
  it('knows a results page with a query, on any of its hosts', () => {
    expect(engineOfResult('https://www.google.com.hk/search?q=%E6%BD%AE%E6%B1%90&oq=x')?.id).toBe('google')
    expect(engineOfResult('https://www.google.co.jp/search?q=tide')?.id).toBe('google')
    expect(engineOfResult('https://cn.bing.com/search?q=tide&form=QBLH')?.id).toBe('bing')
    expect(engineOfResult('https://www.baidu.com/s?ie=utf-8&wd=%E6%BD%AE%E6%B1%90')?.id).toBe('baidu')
    expect(engineOfResult('https://duckduckgo.com/?q=tide')?.id).toBe('duckduckgo')
  })

  it('takes no other page for one', () => {
    for (const url of [
      'https://www.google.com/maps/search/tide',
      'https://www.google.com/search?q=',
      'https://github.com/search?q=tide',
      'https://www.notgoogle.com/search?q=tide',
      'https://www.baidu.com/',
      'chrome://newtab/',
      'not a url',
    ]) {
      expect(engineOfResult(url), url).toBeNull()
    }
  })
})

describe('reading the suggestions', () => {
  it('reads each endpoint\'s reply', () => {
    expect(engineById('google')!.read(['潮汐', ['潮汐表', '潮汐力'], [], {}])).toEqual(['潮汐表', '潮汐力'])
    expect(engineById('baidu')!.read({ q: '潮汐', g: [{ type: 'sug', q: '潮汐表' }, { type: 'sug' }] })).toEqual(['潮汐表'])
    expect(engineById('bing')!.read({ unexpected: true })).toEqual([])
    expect(engineById('duckduckgo')!.read(null)).toEqual([])
  })

  it('asks only the endpoints the manifest lets it reach', () => {
    expect(SUGGEST_ORIGINS).toEqual([
      'https://suggestqueries.google.com/*',
      'https://api.bing.com/*',
      'https://www.baidu.com/*',
      'https://duckduckgo.com/*',
    ])
  })
})
