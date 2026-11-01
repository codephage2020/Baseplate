import { describe, expect, it } from 'vitest'
import { siteFromMenu, sitesOf, withSite } from '../../extension/lib/sites'

const blog = { title: '我的博客', url: 'https://blog.example/' }

describe('a site added from the browser', () => {
  it('goes first, and once', () => {
    expect(withSite([], blog)).toEqual([blog])
    expect(withSite([blog], { title: 'GitHub', url: 'https://github.com/' }).map((site) => site.title)).toEqual(['GitHub', '我的博客'])
    // The same address twice is the same site: the list is not doubled.
    expect(withSite([blog], { title: '另一个名字', url: 'https://blog.example/' })).toEqual([blog])
  })

  it('reads the sites a saved prefs object holds, and nothing else', () => {
    expect(sitesOf({ customSites: [blog] })).toEqual([blog])
    expect(sitesOf({ customSites: 'nope' })).toEqual([])
    expect(sitesOf({ customSites: [blog, { title: 'no url' }, null] })).toEqual([blog])
    expect(sitesOf(undefined)).toEqual([])
  })

  it('means the link that was clicked, else the page, and never a browser page', () => {
    expect(siteFromMenu({ linkUrl: 'https://a.example/x', pageUrl: 'https://b.example/' }, '页')).toEqual({
      title: '页',
      url: 'https://a.example/x',
    })
    expect(siteFromMenu({ pageUrl: 'https://b.example/' }, '页名')).toEqual({ title: '页名', url: 'https://b.example/' })
    // Named after its host when the page gives no title.
    expect(siteFromMenu({ pageUrl: 'https://www.b.example/' }, '')).toEqual({ title: 'b.example', url: 'https://www.b.example/' })
    expect(siteFromMenu({ pageUrl: 'chrome://extensions/' }, 'x')).toBeNull()
    expect(siteFromMenu({}, 'x')).toBeNull()
  })
})
