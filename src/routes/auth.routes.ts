import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { signToken } from '../utils/jwt.js'
import { requireAuth } from '../middleware/auth.js'
import { env } from '../config/env.js'
import { recordAudit } from '../models/AuditLog.js'
import { hasPermission } from '../utils/permissions.js'

export const authRouter = Router()

async function toPublic(user: InstanceType<typeof User>) {
  const [canAccessAdminPortal, roleDoc] = await Promise.all([
    hasPermission(user, 'viewAdminPortal'),
    Role.findOne({ key: user.role }),
  ])
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleLabel: roleDoc?.label ?? user.role,
    department: user.department,
    isSystemAdmin: user.isSystemAdmin,
    canAccessAdminPortal,
  }
}

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {}
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' })

  const normalizedEmail = String(email).toLowerCase().trim()
  const user = await User.findOne({ email: normalizedEmail })
  if (!user || user.status !== 'active') {
    await recordAudit({ event: 'login_failed', actorEmail: normalizedEmail, layer: 'API Gateway', outcome: 'denied' })
    return res.status(401).json({ error: 'Invalid credentials' })
  }

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) {
    await recordAudit({ event: 'login_failed', actorEmail: user.email, layer: 'API Gateway', outcome: 'denied' })
    return res.status(401).json({ error: 'Invalid credentials' })
  }

  const token = signToken({ sub: user.id, email: user.email, role: user.role, isSystemAdmin: user.isSystemAdmin })
  await recordAudit({ event: 'login_succeeded', actorEmail: user.email, layer: 'API Gateway' })
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 8 * 60 * 60 * 1000,
  })
  res.json({ user: await toPublic(user) })
})

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    secure: env.nodeEnv === 'production',
  })
  res.json({ ok: true })
})

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user!.sub)
  if (!user) return res.status(401).json({ error: 'Not authenticated' })
  res.json({ user: await toPublic(user) })
})
