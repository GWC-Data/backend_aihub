import { Router } from 'express'
import { AuditLog } from '../models/AuditLog.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { parsePagination } from '../utils/pagination.js'

export const auditLogRouter = Router()

auditLogRouter.use(requireAuth, requirePermission('viewAuditLog'))

auditLogRouter.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  const outcome = String(req.query.outcome ?? '').trim()
  const layer = String(req.query.layer ?? '').trim()

  const filter: Record<string, unknown> = q
    ? {
        $or: [
          { event: { $regex: q, $options: 'i' } },
          { actorEmail: { $regex: q, $options: 'i' } },
          { outcome: { $regex: q, $options: 'i' } },
        ],
      }
    : {}
  if (outcome && outcome !== 'all') filter.outcome = outcome
  if (layer && layer !== 'all') filter.layer = layer

  const { limit, offset } = parsePagination(req)
  const [events, total, passedCount, deniedCount, errorCount] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit),
    AuditLog.countDocuments(filter),
    AuditLog.countDocuments({ ...filter, outcome: 'passed' }),
    AuditLog.countDocuments({ ...filter, outcome: 'denied' }),
    AuditLog.countDocuments({ ...filter, outcome: 'error' }),
  ])
  res.json({
    events: events.map((e) => ({
      id: e.id,
      event: e.event,
      actorEmail: e.actorEmail,
      layer: e.layer,
      outcome: e.outcome,
      createdAt: e.createdAt,
    })),
    total,
    limit,
    offset,
    // Counts across the full filtered result set (not just this page), so KPI
    // tiles stay accurate regardless of pagination/search.
    passedCount,
    deniedCount,
    errorCount,
  })
})
