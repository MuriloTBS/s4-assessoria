export const config = { runtime: 'edge' }

const KV_KEY = 'landing:visits'
const CORS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }

async function getKv() {
  const { kv } = await import('@vercel/kv')
  return kv
}

export default async function handler(req) {
  const url = new URL(req.url)
  const action = url.searchParams.get('action')

  if (action === 'track') {
    try {
      const kv = await getKv()
      const count = await kv.incr(KV_KEY)
      return new Response(JSON.stringify({ count }), { headers: CORS })
    } catch {
      return new Response(JSON.stringify({ count: null }), { headers: CORS })
    }
  }

  if (action === 'count') {
    try {
      const kv = await getKv()
      const count = (await kv.get(KV_KEY)) ?? 0
      return new Response(JSON.stringify({ count }), { headers: CORS })
    } catch {
      return new Response(JSON.stringify({ count: null }), { headers: CORS })
    }
  }

  const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? ''
  const host = req.headers.get('host') ?? 's4assessoria.com.br'
  const proto = host.startsWith('localhost') ? 'http' : 'https'
  const baseUrl = `${proto}://${host}`

  const start = Date.now()
  try {
    const res = await fetch(`${baseUrl}/api/projects/?limit=1`, {
      headers: { 'x-s4-internal-key': INTERNAL_KEY },
    })
    const latency = Date.now() - start

    if (!res.ok) {
      return new Response(
        JSON.stringify({ ok: false, latency, status: res.status, source: 'api' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      )
    }

    const data = await res.json()
    const ordsOk = Array.isArray(data.items)

    return new Response(
      JSON.stringify({ ok: ordsOk, latency, ords: ordsOk ? 'up' : 'degraded' }),
      { status: ordsOk ? 200 : 503, headers: { 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, latency: Date.now() - start, error: err.message }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
