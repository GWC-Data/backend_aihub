import type { Request } from 'express'

export interface Pagination {
  limit: number
  offset: number
}

const DEFAULT_LIMIT = 10
const MAX_LIMIT = 100

export function parsePagination(req: Request): Pagination {
  let limit = parseInt(String(req.query.limit ?? ''), 10)
  if (!Number.isFinite(limit) || limit <= 0) limit = DEFAULT_LIMIT
  limit = Math.min(limit, MAX_LIMIT)

  let offset = parseInt(String(req.query.offset ?? ''), 10)
  if (!Number.isFinite(offset) || offset < 0) offset = 0

  return { limit, offset }
}
