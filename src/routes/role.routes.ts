import { Router } from 'express'
import { Role } from '../models/Role.js'
import { User } from '../models/User.js'
import { PermissionMatrix, emptyPermissionRow } from '../models/PermissionMatrix.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { recordAudit } from '../models/AuditLog.js'

export const roleRouter = Router()

const KEY_PATTERN = /^[a-z][a-z0-9_-]{1,30}$/

roleRouter.use(requireAuth)

roleRouter.get('/', async (_req, res) => {
  const roles = await Role.find().sort({ createdAt: 1 })
  res.json({ roles: roles.map((r) => ({ key: r.key, label: r.label })) })
})

roleRouter.post('/', requirePermission('managePermissions'), async (req, res) => {
  const { key, label } = req.body ?? {}
  const normalizedKey = String(key ?? '').toLowerCase().trim()
  if (!KEY_PATTERN.test(normalizedKey)) {
    return res.status(400).json({ error: 'Role key must be lowercase letters, numbers, - or _, starting with a letter (2-31 chars).' })
  }
  if (!label || !String(label).trim()) return res.status(400).json({ error: 'Label is required' })

  const existing = await Role.findOne({ key: normalizedKey })
  if (existing) return res.status(409).json({ error: 'A role with this key already exists' })

  const role = await Role.create({ key: normalizedKey, label: String(label).trim() })

  const matrixDoc = await PermissionMatrix.findOneAndUpdate({ singleton: 'default' }, {}, { upsert: true, new: true })
  matrixDoc.matrix.set(normalizedKey, emptyPermissionRow())
  await matrixDoc.save()

  await recordAudit({ event: 'role_created', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.status(201).json({ role: { key: role.key, label: role.label } })
})

roleRouter.delete('/:key', requirePermission('managePermissions'), async (req, res) => {
  const key = req.params.key.toLowerCase()

  const inUse = await User.exists({ role: key })
  if (inUse) return res.status(400).json({ error: 'Cannot delete a role that is still assigned to one or more users.' })

  const role = await Role.findOneAndDelete({ key })
  if (!role) return res.status(404).json({ error: 'Role not found' })

  const matrixDoc = await PermissionMatrix.findOneAndUpdate({ singleton: 'default' }, {}, { upsert: true, new: true })
  matrixDoc.matrix.delete(key)
  await matrixDoc.save()

  await recordAudit({ event: 'role_deleted', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ ok: true })
})
