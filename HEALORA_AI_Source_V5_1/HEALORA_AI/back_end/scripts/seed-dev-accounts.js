import 'dotenv/config'
import mongoose from 'mongoose'
import { createInterface } from 'node:readline/promises'
import { emitKeypressEvents } from 'node:readline'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { env } from '../src/config/env.js'
import { createDevelopmentAccount } from '../src/services/auth/devAccounts.js'
import { normalizeEmail } from '../src/utils/accountValidation.js'

export function readPassword(prompt, { input = process.stdin, output = process.stdout, prepareInput = emitKeypressEvents } = {}) {
  if (!input.isTTY || !output.isTTY) throw new Error('A private interactive terminal is required. Passwords cannot be passed as arguments or piped input.')
  output.write(prompt)
  prepareInput(input)
  input.setRawMode(true)
  input.resume()
  return new Promise((resolve, reject) => {
    let value = ''
    const finish = (error) => {
      input.removeListener('keypress', onKey)
      input.setRawMode(false)
      input.pause()
      output.write('\n')
      if (error) { value = ''; reject(error) } else { resolve(value); value = '' }
    }
    const onKey = (text, key = {}) => {
      if (key.ctrl && key.name === 'c') return finish(new Error('Cancelled.'))
      if (key.name === 'return' || key.name === 'enter') return finish()
      if (key.name === 'backspace') value = [...value].slice(0, -1).join('')
      else if (typeof text === 'string' && !key.ctrl && !key.meta && [...text].every(char => char.codePointAt(0) >= 32 && char.codePointAt(0) !== 127)) value += text
      // Echo neither the password nor its length.
    }
    input.on('keypress', onKey)
  })
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log('From back_end: npm run seed:dev\nCreates DA2HP (admin) and ND1 (user), prompting for each real email and a hidden password. Existing accounts are never overwritten. Disabled in production.')
    return
  }
  if (process.argv.length > 2) throw new Error('No arguments accepted; secrets must be entered at the private terminal prompts.')
  if (env.isProd) throw new Error('Seeding is disabled in production.')
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run this command in a private interactive terminal; passwords will not be echoed.')
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 })
  try {
    for (const account of [{ username: 'DA2HP', role: 'admin' }, { username: 'ND1', role: 'user' }]) {
      const rl = createInterface({ input: process.stdin, output: process.stdout })
      let email
      try { email = normalizeEmail(await rl.question(`${account.username} (${account.role}) email: `)) }
      finally { rl.close() }
      let password = await readPassword('Password (12+ characters, hidden): ')
      let confirmation = await readPassword('Confirm password (hidden): ')
      try {
        if (password !== confirmation) throw new Error('Passwords do not match; no account was created for this username.')
        await createDevelopmentAccount({ ...account, email, password })
        console.log(`Created ${account.username} (${account.role}).`)
      } catch (error) {
        if (error.status === 409 || error.code === 11000) console.log(`${account.username}: account/email already exists; left unchanged.`)
        else throw error
      } finally { password = ''; confirmation = '' }
    }
  } finally { await mongoose.disconnect() }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Never print the error object: Mongo duplicate errors may include values.
    console.error(error.status === 400 ? error.message : 'Seed stopped. Check terminal input, environment and MongoDB availability. No existing account was overwritten.')
    process.exitCode = 1
  })
}
