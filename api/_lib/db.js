// Acesso ao Postgres (Neon, driver HTTP serverless).
// Mantém a interface usada por resource.js, services e auth: listOwned/getOwned/putOwned/…
import { neon } from '@neondatabase/serverless'

let _sql = null
function sql() {
  if (_sql) return _sql
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada')
  _sql = neon(url)
  return _sql
}

// Tabela e colunas graváveis por tipo. Identificadores vêm SÓ deste mapa (nunca do usuário).
const TABLES = {
  CLIENT:  { table: 's4_clients',       cols: ['name', 'email', 'phone', 'company', 'notes'] },
  PROJECT: { table: 's4_projects',      cols: ['client_id', 'name', 'description', 'status', 'value', 'deadline', 'useful_links', 'notes'] },
  STEP:    { table: 's4_project_steps', cols: ['project_id', 'title', 'completed', 'position'] },
  PARAMS:  { table: 's4_parameters',    cols: ['hourly_rate', 'default_margin', 'default_complexity'] },
}
const USER_COLS = ['name', 'password_hash', 'account_status', 'org_id']

// NUMERIC volta como string no driver; DATE é lida como texto para não sofrer fuso
const NUMERIC = new Set(['value', 'hourly_rate', 'default_margin'])

function meta(type) {
  const m = TABLES[type]
  if (!m) throw new Error(`tipo desconhecido: ${type}`)
  return m
}

function selectList(cols) {
  return ['id', 'user_id', ...cols, 'created_at', 'updated_at']
    .map(c => (c === 'deadline' ? 'deadline::text AS deadline' : c)).join(', ')
}

/** Normaliza a linha do banco para JSON da API. */
export function clean(row) {
  if (!row) return null
  const out = { ...row }
  for (const k of Object.keys(out)) {
    if (NUMERIC.has(k) && out[k] != null) out[k] = Number(out[k])
    if (out[k] instanceof Date) out[k] = out[k].toISOString()
  }
  return out
}

const one = (rows) => (rows.length ? clean(rows[0]) : null)

export async function ping() {
  await sql().query('SELECT 1')
  return true
}

/** Reserva o próximo id do tipo (sequência da coluna identity). */
export async function nextId(entity) {
  const type = entity.toUpperCase()
  const { table } = meta(type)
  const rows = await sql().query(`SELECT nextval(pg_get_serial_sequence('${table}', 'id')) AS id`)
  return Number(rows[0].id)
}

// ── Usuários ────────────────────────────────────────────────
const USER_SELECT = 'id, email, name, password_hash, account_status, org_id, created_at, updated_at'

export async function getUser(id) {
  return one(await sql().query(`SELECT ${USER_SELECT} FROM s4_users WHERE id = $1`, [id]))
}

export async function findUserByEmail(email) {
  return one(await sql().query(`SELECT ${USER_SELECT} FROM s4_users WHERE email = $1`, [String(email).toLowerCase().trim()]))
}

/** Cria usuário com email único. Lança Error('email_taken') se já existir. */
export async function createUser(data) {
  try {
    return one(await sql().query(
      `INSERT INTO s4_users (email, name, password_hash, account_status, org_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${USER_SELECT}`,
      [String(data.email).toLowerCase().trim(), data.name, data.password_hash, data.account_status ?? 'PENDING', data.org_id ?? null],
    ))
  } catch (err) {
    if (err?.code === '23505') throw new Error('email_taken')
    throw err
  }
}

/** Atualiza só os campos permitidos do usuário. */
export async function updateUser(id, fields) {
  const cols = USER_COLS.filter(c => c in fields)
  if (!cols.length) return getUser(id)
  const sets = cols.map((c, i) => `${c} = $${i + 2}`).join(', ')
  return one(await sql().query(
    `UPDATE s4_users SET ${sets}, updated_at = now() WHERE id = $1 RETURNING ${USER_SELECT}`,
    [id, ...cols.map(c => fields[c])],
  ))
}

export async function listUsers() {
  return (await sql().query(`SELECT ${USER_SELECT} FROM s4_users ORDER BY created_at`)).map(clean)
}

/** Apaga o usuário; FKs ON DELETE CASCADE removem os dados dele. */
export async function deleteUser(id) {
  const rows = await sql().query('DELETE FROM s4_users WHERE id = $1 RETURNING id', [id])
  return rows.length > 0
}

// ── Organizações ────────────────────────────────────────────
export async function createOrg(data) {
  return one(await sql().query(
    'INSERT INTO s4_organizations (name, slug, plan, status) VALUES ($1, $2, $3, $4) RETURNING *',
    [data.name, data.slug, data.plan ?? 'free', data.status ?? 'active'],
  ))
}

export async function setOrgOwner(id, ownerId) {
  await sql().query('UPDATE s4_organizations SET owner_id = $2 WHERE id = $1', [id, ownerId])
}

// ── Entidades do usuário ────────────────────────────────────
export async function listOwned(uid, type) {
  const { table, cols } = meta(type)
  return (await sql().query(`SELECT ${selectList(cols)} FROM ${table} WHERE user_id = $1 ORDER BY id`, [uid])).map(clean)
}

export async function getOwned(uid, type, id) {
  const { table, cols } = meta(type)
  return one(await sql().query(`SELECT ${selectList(cols)} FROM ${table} WHERE user_id = $1 AND id = $2`, [uid, id]))
}

/** Insere ou atualiza (por id) uma entidade do usuário. */
export async function putOwned(uid, type, item) {
  const { table, cols } = meta(type)
  const values = cols.map(c => item[c] ?? null)
  const colList = ['id', 'user_id', ...cols].join(', ')
  const params = ['$1', '$2', ...cols.map((_, i) => `$${i + 3}`)].join(', ')
  const updates = [...cols.map(c => `${c} = EXCLUDED.${c}`), 'updated_at = now()'].join(', ')
  return one(await sql().query(
    `INSERT INTO ${table} (${colList}) OVERRIDING SYSTEM VALUE VALUES (${params})
     ON CONFLICT (id) DO UPDATE SET ${updates} WHERE ${table}.user_id = EXCLUDED.user_id
     RETURNING ${selectList(cols)}`,
    [item.id, uid, ...values],
  ))
}

export async function deleteOwned(uid, type, id) {
  const { table } = meta(type)
  await sql().query(`DELETE FROM ${table} WHERE user_id = $1 AND id = $2`, [uid, id])
}

/** Todos os registros de um tipo (cron de prazos). */
export async function scanType(type) {
  if (type === 'USER') return listUsers()
  const { table, cols } = meta(type)
  return (await sql().query(`SELECT ${selectList(cols)} FROM ${table} ORDER BY id`)).map(clean)
}
