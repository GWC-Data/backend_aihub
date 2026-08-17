import { Router } from 'express'
import { ApiKey } from '../models/ApiKey.js'
import { User } from '../models/User.js'
import { requireAuth } from '../middleware/auth.js'
import { requirePermission } from '../middleware/requirePermission.js'
import { recordAudit } from '../models/AuditLog.js'
import { parsePagination } from '../utils/pagination.js'
import { encryptSecret, maskSecret } from '../utils/crypto.js'

export const apiKeyRouter = Router()

apiKeyRouter.use(requireAuth, requirePermission('manageApiKeys'))

function toPublic(k: any) {
  return {
    id: k.id,
    label: k.label,
    llmName: k.llmName,
    masked: k.masked,
    owner: k.owner,
    expiresAt: k.expiresAt,
    status: k.status,
    createdAt: k.createdAt,
  }
}

apiKeyRouter.get('/', async (req, res) => {
  const q = String(req.query.q ?? '').trim()
  let filter: Record<string, unknown> = {}
  if (q) {
    const matchingOwners = await User.find({
      $or: [{ name: { $regex: q, $options: 'i' } }, { email: { $regex: q, $options: 'i' } }],
    }).select('_id')
    filter = {
      $or: [
        { label: { $regex: q, $options: 'i' } },
        { llmName: { $regex: q, $options: 'i' } },
        { owner: { $in: matchingOwners.map((u) => u._id) } },
      ],
    }
  }

  const { limit, offset } = parsePagination(req)
  const [keys, total] = await Promise.all([
    ApiKey.find(filter).populate('owner', 'name email').sort({ createdAt: -1 }).skip(offset).limit(limit),
    ApiKey.countDocuments(filter),
  ])
  res.json({ apiKeys: keys.map(toPublic), total, limit, offset })
})

apiKeyRouter.post('/', async (req, res) => {
  const { label, ownerId, llmName, apiKey: rawKey, expiresAt } = req.body ?? {}
  if (!label || !ownerId || !llmName || !rawKey) {
    return res.status(400).json({ error: 'label, ownerId, llmName and apiKey are required' })
  }

  const apiKey = await ApiKey.create({
    label,
    llmName,
    masked: maskSecret(rawKey),
    encryptedKey: encryptSecret(rawKey),
    owner: ownerId,
    expiresAt: expiresAt ?? null,
  })

  await recordAudit({ event: 'api_key_added', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.status(201).json({ apiKey: toPublic(apiKey) })
})

apiKeyRouter.patch('/:id/key', async (req, res) => {
  const { apiKey: rawKey } = req.body ?? {}
  if (!rawKey) return res.status(400).json({ error: 'apiKey is required' })

  const apiKey = await ApiKey.findById(req.params.id)
  if (!apiKey) return res.status(404).json({ error: 'API key not found' })

  apiKey.masked = maskSecret(rawKey)
  apiKey.encryptedKey = encryptSecret(rawKey)
  await apiKey.save()

  await recordAudit({ event: 'api_key_value_updated', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ apiKey: toPublic(apiKey) })
})

apiKeyRouter.patch('/:id', async (req, res) => {
  const { status, label, expiresAt } = req.body ?? {}
  const apiKey = await ApiKey.findById(req.params.id)
  if (!apiKey) return res.status(404).json({ error: 'API key not found' })

  if (status !== undefined) apiKey.status = status
  if (label !== undefined) apiKey.label = label
  if (expiresAt !== undefined) apiKey.expiresAt = expiresAt
  await apiKey.save()

  await recordAudit({ event: `api_key_${apiKey.status === 'revoked' ? 'revoked' : 'updated'}`, actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ apiKey: toPublic(apiKey) })
})

apiKeyRouter.delete('/:id', async (req, res) => {
  const apiKey = await ApiKey.findByIdAndDelete(req.params.id)
  if (!apiKey) return res.status(404).json({ error: 'API key not found' })
  await recordAudit({ event: 'api_key_deleted', actorEmail: req.user!.email, layer: 'Admin Portal' })
  res.json({ ok: true })
})
