import { getSession } from '../_lib/session.js'

export default function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const session = getSession(req)
  if (!session) return res.status(401).json({ error: 'unauthenticated' })
  return res.status(200).json(session)
}
