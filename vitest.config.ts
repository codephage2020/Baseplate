import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// The UI's components use the automatic JSX runtime, as in the extension's build.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': resolve(__dirname, 'src/ui') } },
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/ui/setup.ts'],
  },
})
