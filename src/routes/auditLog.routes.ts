import { Router } from 'express'
import { AuditLog } from '../models/AuditLog.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { parsePagination } from '../utils/pagination.js'

export const auditLogRouter = Router()

auditLogRouter.use(requireAuth, requirePermission('viewAuditLog'))

auditLogRouter.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  const filter = q
    ? {
        $or: [
          { event: { $regex: q, $options: 'i' } },
          { actorEmail: { $regex: q, $options: 'i' } },
          { outcome: { $regex: q, $options: 'i' } },
        ],
      }
    : {}

  const { limit, offset } = parsePagination(req)
  const [events, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit),
    AuditLog.countDocuments(filter),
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
  })
})
