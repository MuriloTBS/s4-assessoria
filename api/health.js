export const config = { runtime: 'edge' }

const KV_TOTAL = 'landing:visits'
const CORS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }

async function getKv() {
  const { kv } = await import('@vercel/kv')
  return kv
}

function todayUTC() {
  return new Date().toISOString().slice(0, 10)
}

export default async function handler(req) {
  const url = new URL(req.url)
  const action = url.searchParams.get('action')

  if (action === 'track') {
    try {
      const kv = await getKv()
      const vid = url.searchParams.get('vid') ?? ''
      const today = todayUTC()

      const [total] = await Promise.all([
        kv.incr(KV_TOTAL),
        kv.incr(`landing:visits:${today}`),
      ])

      if (vid) {
        const seenKey = `landing:seen:${today}:${vid}`
        const seen = await kv.get(seenKey)
        if (!seen) {
          await Promise.all([
            kv.incr(`landing:unique:${today}`),
            kv.set(seenKey, 1, { ex: 90000 }),
          ])
        }
      }

      return new Response(JSON.stringify({ count: total }), { headers: CORS })
    } catch {
      return new Response(JSON.stringify({ count: null }), { headers: CORS })
    }
  }

  if (action === 'count') {
    try {
      const kv = await getKv()
      const count = (await kv.get(KV_TOTAL)) ?? 0
      return new Response(JSON.stringify({ count }), { headers: CORS })
    } catch {
      return new Response(JSON.stringify({ count: null }), { headers: CORS })
    }
  }

  if (action === 'stats') {
    try {
      const kv = await getKv()
      const dates = []
      for (let i = 6; i >= 0; i--) {
        const d = new Date()
        d.setUTCDate(d.getUTCDate() - i)
        dates.push(d.toISOString().slice(0, 10))
      }

      const rows = await Promise.all(
        dates.map(async (date) => {
          const [visits, unique] = await Promise.all([
            kv.get(`landing:visits:${date}`),
            kv.get(`landing:unique:${date}`),
          ])
          return { date, visits: Number(visits ?? 0), unique: Number(unique ?? 0) }
        })
      )

      const total = Number((await kv.get(KV_TOTAL)) ?? 0)
      return new Response(JSON.stringify({ days: rows, total }), { headers: CORS })
    } catch {
      return new Response(JSON.stringify({ days: [], total: 0 }), { headers: CORS })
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
