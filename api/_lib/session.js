import { createHmac, timingSafeEqual } from 'node:crypto'

const SESSION_MAX_AGE_MS = 86400 * 1000
const ADMIN_EMAIL = (process.env.S4_ADMIN_EMAIL ?? 'smnogueira@proton.me').toLowerCase()

function sign(payload) {
  return createHmac('sha256', process.env.SESSION_SECRET ?? 'dev-secret').update(payload).digest('base64url')
}

export function createSessionToken(id, email, name) {
  const payload = Buffer.from(JSON.stringify({ id, email, name, iat: Date.now() })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

/** Devolve { id, email, name } da sessão válida, ou null. */
export function getSession(req) {
  const cookie = req.headers?.cookie
  if (!cookie) return null
  const match = cookie.split(';').map(c => c.trim()).find(c => c.startsWith('s4_session='))
  if (!match) return null
  const [payload, sig] = match.slice('s4_session='.length).split('.')
  if (!payload || !sig) return null
  const expected = sign(payload)
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (Date.now() - data.iat > SESSION_MAX_AGE_MS) return null
    return { id: Number(data.id), email: data.email, name: data.name }
  } catch {
    return null
  }
}

/** Chamada de serviço (health check, cron) com a chave interna do servidor. */
export function isServiceCall(req) {
  const key = req.headers?.['x-s4-internal-key']
  const expected = process.env.INTERNAL_API_KEY
  return Boolean(key && expected && key === expected)
}

export function isAdmin(session) {
  return Boolean(session?.email && session.email.toLowerCase() === ADMIN_EMAIL)
}
