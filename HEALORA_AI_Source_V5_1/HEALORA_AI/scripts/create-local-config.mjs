#!/usr/bin/env node
/** Generate secrets for development-only .env files; never overwrite existing files. */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const random = (bytes = 32) => crypto.randomBytes(bytes).toString('hex')
const rootTemplate = `# Generated local development config. NEVER commit this file.\nVITE_API_URL=\nVITE_GOOGLE_CLIENT_ID=\nMONGO_ROOT_USER=healora\nMONGO_ROOT_PASS=${random(24)}\nREDIS_PASSWORD=${random(24)}\nDOMAIN=localhost\nOLLAMA_URL_DOCKER=http://host.docker.internal:11434\nOLLAMA_CHAT_MODEL=qwen2.5:3b\nOLLAMA_EMBED_MODEL=nomic-embed-text\n`
const backendTemplate = `# Generated local development config. NEVER commit this file.\nNODE_ENV=development\nPORT=4000\nCLIENT_ORIGIN=http://localhost:5173\nCOOKIE_SECURE=false\nJWT_SECRET=${random(48)}\nMEMORY_ENCRYPTION_KEY=${random(32)}\nAI_PROVIDER=ollama\nOLLAMA_URL=http://127.0.0.1:11434\nOLLAMA_CHAT_MODEL=qwen2.5:3b\nOLLAMA_EMBED_MODEL=nomic-embed-text\nMONGODB_URI=mongodb://127.0.0.1:27017/healora\nNEO4J_URI=bolt://127.0.0.1:7687\nNEO4J_USERNAME=neo4j\nNEO4J_PASSWORD=\nREDIS_ENABLED=false\nPAYPAL_MODE=sandbox\nALLOW_REAL_PAYMENTS=false\nPAYPAL_CLIENT_ID=\nPAYPAL_CLIENT_SECRET=\nPAYPAL_WEBHOOK_ID=\nSMTP_HOST=127.0.0.1\nSMTP_PORT=1025\nSMTP_SECURE=false\nSMTP_USER=\nSMTP_PASS=\nSMTP_FROM=HEALORA AI <no-reply@localhost>\n`
for (const [filename, contents] of [['.env', rootTemplate], ['back_end/.env', backendTemplate]]) {
  const full = path.join(root, filename)
  if (fs.existsSync(full)) {
    console.log(`[SKIP] ${filename} already exists, will not overwrite`)
    continue
  }
  fs.writeFileSync(full, contents, { flag: 'wx', mode: 0o600 })
  console.log(`[CREATED] ${filename} (local-only; keep private)`)
}
console.log('NOTE: Configure MongoDB/Neo4j separately; these example URIs do not start services.')
