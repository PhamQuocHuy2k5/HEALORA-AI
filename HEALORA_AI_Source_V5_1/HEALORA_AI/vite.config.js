import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { protectProjectResources } from './scripts/private-resources.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [protectProjectResources(), react()],
  server: {
    watch: { ignored: ['**/.cache/**', '**/backups/**', '**/back_end/**', '**/HEALORA_AI_Brand_V64_Approved/**', '**/HEALORA_Visual_Redesign_Patch_V1/**'] },
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/HEALORA_AI_Brand_V64_Approved/**', '**/HEALORA_Visual_Redesign_Patch_V1/**', '**/back_end/**', '**/backups/**', '**/.cache/**'] },
    // Dev-only: forward /api/* to the backend service so the frontend can use
    // same-origin relative URLs (matches VITE_API_URL="" in .env.example).
    proxy: {
      '/api': {
        target: process.env.BACKEND_URL || 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
    },
  },
})
