import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Frontend-only unit tests. Backend tests live in back_end/ and run with
// their own vitest config (`npm test` inside back_end/).
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
})
