import * as db from '../_lib/db.js'
import { createResourceHandler, HttpError } from '../_lib/resource.js'

export default createResourceHandler({
  basePath: '/api/steps',
  type: 'STEP',
  fields: ['project_id', 'title', 'completed', 'position'],
  numeric: ['project_id', 'completed', 'position'],
  required: ['project_id', 'title'],
  filterable: ['project_id'],
  validate: async (uid, data) => {
    data.completed = data.completed ? 1 : 0
    if (data.position == null) data.position = 0
    if (!(await db.getOwned(uid, 'PROJECT', data.project_id))) throw new HttpError(400, 'invalid_project')
  },
})
