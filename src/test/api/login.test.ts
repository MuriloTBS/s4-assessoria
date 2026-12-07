// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const findUserByEmail = vi.fn()

vi.mock('@node-rs/argon2', () => ({ verify: vi.fn() }))
vi.mock('@vercel/kv', () => ({ kv: { incr: vi.fn().mockResolvedValue(1), expire: vi.fn() } }))
vi.mock('../../../api/_lib/db.js', () => ({ findUserByEmail }))

function makeRes() {
  const res: Record<string, ReturnType<typeof vi.fn>> = {}
  res['status'] = vi.fn().mockReturnValue(res)
  res['json'] = vi.fn().mockReturnValue(res)
  res['setHeader'] = vi.fn().mockReturnValue(res)
  return res
}

function makeReq(body = {}, method = 'POST') {
  return {
    method,
    body: { email: `user-${Math.random()}@test.com`, password: 'senha123', ...body },
    headers: { 'x-forwarded-for': '127.0.0.1' },
  }
}

function dbUser(overrides = {}) {
  return { id: 1, email: 'user@test.com', name: 'Test User', password_hash: '$argon2id$test', account_status: 'active', ...overrides }
}

describe('POST /api/auth/login', () => {
  let handler: (req: unknown, res: unknown) => Promise<unknown>
  let verifyMock: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.stubEnv('AUTH_PEPPER', 'test-pepper')
    vi.stubEnv('SESSION_SECRET', 'test-secret')
    findUserByEmail.mockReset()
    handler = (await import('../../../api/auth/login.js')).default
    verifyMock = vi.mocked((await import('@node-rs/argon2')).verify)
    verifyMock.mockReset()
  })

  it('retorna 405 para métodos não-POST', async () => {
    const res = makeRes()
    await handler(makeReq({}, 'GET'), res)
    expect(res['status']).toHaveBeenCalledWith(405)
  })

  it('retorna 400 quando email ou senha ausentes', async () => {
    const res = makeRes()
    await handler(makeReq({ email: '' }), res)
    expect(res['status']).toHaveBeenCalledWith(400)
  })

  it('retorna 503 (não "senha incorreta") quando o banco está fora do ar', async () => {
    findUserByEmail.mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res['status']).toHaveBeenCalledWith(503)
    expect(res['json']).toHaveBeenCalledWith({ error: 'service_unavailable' })
  })

  it('retorna 401 quando usuário não existe', async () => {
    findUserByEmail.mockResolvedValueOnce(null)
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res['status']).toHaveBeenCalledWith(401)
    expect(res['json']).toHaveBeenCalledWith({ error: 'invalid' })
  })

  it('retorna 403 quando conta está PENDENTE', async () => {
    findUserByEmail.mockResolvedValueOnce(dbUser({ account_status: 'PENDING' }))
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res['status']).toHaveBeenCalledWith(403)
    expect(res['json']).toHaveBeenCalledWith({ error: 'PENDING' })
  })

  it('retorna 403 quando conta está suspensa', async () => {
    findUserByEmail.mockResolvedValueOnce(dbUser({ account_status: 'suspended' }))
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res['status']).toHaveBeenCalledWith(403)
  })

  it('retorna 401 quando a senha está incorreta', async () => {
    findUserByEmail.mockResolvedValueOnce(dbUser())
    verifyMock.mockResolvedValueOnce(false)
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res['status']).toHaveBeenCalledWith(401)
  })

  it('retorna 200 e cookie de sessão em login bem-sucedido', async () => {
    findUserByEmail.mockResolvedValueOnce(dbUser())
    verifyMock.mockResolvedValueOnce(true)
    const res = makeRes()
    await handler(makeReq(), res)
    expect(verifyMock).toHaveBeenCalledWith('$argon2id$test', 'senha123test-pepper')
    expect(res['status']).toHaveBeenCalledWith(200)
    expect(res['json']).toHaveBeenCalledWith({ id: 1, email: 'user@test.com', name: 'Test User' })
    expect(res['setHeader']).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('s4_session='))
  })
})
