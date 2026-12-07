import { Resend } from 'resend'
import { ping, scanType, getUser } from '../_lib/db.js'

function daysUntil(deadline) {
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  const d = new Date(deadline)
  d.setHours(0, 0, 0, 0)
  return Math.round((d - now) / (1000 * 60 * 60 * 24))
}

async function checkDbHealth() {
  const start = Date.now()
  try {
    await ping()
    return { ok: true, latency: Date.now() - start }
  } catch (e) {
    return { ok: false, latency: Date.now() - start, error: e?.name }
  }
}

export default async function handler(req, res) {
  const resend = new Resend(process.env.RESEND_API_KEY)

  // Só o cron do Vercel (ou a chave interna) pode disparar envios
  const auth = req.headers?.authorization
  const cronOk = process.env.CRON_SECRET ? auth === `Bearer ${process.env.CRON_SECRET}` : true
  if (!cronOk && req.headers?.['x-s4-internal-key'] !== process.env.INTERNAL_API_KEY) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  // Health check — roda a cada execução do cron
  const health = await checkDbHealth()
  if (!health.ok) {
    console.error('[S4-HEALTH] DynamoDB indisponível', JSON.stringify(health))
    return res.status(503).json({ error: 'db_unavailable', health })
  }

  try {
    // Fetch all active projects with deadlines
    const projects = (await scanType('PROJECT')).filter(p => p.status === 'Em andamento')

    const alerts = projects.filter(p => {
      if (!p.deadline) return false
      const days = daysUntil(p.deadline)
      return days >= 0 && days <= 3
    })

    if (alerts.length === 0) return res.status(200).json({ sent: 0, health })

    // Get unique user emails
    const userIds = [...new Set(alerts.map(p => p.user_id))]
    const users = {}
    for (const uid of userIds) {
      const u = await getUser(uid)
      if (u) users[uid] = u
    }

    let sent = 0
    for (const project of alerts) {
      const user = users[project.user_id]
      if (!user?.email) continue

      const days = daysUntil(project.deadline)
      const urgency = days === 0 ? '🔴 HOJE' : days === 1 ? '🟡 Amanhã' : `🟢 Em ${days} dias`

      await resend.emails.send({
        from: 'S4 Assessoria <contato@s4assessoria.com.br>',
        to: user.email,
        subject: `${urgency} — Prazo: ${project.name}`,
        html: `
          <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#0D1B2A;color:#e2e8f0;border-radius:12px">
            <div style="font-size:1.4rem;font-weight:900;color:#fff;margin-bottom:4px">S4 Assessoria</div>
            <div style="font-size:.65rem;color:#8a9bb0;letter-spacing:1px;text-transform:uppercase;margin-bottom:24px">Lembrete de prazo</div>
            <p style="color:#8a9bb0;font-size:.9rem;line-height:1.6;margin-bottom:8px">Olá, <strong style="color:#e2e8f0">${user.name}</strong></p>
            <div style="background:#162032;border:1px solid #2a3f5f;border-radius:10px;padding:20px;margin-bottom:20px">
              <div style="font-size:1.5rem;margin-bottom:8px">${urgency}</div>
              <div style="font-size:1rem;font-weight:700;color:#fff;margin-bottom:4px">${project.name}</div>
              <div style="font-size:.85rem;color:#8a9bb0">Prazo: ${new Date(project.deadline).toLocaleDateString('pt-BR')}</div>
              ${project.value ? `<div style="font-size:.85rem;color:#8a9bb0;margin-top:4px">Valor: R$ ${Number(project.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>` : ''}
            </div>
            <a href="https://s4assessoria.com.br/projects/${project.id}" style="display:inline-block;background:#3b82f6;color:#fff;font-weight:700;font-size:.9rem;padding:12px 24px;border-radius:8px;text-decoration:none">
              Ver projeto →
            </a>
          </div>
        `,
      })
      sent++
    }

    return res.status(200).json({ sent, total: alerts.length, health })
  } catch (err) {
    console.error('[S4-DEADLINE] Unexpected error', err?.message)
    return res.status(500).json({ error: 'server_error', detail: err?.message })
  }
}
