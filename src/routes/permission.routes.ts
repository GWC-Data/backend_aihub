import { Router } from 'express'
import { PermissionMatrix, PERMISSION_ACTIONS } from '../models/PermissionMatrix.js'
import { Role } from '../models/Role.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { recordAudit } from '../models/AuditLog.js'
import { getPermissionMatrix } from '../utils/permissions.js'

export const permissionRouter = Router()

permissionRouter.use(requireAuth, requirePermission('managePermissions'))

permissionRouter.get('/', async (_req, res) => {
  const matrix = await getPermissionMatrix()
  const roles = await Role.find().sort({ createdAt: 1 })
  res.json({
    matrix: Object.fromEntries(matrix),
    roles: roles.map((r) => ({ key: r.key, label: r.label })),
    actions: PERMISSION_ACTIONS,
  })
})

permissionRouter.put('/', async (req, res) => {
  const { matrix } = req.body ?? {}
  if (!matrix) return res.status(400).json({ error: 'matrix is required' })

  const validRoleKeys = new Set((await Role.find()).map((r) => r.key))

  for (const role of Object.keys(matrix)) {
    if (!validRoleKeys.has(role)) return res.status(400).json({ error: `Invalid role: ${role}` })
    for (const action of Object.keys(matrix[role])) {
      if (!PERMISSION_ACTIONS.includes(action as any)) {
        return res.status(400).json({ error: `Invalid permission action: ${action}` })
      }
    }
  }

  const doc = await PermissionMatrix.findOneAndUpdate(
    { singleton: 'default' },
    { singleton: 'default', matrix },
    { upsert: true, new: true },
  )
  await recordAudit({ event: 'permission_matrix_updated', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ matrix: Object.fromEntries(doc.matrix as any) })
})
