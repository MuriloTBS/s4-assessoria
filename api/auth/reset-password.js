import { createHmac, timingSafeEqual } from 'node:crypto'
import { hash as argon2Hash } from '@node-rs/argon2'

import { findUserByEmail, updateUser } from '../_lib/db.js'

const RESET_SECRET = process.env.RESET_SECRET
const PEPPER = process.env.AUTH_PEPPER
const ONE_HOUR_MS = 60 * 60 * 1000

function verifyToken(email, timestamp, token) {
  const expected = createHmac('sha256', RESET_SECRET)
    .update(`${email}:${timestamp}`)
    .digest('base64url')
  try {
    return timingSafeEqual(Buffer.from(token), Buffer.from(expected))
  } catch {
    return false
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { email, token, timestamp, password } = req.body
  if (!email || !token || !timestamp || !password) return res.status(400).json({ error: 'invalid' })
  if (password.length < 6 || password.length > 128) return res.status(400).json({ error: 'password_length' })

  // Check token age
  if (Date.now() - Number(timestamp) > ONE_HOUR_MS) return res.status(400).json({ error: 'token_expired' })

  // Verify HMAC
  if (!verifyToken(email.toLowerCase().trim(), timestamp, token)) return res.status(400).json({ error: 'invalid_token' })

  try {
    const user = await findUserByEmail(email)
    if (!user) return res.status(400).json({ error: 'invalid' })
    const newHash = await argon2Hash(password + PEPPER)
    await updateUser(user.id, { password_hash: newHash })
    return res.status(200).json({ ok: true })
  } catch (err) {
    console.error('[S4-AUTH] reset-password falhou:', err?.message)
    return res.status(503).json({ error: 'service_unavailable' })
  }
}
