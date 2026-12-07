// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Banco falso em memória com a mesma interface de api/_lib/db.js
type Item = Record<string, unknown> & { id: number }
const store = new Map<string, Item>()
const seq: Record<string, number> = {}
const key = (uid: number, type: string, id: number) => `${uid}|${type}|${id}`

vi.mock('../../../api/_lib/db.js', () => ({
  ping: vi.fn(async () => true),
  nextId: vi.fn(async (entity: string) => (seq[entity] = (seq[entity] ?? 0) + 1)),
  listOwned: vi.fn(async (uid: number, type: string) =>
    [...store.entries()].filter(([k]) => k.startsWith(`${uid}|${type}|`)).map(([, v]) => v)),
  getOwned: vi.fn(async (uid: number, type: string, id: number) => store.get(key(uid, type, id)) ?? null),
  putOwned: vi.fn(async (uid: number, type: string, item: Item) => {
    const v = { ...item, user_id: uid }
    store.set(key(uid, type, item.id), v)
    return v
  }),
  deleteOwned: vi.fn(async (uid: number, type: string, id: number) => { store.delete(key(uid, type, id)) }),
}))

const { createSessionToken } = await import('../../../api/_lib/session.js')
const clients = (await import('../../../api/services/clients.js')).default
const projects = (await import('../../../api/services/projects.js')).default
const steps = (await import('../../../api/services/steps.js')).default
const parameters = (await import('../../../api/services/parameters.js')).default

function res() {
  const r = { statusCode: 0, body: undefined as unknown, status: vi.fn(), json: vi.fn() }
  r.status.mockImplementation((c: number) => { r.statusCode = c; return r })
  r.json.mockImplementation((b: unknown) => { r.body = b; return r })
  return r
}

function req(uid: number | null, method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
  const cookie = uid === null ? undefined : `s4_session=${createSessionToken(uid, `u${uid}@t.com`, 'U')}`
  return { method, url, body, headers: { ...(cookie ? { cookie } : {}), ...headers } }
}

type Handler = (rq: unknown, rs: unknown) => Promise<unknown>
async function call(h: Handler, ...args: Parameters<typeof req>) {
  const r = res()
  await h(req(...args), r)
  return r
}

describe('handlers de recursos (DynamoDB)', () => {
  beforeEach(() => {
    store.clear()
    for (const k of Object.keys(seq)) delete seq[k]
    vi.stubEnv('SESSION_SECRET', 'test-secret')
    vi.stubEnv('INTERNAL_API_KEY', 'svc-key')
  })

  it('exige sessão', async () => {
    const r = await call(clients, null, 'GET', '/api/clients/')
    expect(r.statusCode).toBe(401)
  })

  it('health check com chave interna responde { items: [] }', async () => {
    const r = await call(projects, null, 'GET', '/api/projects/?limit=1', undefined, { 'x-s4-internal-key': 'svc-key' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toEqual({ items: [] })
  })

  it('cria cliente sempre no usuário da sessão, ignorando user_id do corpo', async () => {
    const r = await call(clients, 1, 'POST', '/api/clients/', { name: 'ACME', user_id: 999 })
    expect(r.statusCode).toBe(201)
    expect(r.body).toMatchObject({ id: 1, name: 'ACME', user_id: 1 })
  })

  it('um usuário não lê o cliente de outro', async () => {
    await call(clients, 1, 'POST', '/api/clients/', { name: 'ACME' })
    expect((await call(clients, 2, 'GET', '/api/clients/1')).statusCode).toBe(404)
    expect((await call(clients, 2, 'GET', '/api/clients/?q={"user_id":1}')).body).toEqual({ items: [] })
  })

  it('valida campos obrigatórios', async () => {
    const r = await call(clients, 1, 'POST', '/api/clients/', { email: 'x@y.com' })
    expect(r.statusCode).toBe(400)
    expect(r.body).toEqual({ error: 'missing_name' })
  })

  it('projeto exige cliente do próprio usuário e status válido', async () => {
    await call(clients, 2, 'POST', '/api/clients/', { name: 'Alheio' })
    expect((await call(projects, 1, 'POST', '/api/projects/', { name: 'P', client_id: 1 })).body)
      .toEqual({ error: 'invalid_client' })
    await call(clients, 1, 'POST', '/api/clients/', { name: 'Meu' })
    expect((await call(projects, 1, 'POST', '/api/projects/', { name: 'P', client_id: 2, status: 'Xpto' })).body)
      .toEqual({ error: 'invalid_status' })
    const ok = await call(projects, 1, 'POST', '/api/projects/', { name: 'P', client_id: 2, value: '1500.5' })
    expect(ok.body).toMatchObject({ status: 'Em andamento', value: 1500.5 })
  })

  it('filtra por q e ordena por orderby', async () => {
    await call(clients, 1, 'POST', '/api/clients/', { name: 'C' })
    await call(projects, 1, 'POST', '/api/projects/', { name: 'B', client_id: 1, deadline: '2027-02-01' })
    await call(projects, 1, 'POST', '/api/projects/', { name: 'A', client_id: 1, deadline: '2027-01-01' })
    const r = await call(projects, 1, 'GET', '/api/projects/?q={"client_id":1}&orderby=deadline')
    expect((r.body as { items: { name: string }[] }).items.map(p => p.name)).toEqual(['A', 'B'])
  })

  it('não exclui cliente com projetos', async () => {
    await call(clients, 1, 'POST', '/api/clients/', { name: 'C' })
    await call(projects, 1, 'POST', '/api/projects/', { name: 'P', client_id: 1 })
    expect((await call(clients, 1, 'DELETE', '/api/clients/1')).statusCode).toBe(409)
  })

  it('excluir projeto remove suas etapas', async () => {
    await call(clients, 1, 'POST', '/api/clients/', { name: 'C' })
    await call(projects, 1, 'POST', '/api/projects/', { name: 'P', client_id: 1 })
    await call(steps, 1, 'POST', '/api/steps/', { project_id: 1, title: 'E1', completed: true })
    await call(projects, 1, 'DELETE', '/api/projects/1')
    expect((await call(steps, 1, 'GET', '/api/steps/?q={"project_id":1}')).body).toEqual({ items: [] })
  })

  it('PUT mescla campos e mantém o id', async () => {
    await call(clients, 1, 'POST', '/api/clients/', { name: 'C' })
    await call(projects, 1, 'POST', '/api/projects/', { name: 'P', client_id: 1 })
    await call(steps, 1, 'POST', '/api/steps/', { project_id: 1, title: 'E1' })
    const r = await call(steps, 1, 'PUT', '/api/steps/1', { id: 77, completed: 1 })
    expect(r.body).toMatchObject({ id: 1, title: 'E1', completed: 1 })
  })

  it('parâmetros: um por usuário e margem entre 0 e 100', async () => {
    expect((await call(parameters, 1, 'POST', '/api/parameters/', { default_margin: 150 })).statusCode).toBe(400)
    await call(parameters, 1, 'POST', '/api/parameters/', { hourly_rate: 100 })
    await call(parameters, 1, 'POST', '/api/parameters/', { hourly_rate: 200 })
    const r = await call(parameters, 1, 'GET', '/api/parameters/')
    expect((r.body as { items: unknown[] }).items).toHaveLength(1)
    expect((r.body as { items: { hourly_rate: number }[] }).items[0].hourly_rate).toBe(200)
  })

  it('id inválido na URL vira 404', async () => {
    expect((await call(clients, 1, 'GET', '/api/clients/abc')).statusCode).toBe(404)
  })
})
