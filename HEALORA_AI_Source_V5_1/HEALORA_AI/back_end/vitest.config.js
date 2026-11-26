import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Bound concurrent cold Mongoose imports on Windows; keep the same tests
    // and timeouts instead of allowing one fork per logical CPU.
    maxWorkers: 2,
    include: ['src/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/routes/', 'src/middleware/', 'src/config/', 'src/services/chat/'],
      exclude: ['src/**/node_modules/**'],
    },
  },
})
