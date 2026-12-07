// Handler REST genérico para entidades do usuário, com o mesmo contrato que o
// frontend usava no ORDS: GET /x/?q={...}&orderby=&limit= → { items }, GET/PUT/DELETE /x/:id, POST /x/.
// O dono é SEMPRE o usuário da sessão; user_id vindo do navegador é ignorado.
import * as db from './db.js'
import { getSession, isServiceCall } from './session.js'

const MAX_TEXT = 4000
const MAX_LIST = 500

function sanitize(fields, body, numeric) {
  const out = {}
  for (const f of fields) {
    if (!(f in body)) continue
    const v = body[f]
    if (v === null || v === undefined || v === '') { out[f] = null; continue }
    if (numeric.includes(f)) {
      const n = typeof v === 'boolean' ? Number(v) : Number(v)
      if (!Number.isFinite(n)) throw new HttpError(400, `invalid_${f}`)
      out[f] = n
    } else {
      out[f] = String(v).slice(0, MAX_TEXT)
    }
  }
  return out
}

export class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status }
}

function parseRequest(req, basePath) {
  const url = new URL(req.url ?? '', 'http://local')
  const rest = url.pathname.slice(basePath.length).replace(/^\/+|\/+$/g, '')
  const id = rest ? Number(rest) : null
  if (rest && !Number.isInteger(id)) throw new HttpError(404, 'not_found')
  let filters = {}
  const q = url.searchParams.get('q')
  if (q) {
    try { filters = JSON.parse(q) } catch { throw new HttpError(400, 'invalid_query') }
  }
  const limit = Math.min(Number(url.searchParams.get('limit')) || MAX_LIST, MAX_LIST)
  return { id, filters, orderby: url.searchParams.get('orderby'), limit }
}

function applyList(items, { filters, orderby, limit }, filterable) {
  let out = items.filter(it => Object.entries(filters).every(([k, v]) =>
    !filterable.includes(k) || String(it[k]) === String(v)))
  if (orderby) {
    out = [...out].sort((a, b) => {
      const x = a[orderby], y = b[orderby]
      if (x == null) return 1
      if (y == null) return -1
      return x < y ? -1 : x > y ? 1 : 0
    })
  }
  return out.slice(0, limit)
}

/**
 * @param {object} cfg
 * @param {string} cfg.basePath  ex.: '/api/clients'
 * @param {string} cfg.type      ex.: 'CLIENT'
 * @param {string[]} cfg.fields  campos graváveis
 * @param {string[]} [cfg.numeric]
 * @param {string[]} [cfg.required]
 * @param {string[]} [cfg.filterable] chaves aceitas em ?q=
 * @param {(uid:number, data:object) => Promise<void>} [cfg.validate] lança HttpError
 * @param {(uid:number, id:number) => Promise<void>} [cfg.beforeDelete]
 * @param {boolean} [cfg.singleton] no máximo um item por usuário (parâmetros)
 */
export function createResourceHandler(cfg) {
  const { basePath, type, fields, numeric = [], required = [], filterable = [], validate, beforeDelete, singleton } = cfg

  return async function handler(req, res) {
    try {
      const session = getSession(req)
      if (!session) {
        // Health check do servidor: só confirma que o banco responde
        if (isServiceCall(req) && req.method === 'GET') {
          await db.ping()
          return res.status(200).json({ items: [] })
        }
        return res.status(401).json({ error: 'unauthenticated' })
      }
      const uid = session.id
      const parsed = parseRequest(req, basePath)
      const { id } = parsed

      if (req.method === 'GET') {
        if (id === null) {
          const items = await db.listOwned(uid, type)
          return res.status(200).json({ items: applyList(items, parsed, filterable) })
        }
        const item = await db.getOwned(uid, type, id)
        return item ? res.status(200).json(item) : res.status(404).json({ error: 'not_found' })
      }

      if (req.method === 'POST' && id === null) {
        const data = sanitize(fields, req.body ?? {}, numeric)
        for (const f of required) if (data[f] == null) throw new HttpError(400, `missing_${f}`)
        if (validate) await validate(uid, data)
        const existing = singleton ? (await db.listOwned(uid, type))[0] : null
        const ts = new Date().toISOString()
        const item = existing
          ? { ...existing, ...data, updated_at: ts }
          : { ...data, id: await db.nextId(type.toLowerCase()), created_at: ts, updated_at: ts }
        return res.status(existing ? 200 : 201).json(await db.putOwned(uid, type, item))
      }

      if (req.method === 'PUT' && id !== null) {
        const current = await db.getOwned(uid, type, id)
        if (!current) return res.status(404).json({ error: 'not_found' })
        const data = sanitize(fields, req.body ?? {}, numeric)
        const merged = { ...current, ...data, id, updated_at: new Date().toISOString() }
        for (const f of required) if (merged[f] == null) throw new HttpError(400, `missing_${f}`)
        if (validate) await validate(uid, merged)
        return res.status(200).json(await db.putOwned(uid, type, merged))
      }

      if (req.method === 'DELETE' && id !== null) {
        if (beforeDelete) await beforeDelete(uid, id)
        await db.deleteOwned(uid, type, id)
        return res.status(200).json({ ok: true })
      }

      return res.status(405).json({ error: 'method_not_allowed' })
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
      console.error(`[S4-DB] ${type} ${req.method} falhou:`, err?.name, err?.message)
      return res.status(503).json({ error: 'service_unavailable' })
    }
  }
}
