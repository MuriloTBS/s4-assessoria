import { createResourceHandler, HttpError } from '../_lib/resource.js'

const COMPLEXITIES = ['Simples', 'Médio', 'Complexo', 'Muito Complexo']

export default createResourceHandler({
  basePath: '/api/parameters',
  type: 'PARAMS',
  fields: ['hourly_rate', 'default_margin', 'default_complexity'],
  numeric: ['hourly_rate', 'default_margin'],
  singleton: true,
  validate: async (_uid, data) => {
    if (data.hourly_rate != null && data.hourly_rate < 0) throw new HttpError(400, 'invalid_hourly_rate')
    if (data.default_margin != null && (data.default_margin < 0 || data.default_margin > 100)) throw new HttpError(400, 'invalid_default_margin')
    if (data.default_complexity != null && !COMPLEXITIES.includes(data.default_complexity)) throw new HttpError(400, 'invalid_default_complexity')
  },
})
