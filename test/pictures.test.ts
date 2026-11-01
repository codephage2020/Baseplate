import { describe, expect, it } from 'vitest'
import {
  PICTURE_DEFAULT,
  PICTURE_SOURCES,
  bingPictureUrl,
  dayKey,
  isPictureSource,
  pictureLink,
  readPictureChoice,
  toneOfBrightness,
} from '../src/shared/pictures'

describe('the picture choice', () => {
  it('offers four sources, the upload as made', () => {
    expect(PICTURE_SOURCES.map((option) => option.id)).toEqual(['bing', 'link', 'upload', 'library'])
    expect(PICTURE_DEFAULT).toEqual({ source: 'upload', link: null })
    expect(isPictureSource('bing')).toBe(true)
    expect(isPictureSource('wallhaven')).toBe(false)
  })

  it('keeps what was saved, and falls back on what was broken', () => {
    expect(readPictureChoice({ source: 'link', link: ' https://a.example/x.jpg ' })).toEqual({
      source: 'link',
      link: 'https://a.example/x.jpg',
    })
    expect(readPictureChoice({ source: 'nope', link: 42 })).toEqual(PICTURE_DEFAULT)
    expect(readPictureChoice(undefined)).toEqual(PICTURE_DEFAULT)
    // A link source with no link is still no link.
    expect(readPictureChoice({ source: 'link', link: '  ' })).toEqual({ source: 'link', link: null })
  })
})

describe('reading a picture from elsewhere', () => {
  it('names a day from the local date', () => {
    expect(dayKey(new Date(2026, 9, 23, 0, 30))).toBe('2026-10-23')
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('reads the address out of Bing’s answer, absolute or not', () => {
    expect(bingPictureUrl({ images: [{ url: '/th?id=OHR.Tide_EN-CN123_1920x1080.jpg' }] })).toBe(
      'https://www.bing.com/th?id=OHR.Tide_EN-CN123_1920x1080.jpg',
    )
    expect(bingPictureUrl({ images: [{ url: 'https://cdn.example/a.jpg' }] })).toBe('https://cdn.example/a.jpg')
    expect(bingPictureUrl({ images: [] })).toBeNull()
    expect(bingPictureUrl({})).toBeNull()
    expect(bingPictureUrl(null)).toBeNull()
    expect(bingPictureUrl({ images: [{ url: '   ' }] })).toBeNull()
  })

  it('takes a link only when it is an http(s) address', () => {
    expect(pictureLink('https://a.example/x.jpg')).toBe('https://a.example/x.jpg')
    expect(pictureLink('  https://a.example/x.jpg  ')).toBe('https://a.example/x.jpg')
    expect(pictureLink('a.example/x.jpg')).toBeNull()
    expect(pictureLink('javascript:alert(1)')).toBeNull()
    expect(pictureLink('file:///tmp/a.jpg')).toBeNull()
    expect(pictureLink('')).toBeNull()
  })

  it('puts white text on a dark picture and its own on a light one', () => {
    expect(toneOfBrightness(20)).toBe('dark')
    expect(toneOfBrightness(139)).toBe('dark')
    expect(toneOfBrightness(140)).toBe('light')
    expect(toneOfBrightness(230)).toBe('light')
  })
})
