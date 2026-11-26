import mongoose from 'mongoose'
import { env } from '../config/env.js'

export async function connectDatabase() {
  try {
    await mongoose.connect(env.mongodbUri)
    console.log('MongoDB connected successfully.')
  } catch {
    console.error('MongoDB connection unavailable. Check local database configuration.')
    process.exit(1)
  }
}
