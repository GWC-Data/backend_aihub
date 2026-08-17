import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { blockIfSystemAdmin } from '../middleware/protectSystemAdmin.js'
import { recordAudit } from '../models/AuditLog.js'
import { parsePagination } from '../utils/pagination.js'

export const userRouter = Router()

function toPublic(u: InstanceType<typeof User>) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.department,
    status: u.status,
    isSystemAdmin: u.isSystemAdmin,
    createdAt: u.createdAt,
  }
}

userRouter.use(requireAuth, requirePermission('manageUsers'))

userRouter.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  const filter = q
    ? {
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { email: { $regex: q, $options: 'i' } },
          { department: { $regex: q, $options: 'i' } },
          { role: { $regex: q, $options: 'i' } },
        ],
      }
    : {}

  const { limit, offset } = parsePagination(req)
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit),
    User.countDocuments(filter),
  ])
  res.json({ users: users.map(toPublic), total, limit, offset })
})

userRouter.post('/', async (req, res) => {
  const { name, email, password, role, department } = req.body ?? {}
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email, password are required' })
  if (role && !(await Role.exists({ key: role }))) return res.status(400).json({ error: 'Invalid role' })

  const existing = await User.findOne({ email: String(email).toLowerCase().trim() })
  if (existing) return res.status(409).json({ error: 'A user with this email already exists' })

  const passwordHash = await bcrypt.hash(password, 10)
  const user = await User.create({
    name,
    email: String(email).toLowerCase().trim(),
    passwordHash,
    role: role ?? 'viewer',
    department: department ?? '—',
  })
  await recordAudit({ event: 'user_created', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.status(201).json({ user: toPublic(user) })
})

userRouter.patch('/:id', blockIfSystemAdmin, async (req, res) => {
  const { name, email, password, role, department, status } = req.body ?? {}
  if (role && !(await Role.exists({ key: role }))) return res.status(400).json({ error: 'Invalid role' })

  const user = await User.findById(req.params.id)
  if (!user) return res.status(404).json({ error: 'User not found' })

  if (email !== undefined) {
    const normalizedEmail = String(email).toLowerCase().trim()
    if (normalizedEmail !== user.email) {
      const existing = await User.findOne({ email: normalizedEmail })
      if (existing) return res.status(409).json({ error: 'A user with this email already exists' })
      user.email = normalizedEmail
    }
  }
  if (password) user.passwordHash = await bcrypt.hash(password, 10)
  if (name !== undefined) user.name = name
  if (role !== undefined) user.role = role
  if (department !== undefined) user.department = department
  if (status !== undefined) user.status = status
  await user.save()

  await recordAudit({ event: 'user_updated', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ user: toPublic(user) })
})

userRouter.delete('/:id', blockIfSystemAdmin, async (req, res) => {
  const user = await User.findByIdAndDelete(req.params.id)
  if (!user) return res.status(404).json({ error: 'User not found' })
  await recordAudit({ event: 'user_deleted', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ ok: true })
})
