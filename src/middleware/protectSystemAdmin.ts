import type { Request, Response, NextFunction } from 'express'
import { User } from '../models/User.js'

/** Blocks edit/delete/role-change/status-change on the hardcoded super admin, regardless of caller. */
export async function blockIfSystemAdmin(req: Request, res: Response, next: NextFunction) {
  const target = await User.findById(req.params.id)
  if (target?.isSystemAdmin) {
    return res.status(403).json({ error: 'The super admin account cannot be modified or deleted.' })
  }
  next()
}
