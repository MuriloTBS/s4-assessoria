import { verify as argon2Verify } from '@node-rs/argon2'
import { findUserByEmail } from '../_lib/db.js'
import { createSessionToken } from '../_lib/session.js'

const PEPPER = process.env.AUTH_PEPPER
const WINDOW_SECS = 15 * 60
const MAX_ATTEMPTS = 10

// Rate limiting global via Vercel KV; fallback em memória por instância
const memFallback = new Map()

async function isRateLimited(ip, email) {
  // Chave combina IP + email normalizado — evita bypass por rotação de email
  const key = `rl:login:${ip}:${email.toLowerCase().trim()}`
  try {
    const { kv } = await import('@vercel/kv')
    const count = await kv.incr(key)
    if (count === 1) await kv.expire(key, WINDOW_SECS)
    return count > MAX_ATTEMPTS
  } catch {
    // KV não configurado — fallback em memória (por instância serverless)
    // AVISO: sem Vercel KV, rate limiting não é global entre instâncias.
    // Crie um KV store em vercel.com/dashboard → Storage para corrigir.
    const now = Date.now()
    const rec = memFallback.get(key) ?? { count: 0, windowStart: now }
    if (now - rec.windowStart > WINDOW_SECS * 1000) { rec.count = 0; rec.windowStart = now }
    rec.count++
    memFallback.set(key, rec)
    return rec.count > MAX_ATTEMPTS
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() ?? 'unknown'

  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'invalid' })

  if (await isRateLimited(ip, email)) {
    return res.status(429).json({ error: 'too_many_attempts' })
  }

  let user
  try {
    user = await findUserByEmail(email)
  } catch (err) {
    console.error('[S4-HEALTH] login: banco indisponível', err?.name, err?.message)
    return res.status(503).json({ error: 'service_unavailable' })
  }
  if (!user) return res.status(401).json({ error: 'invalid' })

  try {
    if (user.account_status === 'PENDING') return res.status(403).json({ error: 'PENDING' })
    if (user.account_status === 'suspended') return res.status(403).json({ error: 'suspended' })

    const valid = await argon2Verify(user.password_hash, password + PEPPER)
    if (!valid) return res.status(401).json({ error: 'invalid' })

    const token = createSessionToken(user.id, user.email, user.name)
    const cookieOptions = [
      `s4_session=${token}`,
      'HttpOnly',
      'Secure',
      'SameSite=Strict',
      'Max-Age=86400',
      'Path=/',
    ].join('; ')

    res.setHeader('Set-Cookie', cookieOptions)
    return res.status(200).json({ id: user.id, email: user.email, name: user.name })
  } catch (err) {
    console.error('[S4-AUTH] login falhou:', err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
