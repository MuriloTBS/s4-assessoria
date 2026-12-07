// Painel admin: listar, aprovar e excluir contas. Só o admin acessa.
import * as db from '../_lib/db.js'
import { getSession, isAdmin } from '../_lib/session.js'

const STATUSES = ['active', 'PENDING', 'suspended']

function publicUser(u) {
  // Nunca devolve o hash da senha ao navegador
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password_hash, ...rest } = u
  return rest
}

export default async function handler(req, res) {
  const session = getSession(req)
  if (!session) return res.status(401).json({ error: 'unauthenticated' })
  if (!isAdmin(session)) return res.status(403).json({ error: 'forbidden' })

  const url = new URL(req.url ?? '', 'http://local')
  const rest = url.pathname.replace(/^\/api\/users/, '').replace(/^\/+|\/+$/g, '')
  const id = rest ? Number(rest) : null
  if (rest && !Number.isInteger(id)) return res.status(404).json({ error: 'not_found' })

  try {
    if (req.method === 'GET' && id === null) {
      const users = await db.listUsers()
      users.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      return res.status(200).json({ items: users.map(publicUser) })
    }
    if (req.method === 'GET') {
      const u = await db.getUser(id)
      return u ? res.status(200).json(publicUser(u)) : res.status(404).json({ error: 'not_found' })
    }
    if (req.method === 'PUT' && id !== null) {
      const status = req.body?.account_status
      if (!STATUSES.includes(status)) return res.status(400).json({ error: 'invalid_account_status' })
      const u = await db.updateUser(id, { account_status: status })
      return u ? res.status(200).json(publicUser(u)) : res.status(404).json({ error: 'not_found' })
    }
    if (req.method === 'DELETE' && id !== null) {
      if (id === session.id) return res.status(400).json({ error: 'cannot_delete_self' })
      const ok = await db.deleteUser(id)
      return ok ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'not_found' })
    }
    return res.status(405).json({ error: 'method_not_allowed' })
  } catch (err) {
    console.error('[S4-DB] users falhou:', err?.name, err?.message)
    return res.status(503).json({ error: 'service_unavailable' })
  }
}
