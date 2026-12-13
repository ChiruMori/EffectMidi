import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

export default defineConfig({
  resolve: {
    alias: { '@renderer': resolve('src/renderer/src'), '@root': resolve('.') }
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    coverage: { provider: 'v8', include: ['src/renderer/src/playback/**/*.ts'] }
  }
})
