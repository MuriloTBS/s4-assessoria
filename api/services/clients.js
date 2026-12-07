import * as db from '../_lib/db.js'
import { createResourceHandler, HttpError } from '../_lib/resource.js'

export default createResourceHandler({
  basePath: '/api/clients',
  type: 'CLIENT',
  fields: ['name', 'email', 'phone', 'company', 'notes'],
  required: ['name'],
  // Não deixa excluir cliente que ainda tem projetos
  beforeDelete: async (uid, id) => {
    const projects = await db.listOwned(uid, 'PROJECT')
    if (projects.some(p => p.client_id === id)) throw new HttpError(409, 'client_has_projects')
  },
})
