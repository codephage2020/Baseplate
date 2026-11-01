// Holds the front end to its chosen stack (docs/frontend.md): one library per
// job, one version of each, and nothing else imported by the UI.
//
//   npm run check:deps
//
// Fails, saying why, when a package doing a chosen library's job is added,
// when a chosen library is in the tree twice, or when the UI imports
// something outside the list.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const direct = { ...pkg.dependencies, ...pkg.devDependencies }

// Each job's library, and what would do the same job twice.
const STACK = {
  'components (shadcn/ui, Base UI)': {
    use: ['@base-ui/react'],
    not: [/^@radix-ui\//, /^@mui\//, /^antd$/, /^@chakra-ui\//, /^@mantine\//, /^@headlessui\//, /^react-aria/, /^@ark-ui\//],
  },
  icons: { use: ['lucide-react'], not: [/^react-icons$/, /^@heroicons\//, /^@tabler\/icons/, /^@phosphor-icons\//, /^@radix-ui\/react-icons$/] },
  animation: { use: ['motion'], not: [/^framer-motion$/, /^react-spring$/, /^@react-spring\//, /^gsap$/, /^animejs$/, /^react-transition-group$/] },
  'resizable layout': { use: ['react-resizable-panels'], not: [/^react-split-pane$/, /^allotment$/, /^react-grid-layout$/, /^split\.js$/] },
  'drag and drop': { use: ['@dnd-kit/core'], not: [/^react-dnd/, /^react-beautiful-dnd$/, /^@hello-pangea\/dnd$/, /^sortablejs$/, /^react-sortablejs$/] },
  state: { use: ['zustand'], not: [/^redux$/, /^@reduxjs\//, /^react-redux$/, /^mobx/, /^jotai$/, /^recoil$/, /^valtio$/, /^xstate$/] },
  styling: { use: ['tailwindcss'], not: [/^styled-components$/, /^@emotion\//, /^@stitches\//, /^@vanilla-extract\//, /^sass$/, /^less$/] },
  'class names': { use: ['cn', 'class-variance-authority'], not: [/^clsx$/, /^classnames$/, /^tailwind-merge$/] },
}

// What the UI may import; anything else is a new dependency to argue for first.
const UI_IMPORTS = [
  'react',
  'react-dom',
  '@base-ui/react',
  'lucide-react',
  'motion',
  'react-resizable-panels',
  '@dnd-kit/core',
  '@dnd-kit/sortable',
  '@dnd-kit/utilities',
  'zustand',
  'cn',
  'class-variance-authority',
  'marked',
  'dompurify',
]

const problems = []

for (const [job, { not }] of Object.entries(STACK)) {
  for (const name of Object.keys(direct)) {
    if (not.some((re) => re.test(name))) problems.push(`${name}: does the ${job} job, which ${STACK[job].use.join(' + ')} already does`)
  }
}

// One version of each chosen library in the whole tree.
// npm ls exits non-zero when the tree has problems (a listed package not installed); its JSON still holds the tree.
const lsOutput = (() => {
  try {
    return execFileSync('npm', ['ls', '--all', '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 2 ** 20, stdio: ['ignore', 'pipe', 'ignore'] })
  } catch (err) {
    return err.stdout
  }
})()
const tree = JSON.parse(lsOutput)
const versions = new Map()
;(function walk(node) {
  for (const [name, child] of Object.entries(node.dependencies ?? {})) {
    if (child.version) versions.set(name, new Set([...(versions.get(name) ?? []), child.version]))
    walk(child)
  }
})(tree)
for (const name of [...Object.values(STACK).flatMap((s) => s.use), 'react', 'react-dom', 'framer-motion']) {
  const found = versions.get(name)
  if (found && found.size > 1) problems.push(`${name}: ${found.size} versions in the tree (${[...found].join(', ')})`)
}

// The UI imports only what is listed.
const uiDir = path.join(root, 'src/ui')
for (const file of fs.readdirSync(uiDir, { recursive: true })) {
  if (!/\.(tsx?|css)$/.test(file)) continue
  const text = fs.readFileSync(path.join(uiDir, file), 'utf8')
  for (const [, spec] of text.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)) {
    if (spec.startsWith('.') || spec.startsWith('@/') || spec.startsWith('tailwindcss') || spec === 'tw-animate-css') continue
    const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]
    if (!UI_IMPORTS.includes(name)) problems.push(`src/ui/${file} imports ${name}, which isn't in the stack`)
  }
}

if (problems.length) {
  console.error(`check:deps found ${problems.length} problem${problems.length > 1 ? 's' : ''}:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('check:deps: one library per job, one version each, UI imports within the stack.')
