import type { Request, Response, NextFunction } from 'express'
import type { PermissionAction } from '../models/PermissionMatrix.js'
import { hasPermission } from '../utils/permissions.js'

export function requirePermission(action: PermissionAction) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' })

    const allowed = await hasPermission(req.user, action)
    if (!allowed) {
      return res.status(403).json({ error: `Role "${req.user.role}" lacks permission: ${action}` })
    }
    next()
  }
}
