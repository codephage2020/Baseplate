// Slash commands: the box's own verbs, typed "/" and run from the rows under
// it. They change the new tab or go somewhere, and never reach an AI or a
// search engine. Data here; the page (src/ui/Home.tsx) runs what is named.

export type CommandId = 'settings' | 'layout' | 'new' | 'theme' | 'help'

/** What a command does, as the page knows how to do it. */
export type CommandAction =
  | { type: 'command'; command: BoxCommand }
  /** A layout is picked by its name ("split"), as LAYOUTS has it. */
  | { type: 'layout'; layout: string }

export interface BoxCommand {
  id: CommandId
  /** What is typed after the slash, without the slash: "layout". */
  name: string
  /** What the row says. */
  title: string
  detail: string
  /** Names it answers to besides its own (a Han word, a short form). */
  aliases?: readonly string[]
  /** A word after the command that picks one of its values ("/layout split"). */
  values?: readonly { name: string; title: string }[]
}

/**
 * The commands, not a shell: five, each a thing the new tab can do to itself.
 * Settings is where everything else lives, so the list stays short.
 */
export const COMMANDS: readonly BoxCommand[] = [
  {
    id: 'settings',
    name: 'settings',
    title: '设置',
    detail: '打开设置',
    aliases: ['设置', 'set'],
  },
  {
    id: 'layout',
    name: 'layout',
    title: '版面',
    detail: '换新标签页的排法',
    aliases: ['版面', '排列'],
    values: [
      { name: 'center', title: '居中' },
      { name: 'start', title: '靠左' },
      { name: 'split', title: '分栏' },
    ],
  },
  {
    id: 'new',
    name: 'new',
    title: '新对话',
    detail: '清空输入框，回到新标签页',
    aliases: ['新对话', 'newchat'],
  },
  {
    id: 'theme',
    name: 'theme',
    title: '主题',
    detail: '浅色、深色或跟随系统',
    aliases: ['主题'],
    values: [
      { name: 'light', title: '浅色' },
      { name: 'dark', title: '深色' },
      { name: 'system', title: '跟随系统' },
    ],
  },
  {
    id: 'help',
    name: 'help',
    title: '帮助',
    detail: '看看输入框能做什么',
    aliases: ['帮助', '?'],
  },
]

/** What is typed after the slash: "/lay" is "lay", "/" is "". */
export function commandText(text: string): string | null {
  const trimmed = text.trimStart()
  if (!trimmed.startsWith('/')) return null
  return trimmed.slice(1)
}

/**
 * The commands a typed "/…" may mean: its name or an alias starts with what
 * was typed, and a value is offered when one was named after a space
 * ("/layout s" offers 分栏 and 靠左… — every value, filtered by the word).
 */
export interface CommandMatch {
  command: BoxCommand
  /** The value the words after the space name, if any. */
  value?: { name: string; title: string }
  /** What was typed after "command ": the word the values are filtered by. */
  rest: string
}

export function commandsFor(text: string): CommandMatch[] {
  const typed = commandText(text)
  if (typed === null) return []
  const [head, ...rest] = typed.split(/\s+/)
  const word = head.toLowerCase()
  const restText = rest.join(' ').trim().toLowerCase()
  const named = (command: BoxCommand) =>
    command.name === word || (command.aliases ?? []).some((alias) => alias.toLowerCase() === word)
  // A word that names a command with values is that command's menu: its values,
  // narrowed by the word after it. Anything else lists the commands the word starts.
  const exact = COMMANDS.find(named)
  if (exact?.values?.length) {
    return exact.values
      .filter((value) => !restText || value.name.startsWith(restText) || value.title.startsWith(restText))
      .map((value) => ({ command: exact, value, rest: restText }))
  }
  if (exact) return [{ command: exact, rest: restText }]
  const matching = COMMANDS.filter(
    (command) =>
      !word ||
      command.name.startsWith(word) ||
      (command.aliases ?? []).some((alias) => alias.toLowerCase().startsWith(word)),
  )
  return matching.map((command) => ({ command, rest: restText }))
}

/** Whether "/…" is a command at all: a command, or a value of one, by its exact name. */
export function isCommand(text: string): boolean {
  const typed = commandText(text)
  if (typed === null) return false
  const [head, second] = typed.split(/\s+/)
  const word = head.toLowerCase()
  const command = COMMANDS.find(
    (item) => item.name === word || (item.aliases ?? []).some((alias) => alias.toLowerCase() === word),
  )
  if (!command) return false
  if (!second) return true
  return Boolean(command.values?.some((value) => value.name === second.toLowerCase() || value.title === second))
}

/** What is typed after a command: "/layout split" is "split". */
export function commandArgument(text: string): string {
  const typed = commandText(text) ?? ''
  const space = typed.search(/\s/)
  return space === -1 ? '' : typed.slice(space + 1).trim()
}

/**
 * What choosing a row does. A command that takes a value does it when the row
 * names one ("/layout split"); without one it is a menu, and the page picks
 * with it rather than running anything.
 */
export function commandAction(match: CommandMatch): CommandAction | null {
  if (match.command.id === 'layout') {
    return match.value ? { type: 'layout', layout: match.value.name } : null
  }
  return { type: 'command', command: match.command }
}
