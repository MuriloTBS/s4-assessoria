import * as db from '../_lib/db.js'
import { createResourceHandler, HttpError } from '../_lib/resource.js'

const STATUSES = ['Em andamento', 'Concluído', 'Pausado', 'Cancelado']

export default createResourceHandler({
  basePath: '/api/projects',
  type: 'PROJECT',
  fields: ['client_id', 'name', 'description', 'status', 'value', 'deadline', 'useful_links', 'notes'],
  numeric: ['client_id', 'value'],
  required: ['client_id', 'name'],
  filterable: ['client_id', 'status'],
  validate: async (uid, data) => {
    if (data.status == null) data.status = 'Em andamento'
    if (!STATUSES.includes(data.status)) throw new HttpError(400, 'invalid_status')
    if (data.deadline != null && !/^\d{4}-\d{2}-\d{2}/.test(data.deadline)) throw new HttpError(400, 'invalid_deadline')
    if (!(await db.getOwned(uid, 'CLIENT', data.client_id))) throw new HttpError(400, 'invalid_client')
  },
  // Etapas do projeto saem junto
  beforeDelete: async (uid, id) => {
    const steps = await db.listOwned(uid, 'STEP')
    for (const s of steps.filter(s => s.project_id === id)) await db.deleteOwned(uid, 'STEP', s.id)
  },
})
