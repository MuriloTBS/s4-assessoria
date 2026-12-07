import { hash as argon2Hash } from '@node-rs/argon2'

import { createUser, createOrg, setOrgOwner } from '../_lib/db.js'

const PEPPER = process.env.AUTH_PEPPER

function slugify(str) { return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36) }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { name, email, password, orgName } = req.body
  if (!name || !email || !password) return res.status(400).json({ error: 'invalid' })
  if (password.length < 6 || password.length > 128) return res.status(400).json({ error: 'password_length' })

  try {
    const passwordHash = await argon2Hash(password + PEPPER)

    // 1. Organização (fluxo SaaS), se informada
    const org = orgName?.trim()
      ? await createOrg({ name: orgName.trim(), slug: slugify(orgName.trim()), plan: 'free', status: 'active' })
      : null

    // 2. Usuário — entra PENDENTE até o admin aprovar
    const user = await createUser({
      name: String(name).trim().slice(0, 255),
      email: String(email).toLowerCase().trim(),
      password_hash: passwordHash,
      account_status: 'PENDING',
      ...(org ? { org_id: org.id } : {}),
    })

    // 3. Dono da organização
    if (org) await setOrgOwner(org.id, user.id)

    return res.status(201).json({ id: user.id, email: user.email, name: user.name, org_id: org?.id ?? null })
  } catch (err) {
    if (err?.message === 'email_taken') return res.status(409).json({ error: 'email_taken' })
    console.error('[S4-AUTH] cadastro falhou:', err?.name, err?.message)
    return res.status(500).json({ error: 'server_error' })
  }
}
