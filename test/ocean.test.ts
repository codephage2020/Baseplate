// @vitest-environment jsdom
// The ASCII water swims around what is drawn over it (the platforms' marks):
// no fish and no shark goes through a keep-out area. And it is as the user
// set it: how many fish, how much the surface ripples, how hard a click splashes.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readOceanPrefs } from '../src/shared/newtab'
import { AsciiRenderer } from '../src/ui/vendor/ascii-sharks/renderer'
import { World } from '../src/ui/vendor/ascii-sharks/world'

const area = { x: 760, y: 300, w: 300, h: 64 }
const inside = (x: number, y: number) => x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h

function sameWaterEveryRun() {
  let s = 7
  vi.spyOn(Math, 'random').mockImplementation(() => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296))
}

/** Frames, after the first few seconds, with a fish or a shark in the area. */
function crossings(keepOut: boolean) {
  sameWaterEveryRun()
  const world = new World()
  world.resize(1400, 900, 9, 15)
  if (keepOut) world.keepOut = [area]
  let fish = 0
  let sharks = 0
  for (let i = 0; i < 60 * 60; i++) {
    world.step(1 / 60)
    if (i < 180) continue
    if (world.fish.some((f) => f.alive && inside(f.x, f.y))) fish++
    if (world.sharks.some((sh) => Array.from({ length: 20 }, (_, k) => k).some((k) => inside(sh.nodes[k * 2], sh.nodes[k * 2 + 1])))) sharks++
  }
  return { fish, sharks }
}

afterEach(() => vi.restoreAllMocks())

describe('a keep-out area', () => {
  it('is swum through when there is none', () => {
    const { fish, sharks } = crossings(false)
    expect(fish).toBeGreaterThan(100)
    expect(sharks).toBeGreaterThan(100)
  })

  it('is swum around by the fish and the sharks', () => {
    expect(crossings(true)).toEqual({ fish: 0, sharks: 0 })
  })
})

describe('the water\'s settings', () => {
  const water = () => {
    sameWaterEveryRun()
    const world = new World()
    world.resize(1400, 900, 9, 15)
    return world
  }

  it('takes the fish and the sharks away, and brings more back swimming in from the edges', () => {
    const world = water()
    const asMade = world.fish.length
    expect(world.sharks).toHaveLength(4)
    world.setFishScale(0)
    expect(world.fish).toHaveLength(0)
    expect(world.sharks).toHaveLength(0)
    for (let i = 0; i < 120; i++) world.step(1 / 60)
    expect(world.fish).toHaveLength(0)
    world.setFishScale(0.5)
    expect(world.sharks).toHaveLength(2)
    world.setFishScale(1.7)
    expect(world.fish).toHaveLength(Math.round(asMade * 1.7))
    expect(world.sharks).toHaveLength(7)
    expect(new Set(world.sharks.map((sh) => sh.id)).size).toBe(7)
    expect(world.fish.filter((f) => f.alive)).toHaveLength(0)
    for (let i = 0; i < 120; i++) world.step(1 / 60)
    expect(world.fish.filter((f) => f.alive).length).toBeGreaterThan(asMade)
  })

  it('splashes as hard as asked, and not at all at 0', () => {
    const world = water()
    const push = (strength: number, away: number) => {
      world.fish = [{ ...world.fish[0], x: 500 + away, y: 500, vx: 0, vy: 0, alive: true }]
      world.events.length = 0
      world.splash(500, 500, strength)
      return { speed: world.fish[0].vx, splashed: world.events.length }
    }
    expect(push(0, 100)).toEqual({ speed: 0, splashed: 0 })
    const asMade = push(1, 100)
    expect(asMade.splashed).toBe(1)
    expect(push(1.7, 100).speed).toBeGreaterThan(asMade.speed * 1.5)
    expect(push(0.5, 100).speed).toBeLessThan(asMade.speed * 0.6)
    // A strong one reaches fish a click as made does not.
    expect(push(1, 270).speed).toBe(0)
    expect(push(1.7, 270).speed).toBeGreaterThan(0)
  })

  it('ripples the surface as much as asked, and leaves it still at 0', () => {
    const ripples = (surface: number) => {
      const world = water()
      const renderer = new AsciiRenderer(document.createElement('canvas'))
      renderer.resize(1400, 900, 1)
      renderer.surface = surface
      for (let i = 0; i < 60; i++) {
        world.step(1 / 60)
        renderer.render(world, 1 / 60)
      }
      return renderer['energy'].reduce((sum, e) => sum + e, 0)
    }
    const asMade = ripples(1)
    expect(asMade).toBeGreaterThan(0)
    expect(ripples(0)).toBe(0)
    expect(ripples(1.7)).toBeGreaterThan(asMade * 1.3)
  })

  it('is read as saved, any level missing or broken as made', () => {
    expect(readOceanPrefs({ fish: 0, surface: 3, splash: 1 })).toEqual({ fish: 0, surface: 3, splash: 1 })
    expect(readOceanPrefs({ fish: 7, surface: '3' })).toEqual({ fish: 2, surface: 2, splash: 2 })
    expect(readOceanPrefs(undefined)).toEqual({ fish: 2, surface: 2, splash: 2 })
  })
})
