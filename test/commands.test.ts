import { describe, expect, it } from 'vitest'
import { COMMANDS, commandAction, commandArgument, commandText, commandsFor, isCommand } from '../src/shared/commands'
import { decideEnter, suggestionsFor } from '../src/shared/box-query'
import { LAYOUTS } from '../src/shared/newtab'

const rows = (text: string) => suggestionsFor({ text, tabs: [], sites: [], hidden: [] })

describe('a slash command', () => {
  it('is typed with a slash, and is nothing else: no pages, no engine', () => {
    expect(commandText('/layout')).toBe('layout')
    expect(commandText('  /layout split')).toBe('layout split')
    expect(commandText('潮汐 /layout')).toBeNull()
    expect(rows('/').every((row) => row.kind === 'command')).toBe(true)
    expect(rows('/lay').map((row) => row.title)).toEqual(['版面'])
    expect(rows('/zzz')).toEqual([])
    // An address-looking question with a slash in front is still a command line.
    expect(rows('/github.com')).toEqual([])
  })

  it('offers every command for a bare slash, each with what it does', () => {
    const listed = rows('/')
    expect(listed.map((row) => row.title)).toEqual(COMMANDS.map((command) => command.title))
    expect(listed[0].detail).toBe('打开设置')
  })

  it('offers a command’s values after its name, and runs the one named', () => {
    const offered = rows('/layout')
    expect(offered.map((row) => row.title)).toEqual(LAYOUTS.map((layout) => `版面：${layout.name}`))
    const named = rows('/layout sp')
    expect(named.map((row) => row.title)).toEqual(['版面：分栏'])
    // Every value is a row of its own, so Enter on it changes the layout.
    expect(
      decideEnter({ text: '/layout', scope: null, selected: 2, suggestions: offered, alt: false }),
    ).toEqual({ type: 'layout', layout: 'split' })
  })

  it('answers with its aliases and a Han word', () => {
    expect(rows('/设置').map((row) => row.title)).toEqual(['设置'])
    expect(isCommand('/theme dark')).toBe(true)
    expect(isCommand('/theme purple')).toBe(false)
  })

  it('sends nothing anywhere: an unknown command runs nothing, and Alt Enter takes it back', () => {
    const listed = rows('/set')
    expect(decideEnter({ text: '/set', scope: null, selected: -1, suggestions: listed, alt: false })).toMatchObject({
      type: 'command',
      command: { id: 'settings' },
    })
    expect(decideEnter({ text: '/nope', scope: null, selected: -1, suggestions: [], alt: false })).toEqual({ type: 'none' })
    expect(decideEnter({ text: '/settings', scope: null, selected: -1, suggestions: [], alt: true })).toEqual({
      type: 'search',
      text: '/settings',
    })
  })

  it('takes the words after it for its value', () => {
    expect(commandArgument('/layout split')).toBe('split')
    expect(commandArgument('/layout')).toBe('')
    expect(commandsFor('/layout split')[0]).toMatchObject({ command: { id: 'layout' }, rest: 'split' })
  })

  it('runs the value a row names, and a command with no values as itself', () => {
    expect(commandAction(commandsFor('/layout split')[0])).toEqual({ type: 'layout', layout: 'split' })
    expect(commandAction(commandsFor('/theme dark')[0])).toEqual({ type: 'command', command: expect.objectContaining({ id: 'theme' }) })
    expect(commandAction(commandsFor('/settings')[0])).toEqual({ type: 'command', command: expect.objectContaining({ id: 'settings' }) })
  })
})
